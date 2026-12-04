"""
Base-paper model for tomato: "A Modified MobileNetv3 Coupled With Inverted Residual and Channel Attention
Mechanisms for Detection of Tomato Leaf Diseases" (Rashid et al., IEEE Access 13, 2025, doi 10.1109/ACCESS.2025.3550205).

Our reading of the paper's design (the paper gives no exact layer table, so placements are our interpretation):
  1. Two input scales: the photo at 224x224 and a 128x128 copy pass through the SAME early MobileNetV3 layers
     (shared weights). The small-scale map is resized up and added to the large-scale map ("summed").
  2. ECA (Efficient Channel Attention, Wang et al. 2020) on the fused maps: global average pool -> 1-D conv with
     adaptive kernel k = |log2(C)/2 + 1/2| (odd) -> sigmoid gate.
  3. Two cross-layer connections from a shallow stage (28x28x40) into a deeper stage (14x14x112):
     1x1 conv-BN-Hswish -> 3x3 (or 5x5) conv stride 2-BN-Hswish -> 1x1 conv-BN, summed into the deep features,
     followed by ECA.
  4. Head: global average pool -> three fully connected layers (2096, 1024, 512, as printed in the paper)
     with Hswish and one dropout layer -> 10 classes.

To keep the comparison fair, the backbone starts from the SAME weights as the current tomato field model
(training_artifacts/baseline_tomato_mobilenetv3_v2.pth) and is trained with the SAME photos, augmentation, seed,
two-stage recipe and validation selection rule (scripts/train_tomato_field_candidate.py). Every new part starts as
a no-op (zero blend weight, zeroed last BN in cross-layer branches, ECA gate = 2*sigmoid starting at 1), so the
pretrained layers see unchanged inputs at the start.

Usage:
  py -I scripts/tomato_paper_model.py check            # forward pass, no-op start, ONNX export, size, timing
  py -I scripts/tomato_paper_model.py train            # trains into .../phase_d_20261203_tomato_field/paper_model/
  py -I scripts/tomato_paper_model.py final            # calibrate on validation, export, ONE sealed-test run
Nothing in public/models/ is changed. data/benchmark/ is never read.
"""
import hashlib, importlib.util, json, math, os, sys, time
from datetime import datetime, timezone

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_module(name, rel):
    spec = importlib.util.spec_from_file_location(name, os.path.join(REPO, rel))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


tr = load_module('tr', 'scripts/train_tomato_field_candidate.py')
EXP = tr.EXP
build_base_model = tr.build_model   # original builder, captured before train swaps tr.build_model
OUT = os.path.join(EXP, 'paper_model')
PROTECTED = [os.path.join(EXP, f) for f in ('candidate_best.pth', 'tomato_field_candidate.onnx', 'test_results.json',
                                            'training_summary.json', 'training_log.json')]
PUBLIC_MODELS = os.path.join(REPO, 'public', 'models')


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for c in iter(lambda: f.read(1 << 20), b''):
            h.update(c)
    return h.hexdigest()


def protected_hashes():
    files = [p for p in PROTECTED if os.path.exists(p)]
    files += [os.path.join(PUBLIC_MODELS, f) for f in sorted(os.listdir(PUBLIC_MODELS)) if f.endswith('.onnx')]
    return {os.path.relpath(p, REPO): sha256(p) for p in files}


def unchanged(before):
    """True if every file that existed before is still identical (new files elsewhere are allowed)."""
    now = protected_hashes()
    return all(now.get(k) == v for k, v in before.items())


# ---------------- Model ----------------

class ECA(nn.Module):
    """Efficient Channel Attention. Gate = 2*sigmoid(conv) with zero-initialised conv, so it starts as identity."""

    def __init__(self, channels, gamma=2, b=1):
        super().__init__()
        k = int(abs(math.log2(channels) / gamma + b / gamma))
        k = k if k % 2 else k + 1
        self.k = k
        self.conv = nn.Conv1d(1, 1, kernel_size=k, padding=k // 2, bias=False)
        nn.init.zeros_(self.conv.weight)

    def gate(self, x):
        y = x.mean(dim=(2, 3))                       # global average pooling -> (N, C)
        y = self.conv(y.unsqueeze(1)).squeeze(1)     # local cross-channel interaction
        return 2 * torch.sigmoid(y)

    def forward(self, x):
        return x * self.gate(x)[:, :, None, None]


def cross_branch(cin, cmid, cout, k):
    bn_last = nn.BatchNorm2d(cout)
    nn.init.zeros_(bn_last.weight)                   # branch output starts at zero
    return nn.Sequential(
        nn.Conv2d(cin, cmid, 1, bias=False), nn.BatchNorm2d(cmid), nn.Hardswish(),
        nn.Conv2d(cmid, cmid, k, stride=2, padding=k // 2, bias=False), nn.BatchNorm2d(cmid), nn.Hardswish(),
        nn.Conv2d(cmid, cout, 1, bias=False), bn_last)


class PaperNet(nn.Module):
    """`features` = the pretrained MobileNetV3-Large blocks (same indices as torchvision);
    `classifier` holds EVERY new part, so the training recipe (which optimises features>=10 + classifier) trains them."""

    def __init__(self, features, n_classes):
        super().__init__()
        self.features = features
        self.classifier = nn.ModuleDict({
            'scale_mix': nn.ParameterDict({'alpha': nn.Parameter(torch.zeros(1))}),
            'eca_scale': ECA(24),
            'cross3': cross_branch(40, 56, 112, 3),
            'cross5': cross_branch(40, 56, 112, 5),
            'eca_cross': ECA(112),
            'head': nn.Sequential(nn.Linear(960, 2096), nn.Hardswish(), nn.Linear(2096, 1024), nn.Hardswish(),
                                  nn.Linear(1024, 512), nn.Hardswish(), nn.Dropout(0.2), nn.Linear(512, n_classes)),
        })

    def trunk(self, x):
        f, c = self.features, self.classifier
        big = f[0:4](x)                                                       # 224 -> 56x56x24
        small = f[0:4](F.interpolate(x, size=(128, 128), mode='bilinear', align_corners=False))  # 128 -> 32x32x24
        small = F.interpolate(small, size=big.shape[-2:], mode='bilinear', align_corners=False)
        x = c['eca_scale'](big + c['scale_mix']['alpha'] * small)            # multi-scale fusion + ECA
        shallow = f[4:7](x)                                                   # 28x28x40
        deep = f[7:13](shallow)                                               # 14x14x112
        x = c['eca_cross'](deep + c['cross3'](shallow) + c['cross5'](shallow))  # cross-layer + ECA
        return f[13:17](x)                                                    # 7x7x960

    def forward(self, x):
        x = self.trunk(x).mean(dim=(2, 3))
        return self.classifier['head'](x)


def build_paper_model():
    base = build_base_model()          # fused MobileNetV3-Large with the baseline tomato weights (hash-checked by tr)
    return PaperNet(base.features, tr.N_CLASSES)


def last_linear(model):
    return model.classifier['head'][-1]


def count_params(m):
    return sum(p.numel() for p in m.parameters())


# ---------------- check ----------------

def cmd_check():
    torch.manual_seed(0)
    model = build_paper_model().eval()
    base = build_base_model().eval()
    outside = [n for n, _ in model.named_parameters() if not (n.startswith('features.') or n.startswith('classifier.'))]
    print('parameters outside features/classifier (must be empty):', outside)
    assert not outside
    x = torch.randn(4, 3, 224, 224)
    with torch.no_grad():
        a = model.trunk(x)
        b = base.features(x)
    diff = float((a - b).abs().max())
    print(f'no-op start: max difference of 960-channel features vs baseline = {diff:.2e}')
    assert diff < 1e-4
    print(f'parameters: paper model {count_params(model):,} | baseline {count_params(base):,}')
    for name, m in (('paper', model), ('baseline', base)):
        with torch.no_grad():
            m(x[:1])
            t0 = time.time()
            for _ in range(10):
                m(x[:1])
        print(f'{name}: {1000 * (time.time() - t0) / 10:.0f} ms per photo (PyTorch CPU)')
    model.train()
    xb, yb = torch.randn(24, 3, 224, 224), torch.randint(0, 10, (24,))
    t0 = time.time()
    loss = F.cross_entropy(model(xb), yb)
    loss.backward()
    print(f'one training batch of 24: {time.time() - t0:.1f}s (forward+backward)')
    model.eval()
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, '_check_export.onnx')
    torch.onnx.export(model, torch.randn(1, 3, 224, 224), path, export_params=True, opset_version=17,
                      do_constant_folding=True, input_names=['input'], output_names=['output'],
                      dynamic_axes={'input': {0: 'batch'}, 'output': {0: 'batch'}}, dynamo=False)
    import onnxruntime as ort
    sess = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
    with torch.no_grad():
        pt = model(x).numpy()
    ox = sess.run(None, {'input': x.numpy()})[0]
    print(f'ONNX export ok: size {os.path.getsize(path) / 1e6:.1f} MB, parity {np.abs(pt - ox).max():.2e}')
    os.remove(path)


# ---------------- train ----------------

def cmd_train():
    before = protected_hashes()
    tr.build_model = build_paper_model     # tr.main() calls build_model(); everything else is unchanged
    if '--usage-only' not in sys.argv:
        sys.argv = [sys.argv[0], '--out', 'paper_model', '--workers', '0']
        tr.main()
        assert unchanged(before), 'A protected file changed!'
    # How much did each new part end up being used?
    tr.build_model = build_base_model
    summary = json.load(open(os.path.join(OUT, 'training_summary.json'), encoding='utf-8'))
    model = build_paper_model()
    model.load_state_dict(torch.load(os.path.join(REPO, summary['best_checkpoint']), map_location='cpu', weights_only=True))
    model.eval()
    usage = {'scale_mix_alpha': float(model.classifier['scale_mix']['alpha'])}
    x = torch.randn(8, 3, 224, 224)
    with torch.no_grad():
        f = model.features
        big = f[0:4](x)
        shallow = f[4:7](model.classifier['eca_scale'](big))
        deep = f[7:13](shallow)
        usage['cross_branches_size_vs_deep'] = float((model.classifier['cross3'](shallow) + model.classifier['cross5'](shallow)).abs().mean()
                                                     / deep.abs().mean())
        for k in ('eca_scale', 'eca_cross'):
            g = model.classifier[k].gate(big if k == 'eca_scale' else deep)
            usage[f'{k}_gate_min_max'] = [round(float(g.min()), 3), round(float(g.max()), 3)]
    print('use of the new parts (random inputs):', json.dumps(usage))
    json.dump(usage, open(os.path.join(OUT, 'new_parts_usage.json'), 'w'), indent=1)


# ---------------- final ----------------

def softmax(z):
    z = z - z.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)


def cmd_final():
    import onnxruntime as ort
    ev = load_module('ev', 'scripts/evaluate_models_per_class.py')
    names = ev.CROPS['Tomato'][2]
    before = protected_hashes()
    items = json.load(open(os.path.join(EXP, 'splits.json'), encoding='utf-8'))['items']
    val = [it for it in items if it['split'] == 'val']
    test = [it for it in items if it['split'] == 'test']
    summary = json.load(open(os.path.join(OUT, 'training_summary.json'), encoding='utf-8'))
    model = build_paper_model()
    model.load_state_dict(torch.load(os.path.join(REPO, summary['best_checkpoint']), map_location='cpu', weights_only=True))
    model.eval()

    prep = lambda p: ev.preprocess(os.path.join(REPO, p), True, 'crop')
    with torch.no_grad():
        xv = torch.from_numpy(np.concatenate([prep(it['path']) for it in val]))
        val_logits = model(xv)
    yv = torch.tensor([it['class_index'] for it in val])
    log_t = torch.zeros(1, requires_grad=True)
    opt = torch.optim.LBFGS([log_t], lr=0.05, max_iter=200)
    def closure():
        opt.zero_grad()
        loss = F.cross_entropy(val_logits / log_t.exp(), yv)
        loss.backward()
        return loss
    opt.step(closure)
    T = float(log_t.exp())
    with torch.no_grad():
        last_linear(model).weight /= T
        last_linear(model).bias /= T
    onnx_path = os.path.join(OUT, 'tomato_paper_model.onnx')
    torch.onnx.export(model, torch.randn(1, 3, 224, 224), onnx_path, export_params=True, opset_version=17,
                      do_constant_folding=True, input_names=['input'], output_names=['output'],
                      dynamic_axes={'input': {0: 'batch'}, 'output': {0: 'batch'}}, dynamo=False)
    sess_paper = ort.InferenceSession(onnx_path, providers=['CPUExecutionProvider'])
    with torch.no_grad():
        pt = model(xv[:24]).numpy()
    parity = float(np.abs(pt - sess_paper.run(None, {'input': xv[:24].numpy()})[0]).max())
    print(f'temperature {T:.3f} | ONNX parity {parity:.2e} | size {os.path.getsize(onnx_path) / 1e6:.1f} MB')
    assert parity < 1e-3

    sessions = {
        'production (website main model)': ort.InferenceSession(os.path.join(PUBLIC_MODELS, 'tomato_mobilenetv3_v2.onnx'), providers=['CPUExecutionProvider']),
        'field model (website healthy check)': ort.InferenceSession(os.path.join(EXP, 'tomato_field_candidate.onnx'), providers=['CPUExecutionProvider']),
        'paper model': sess_paper,
    }

    def run(sess, paths):
        inp = sess.get_inputs()[0].name
        return softmax(np.stack([sess.run(None, {inp: prep(p)})[0][0] for p in paths]))

    pak_items = json.load(open(os.path.join(EXP, 'external_pakistan_results.json'), encoding='utf-8'))['items']
    sets = {
        'TEST lab (PlantVillage)': ([it['path'] for it in test if it['domain'] == 'lab'], [it['class_index'] for it in test if it['domain'] == 'lab']),
        'TEST field (PlantDoc)': ([it['path'] for it in test if it['domain'] == 'field'], [it['class_index'] for it in test if it['domain'] == 'field']),
        'Pakistan farm photos': (['data/external_field/tomato_pakistan_v2/raw/' + p['path'] for p in pak_items], [p['class_index'] for p in pak_items]),
    }
    results = {}
    for sname, (paths, y) in sets.items():
        print(f'\n===== {sname} ({len(paths)} photos) =====')
        results[sname] = {}
        for mname, sess in sessions.items():
            probs = run(sess, paths)
            p = probs.argmax(1).tolist()
            conf = (probs.max(1) * 100).tolist()
            s = np.sort(probs, axis=1)[:, ::-1] * 100
            unc = ((s[:, 0] < 60) | (s[:, 0] - s[:, 1] < 10)).tolist()
            m = ev.metrics(y, p, conf, unc, names)
            results[sname][mname] = m
            print(f"{mname:38s} correct {sum(a == b for a, b in zip(y, p)):3d}/{len(y)} ({100 * m['accuracy']:5.1f}%)  "
                  f"macroF1 {100 * m['macro_f1_present_classes']:5.1f}  wrong>90% {m['wrong_with_confidence_over_90']}")

    t_ms = {}
    x1 = prep(test[0]['path'])
    for mname, sess in sessions.items():
        inp = sess.get_inputs()[0].name
        sess.run(None, {inp: x1})
        t0 = time.time()
        for _ in range(20):
            sess.run(None, {inp: x1})
        t_ms[mname] = round(1000 * (time.time() - t0) / 20, 1)
    sizes = {'production (website main model)': os.path.getsize(os.path.join(PUBLIC_MODELS, 'tomato_mobilenetv3_v2.onnx')),
             'field model (website healthy check)': os.path.getsize(os.path.join(EXP, 'tomato_field_candidate.onnx')),
             'paper model': os.path.getsize(onnx_path)}
    print('\nONNX size (MB):', {k: round(v / 1e6, 1) for k, v in sizes.items()})
    print('ONNX Runtime CPU time per photo (ms):', t_ms)

    assert unchanged(before), 'A protected file changed!'
    out = {'created_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'temperature': T,
           'onnx_parity': parity, 'onnx': os.path.relpath(onnx_path, REPO), 'onnx_sha256': sha256(onnx_path),
           'best_epoch': summary['best_epoch'], 'onnx_bytes': sizes, 'cpu_ms_per_photo': t_ms, 'results': results}
    json.dump(out, open(os.path.join(OUT, 'test_results.json'), 'w', encoding='utf-8'), indent=1)
    print('Saved', os.path.relpath(os.path.join(OUT, 'test_results.json'), REPO))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    {'check': cmd_check, 'train': cmd_train, 'final': cmd_final}.get(cmd, lambda: sys.exit(__doc__))()

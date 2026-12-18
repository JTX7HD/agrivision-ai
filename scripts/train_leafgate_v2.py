"""
"Is this a leaf?" gate, SECOND attempt (v1 failed: 93.7% of real leaves accepted vs the 98% rule, see
training_artifacts/experiments/phase_m_20261218_leafgate_v2/results.json). Data: scripts/make_leafgate_dataset_v2.py
(D:/agrivision_leafgate_v2/): v1's weak photo styles are now in training, and the test uses held-out file blocks plus a
COCO shard never used before. Same model, same recipe as v1. Nothing in public/models is changed. data/benchmark/ is never read.

Epoch chosen on VALIDATION only (balanced accuracy, then lower NLL). Leaf-probability threshold chosen on VALIDATION: the
highest threshold (at least 0.5) that still accepts 99% of validation leaf photos. Scoring mirrors the app: square centre
crop, bilinear 224, ImageNet normalise, softmax.

ADOPTION RULE (fixed before the one-time test):
  1. at least 98% of test LEAF photos accepted
  2. at least 95% accepted in EVERY test leaf source that has 20 or more test photos
  3. at least 98% of test OTHER photos (never-used COCO shard) refused
  4. at least 98% refused among test OTHER photos where people cover 30% or more of the centre square (faces, selfie-like)
  5. both of the user's reported selfies are refused
  6. at least 95% refused among test OTHER photos with 15% or more green pixels (grass, trees, plants: the hard case)
Passing means: good against everyday photos like those in COCO and the crop photo sources named in the dataset script. It does
NOT prove every possible non-leaf photo is refused, and the D:/Images library style is not independently tested (all of it
is in training).

Usage (py -I):  train | test   (test runs once)
"""
import importlib.util, json, os, random, subprocess, sys, time
from datetime import datetime, timezone

import numpy as np
import onnxruntime as ort
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from torchvision import transforms

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_parts = HERE.replace('\\', '/').split('/.claude/worktrees/')
DATA = os.environ.get('AGRIVISION_DATA_ROOT', _parts[0] if len(_parts) > 1 else HERE)
spec = importlib.util.spec_from_file_location('tr', os.path.join(DATA, 'scripts', 'train_tomato_field_candidate.py'))
tr = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tr)

GATE = 'D:/agrivision_leafgate_v2/'
OUT = os.path.join(DATA, 'training_artifacts', 'experiments', 'phase_m_20261218_leafgate_v2')
SELFIES = ['C:/Users/joel tom/AppData/Local/Temp/claude/s/579339315385/scratchpad/up/selfie.jpg',
           'C:/Users/joel tom/AppData/Local/Temp/claude/s/579339315385/scratchpad/up/selfie2.jpg']
SEED, BATCH, ACCUM = 42, 16, 1
EPOCHS, HEAD_EPOCHS, PATIENCE = 6, 1, 3
MEAN, STD = [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]
torch.set_num_threads(4)

EVAL_TF = transforms.Compose([transforms.Resize((224, 224), interpolation=transforms.InterpolationMode.BILINEAR),
                              transforms.ToTensor(), transforms.Normalize(MEAN, STD)])
TRAIN_TF = transforms.Compose([
    transforms.RandomResizedCrop(224, scale=(0.3, 1.0), ratio=(0.75, 1.33)),
    transforms.RandomHorizontalFlip(), transforms.RandomRotation(20),
    transforms.ColorJitter(brightness=0.4, contrast=0.3, saturation=0.3, hue=0.02),
    transforms.RandomGrayscale(0.05), transforms.ToTensor(), transforms.Normalize(MEAN, STD)])


def load_meta():
    return json.load(open(GATE + 'meta.json', encoding='utf-8'))


class DS(Dataset):
    def __init__(self, items, tf):
        self.items, self.tf = items, tf

    def __len__(self):
        return len(self.items)

    def __getitem__(self, i):
        it = self.items[i]
        return self.tf(Image.open(GATE + it['file']).convert('RGB')), 1 if it['label'] == 'leaf' else 0, i


def build_model():
    m = tr.build_model()
    m.classifier[3] = nn.Linear(m.classifier[3].in_features, 2)
    return m


@torch.no_grad()
def leaf_probs(model, items, bs=32):
    model.eval()
    dl = DataLoader(DS(items, EVAL_TF), batch_size=bs, shuffle=False, num_workers=0)
    out = []
    for x, _, _ in dl:
        out.append(torch.softmax(model(x), 1)[:, 1].numpy())
    return np.concatenate(out) if out else np.zeros(0)


def val_scores(model, val):
    p = leaf_probs(model, val)
    y = np.array([1 if i['label'] == 'leaf' else 0 for i in val])
    pred = p >= 0.5
    bal = 0.5 * ((pred[y == 1]).mean() + (~pred[y == 0]).mean())
    nll = float(-np.mean(np.where(y == 1, np.log(np.clip(p, 1e-7, 1)), np.log(np.clip(1 - p, 1e-7, 1)))))
    return bal, nll, p, y


def train():
    os.makedirs(OUT, exist_ok=True)
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)
    meta = load_meta()
    trn = [m for m in meta if m['split'] == 'train']
    val = [m for m in meta if m['split'] == 'val']
    print(f'train {len(trn)} (leaf {sum(m["label"] == "leaf" for m in trn)}) | val {len(val)}', flush=True)
    y = np.array([1 if m['label'] == 'leaf' else 0 for m in trn])
    w = np.where(y == 1, 0.5 / y.sum(), 0.5 / (len(y) - y.sum()))
    sampler = WeightedRandomSampler(torch.tensor(w, dtype=torch.double), num_samples=len(trn), replacement=True)
    dl = DataLoader(DS(trn, TRAIN_TF), batch_size=BATCH, sampler=sampler, num_workers=0)
    model = build_model()
    crit = nn.CrossEntropyLoss(label_smoothing=0.05)
    log, best, bad = [], (-1, 9e9), 0
    for ep in range(1, EPOCHS + 1):
        head_only = ep <= HEAD_EPOCHS
        for n, p in model.named_parameters():
            p.requires_grad = (n.startswith('classifier') if head_only else (n.startswith('classifier') or n.startswith('features.') and int(n.split('.')[1]) >= 7))
        opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=3e-4 if head_only else 8e-5, weight_decay=1e-4)
        model.train(); t0 = time.time(); tot = 0.0; cnt = 0
        for x, yb, _ in dl:
            opt.zero_grad(); loss = crit(model(x), yb); loss.backward(); opt.step(); tot += float(loss) * len(yb); cnt += len(yb)
        bal, nll, p, yv = val_scores(model, val)
        star = ''
        if (bal, -nll) > (best[0], -best[1]):
            best, bad, star = (bal, nll), 0, ' *'
            torch.save(model.state_dict(), os.path.join(OUT, 'leafgate_best.pth'))
            json.dump({'best_epoch': ep}, open(os.path.join(OUT, 'best_epoch.json'), 'w'))
        else:
            bad += 1
        log.append({'epoch': ep, 'loss': tot / cnt, 'val_balanced_acc': bal, 'val_nll': nll})
        print(f'ep {ep:2d} [{"head" if head_only else "finetune"}] loss {tot / cnt:.3f} | val balanced acc {bal:.4f} nll {nll:.3f} | '
              f'leaf accepted {(p[yv == 1] >= .5).mean():.3f} other refused {(p[yv == 0] < .5).mean():.3f}{star} | {time.time() - t0:.0f}s', flush=True)
        json.dump(log, open(os.path.join(OUT, 'training_log.json'), 'w'), indent=1)
        if bad >= PATIENCE:
            print('early stop'); break
    print('best epoch', json.load(open(os.path.join(OUT, 'best_epoch.json')))['best_epoch'])


def pick_threshold(p, y):
    # highest threshold (>= 0.5) that still accepts 99% of validation leaf photos
    best = 0.5
    for t in np.arange(0.5, 0.995, 0.005):
        if (p[y == 1] >= t).mean() >= 0.99:
            best = float(t)
    return round(best, 3)


def onnx_probs(sess, items=None, paths=None):
    inp = sess.get_inputs()[0].name
    out = []
    srcs = [GATE + i['file'] for i in items] if items is not None else paths
    for k in range(0, len(srcs), 32):
        x = torch.stack([EVAL_TF(Image.open(p).convert('RGB')) for p in srcs[k:k + 32]]).numpy()
        o = sess.run(None, {inp: x})[0]
        e = np.exp(o - o.max(1, keepdims=True))
        out.append((e / e.sum(1, keepdims=True))[:, 1])
    return np.concatenate(out)


def green_fraction(path):
    im = Image.open(path).convert('RGB'); im.thumbnail((128, 128))
    h = np.asarray(im.convert('HSV'), np.float32); H = h[..., 0] * 360 / 255; S = h[..., 1] / 255; V = h[..., 2] / 255
    ok = V > 0.12
    return float(((((H >= 50) & (H <= 170) & (S > 0.18)) | ((H > 170) & (H <= 200) & (S > 0.3))) & ok).mean())


def selfie_square(path):
    im = Image.open(path).convert('RGB'); w, h = im.size; s = min(w, h)
    im = im.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s)).resize((256, 256), Image.LANCZOS)
    tmp = os.path.join(OUT, '_' + os.path.basename(path)); im.save(tmp, 'JPEG', quality=85); return tmp


def test():
    res_path = os.path.join(OUT, 'results.json')
    if os.path.exists(res_path):
        sys.exit('results.json exists: the test was already run once. Not running it again.')
    meta = load_meta()
    val = [m for m in meta if m['split'] == 'val']
    model = build_model()
    model.load_state_dict(torch.load(os.path.join(OUT, 'leafgate_best.pth'), map_location='cpu', weights_only=True))
    model.eval()
    _, _, pv, yv = val_scores(model, val)
    thr = pick_threshold(pv, yv)
    print('threshold from validation:', thr, '| val leaf accepted %.3f other refused %.3f' % ((pv[yv == 1] >= thr).mean(), (pv[yv == 0] < thr).mean()))
    onnx_path = os.path.join(OUT, 'leafgate.onnx')
    torch.onnx.export(model, torch.randn(1, 3, 224, 224), onnx_path, export_params=True, opset_version=17, do_constant_folding=True,
                      input_names=['input'], output_names=['output'], dynamic_axes={'input': {0: 'batch'}, 'output': {0: 'batch'}}, dynamo=False)
    sess = ort.InferenceSession(onnx_path, providers=['CPUExecutionProvider'])
    x = torch.stack([EVAL_TF(Image.open(GATE + i['file']).convert('RGB')) for i in val[:16]])
    with torch.no_grad():
        parity = float(np.abs(model(x).numpy() - sess.run(None, {sess.get_inputs()[0].name: x.numpy()})[0]).max())
    assert parity < 1e-3, parity
    te = [m for m in meta if m['split'] == 'test']
    p = onnx_probs(sess, items=te)
    lab = np.array([m['label'] == 'leaf' for m in te])
    src = np.array([m['source'] for m in te])
    person = np.array([m.get('person_frac', 0.0) for m in te])
    res = {'threshold': thr, 'n_test_leaf': int(lab.sum()), 'n_test_other': int((~lab).sum())}
    res['leaf_accepted'] = float((p[lab] >= thr).mean())
    res['leaf_accepted_by_source'] = {s: {'n': int(((src == s) & lab).sum()), 'accepted': float((p[(src == s) & lab] >= thr).mean())} for s in sorted(set(src[lab]))}
    res['other_refused'] = float((p[~lab] < thr).mean())
    ppl = (~lab) & (person >= 0.3)
    res['people_heavy_other'] = {'n': int(ppl.sum()), 'refused': float((p[ppl] < thr).mean()) if ppl.sum() else None}
    other_idx = [i for i, m in enumerate(te) if m['label'] == 'other']
    gfrac = np.array([green_fraction(GATE + te[i]['file']) for i in other_idx])
    p_other = p[other_idx]
    greeny = gfrac >= 0.15
    res['green_other'] = {'n': int(greeny.sum()), 'refused': float((p_other[greeny] < thr).mean()) if greeny.sum() else None}
    sp = [selfie_square(s) for s in SELFIES if os.path.exists(s)]
    ps = onnx_probs(sess, paths=sp) if sp else np.zeros(0)
    res['selfies_p_leaf'] = [float(v) for v in ps]
    rule = {
        '1_leaf_accepted_at_least_98pct': res['leaf_accepted'] >= 0.98,
        '2_every_leaf_source_at_least_95pct': all(v['accepted'] >= 0.95 for v in res['leaf_accepted_by_source'].values() if v['n'] >= 20),
        '3_other_refused_at_least_98pct': res['other_refused'] >= 0.98,
        '4_people_heavy_refused_at_least_98pct': res['people_heavy_other']['refused'] is not None and res['people_heavy_other']['refused'] >= 0.98,
        '5_both_selfies_refused': len(ps) == 2 and bool(np.all(ps < thr)),
        '6_green_other_refused_at_least_95pct': res['green_other']['refused'] is not None and res['green_other']['refused'] >= 0.95,
    }
    rule['pass_all'] = all(rule.values())
    res['adoption_rule'] = rule
    res['onnx'] = {'file': 'leafgate.onnx', 'sha256': tr.sha256(onnx_path), 'size_bytes': os.path.getsize(onnx_path), 'pytorch_onnx_parity': parity,
                   'classes': ['other', 'leaf']}
    res['finished_utc'] = datetime.now(timezone.utc).isoformat(timespec='seconds')
    json.dump(res, open(res_path, 'w'), indent=1)
    print(json.dumps({k: v for k, v in res.items() if k != 'onnx'}, indent=1))


if __name__ == '__main__':
    {'train': train, 'test': test}[sys.argv[1]]()

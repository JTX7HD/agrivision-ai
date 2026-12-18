"""
Rice leaf classifier (Rice Blast / Leaf Scald / Healthy / Rice Stripes / Rice Tungro) for AgriVision AI.
Data: Hugging Face Project-AgML/rice_disease_classification_bangladesh ("raw", CC BY 4.0, Bangladesh), splits from
scripts/make_rice_splits.py. Nothing in public/models is changed. data/benchmark/ is never read.

!! EVERY PHOTO IS A SINGLE LEAF ON A PLAIN WHITE BACKGROUND (lab style). A high test score only means "good on white-background
!! leaves". It does NOT show the model works on field photos, and the app must say so. Same failure pattern as the potato lab model.

Method: MobileNetV3-Large from the local tomato weights, new 5-class head. To soften the lab-vs-field gap the leaf is cut out
(leaf_mask, plain-backdrop flood fill) and pasted onto random backgrounds 65% of the time: procedural soil/foliage/sky textures and
heavily blurred crops of banana FIELD TRAIN photos. Plus the usual phone-camera augmentation. Batches balanced per class.
Epoch chosen on VALIDATION only (macro-F1, then lower NLL); temperature fitted on validation, never below 1.0.
Scoring = the app: square centre crop, bilinear 224, ImageNet normalise, softmax. Test photos are real white-background photos.

ADOPTION RULE (fixed before the one-time test; absolute thresholds, there is no live rice model):
  1. test accuracy >= 90%
  2. recall of EVERY class >= 80%  (test has only 21 Tungro and 32 Stripes photos: wide uncertainty, reported with 95% intervals)
  3. wrong answers with confidence > 90% <= 3% of test photos
  Passing means only "good enough on white-background leaves to wire in with a visible caveat". An independent field check
  (RiceLeafBD, Mendeley kx9rx8p2mz) is reported separately if that data becomes available; it is not part of the rule.
Also reported: how many wrong answers the app's uncertainty rule flags (top < 60% or margin < 10, and top < 75%).

Usage (py -I):  train | test   (test runs once)
"""
import importlib.util, json, os, random, subprocess, sys, time
from collections import Counter
from datetime import datetime, timezone

import numpy as np
import onnxruntime as ort
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, WeightedRandomSampler

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_parts = HERE.replace('\\', '/').split('/.claude/worktrees/')
DATA = os.environ.get('AGRIVISION_DATA_ROOT', _parts[0] if len(_parts) > 1 else HERE)
spec = importlib.util.spec_from_file_location('pf', os.path.join(DATA, 'scripts', 'train_potato_field_model.py'))
pf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pf)
ev = pf.ev
NAMES = ['Rice Blast', 'Leaf Scald', 'Healthy', 'Rice Stripes', 'Rice Tungro']
NC = len(NAMES)
tr = pf.tr
OUT = os.path.join(DATA, 'training_artifacts', 'experiments', 'phase_k_20261218_rice')
SPLITS = os.path.join(OUT, 'rice_splits.json')
SEED, BATCH, ACCUM = 42, 8, 2     # effective batch 16; small because the machine has little free commit memory
torch.set_num_threads(4)
HEAD_EPOCHS, FT_EPOCHS, PATIENCE = 2, 10, 4
PROD = os.path.join(DATA, 'public', 'models')


BANANA_SPLITS = os.path.join(DATA, 'training_artifacts', 'experiments', 'phase_j_20261218_banana', 'banana_splits.json')


def build_model():
    m = pf.build_model()
    m.classifier[3] = nn.Linear(m.classifier[3].in_features, NC)
    return m


class RiceTransform(tr.TrainTransform):
    def __init__(self, bank, seed):
        super().__init__(bank, seed)
        self.rrc = tr.transforms.RandomResizedCrop(224, scale=(0.2, 1.0), ratio=(0.6, 1.6))   # leaves are long and thin


class RiceDataset(torch.utils.data.Dataset):
    def __init__(self, its, tf):
        self.its, self.tf = its, tf

    def __len__(self):
        return len(self.its)

    def __getitem__(self, i):
        it = self.its[i]
        return self.tf(tr.load_rgb(os.path.join(DATA, it['path'])), 'lab'), it['class_index'], i


def prod_hashes():
    return {f: pf.sha256(os.path.join(PROD, f)) for f in sorted(os.listdir(PROD)) if f.endswith('.onnx')}


def items(split):
    d = json.load(open(SPLITS, encoding='utf-8'))
    return [it for it in d['items'] if it['split'] == split], d


def app_tensor(its):
    out = torch.empty((len(its), 3, 224, 224))
    for i, it in enumerate(its):
        out[i] = torch.from_numpy(ev.preprocess(os.path.join(DATA, it['path']), True, 'crop')[0])
    return out


def metrics_for(probs, y):
    y = np.asarray(y)
    p = probs.argmax(1)
    top = np.sort(probs, 1)[:, ::-1] * 100
    conf = top[:, 0]
    res = {'n': int(len(y)), 'correct': int((p == y).sum()), 'accuracy': float((p == y).mean())}
    cm = np.zeros((NC, NC), int)
    for a, b in zip(y, p):
        cm[a, b] += 1
    res['confusion_matrix'] = cm.tolist()
    res['recall'] = {NAMES[c]: float(cm[c, c] / cm[c].sum()) for c in range(NC)}
    res['precision'] = {NAMES[c]: (float(cm[c, c] / cm[:, c].sum()) if cm[:, c].sum() else None) for c in range(NC)}
    f1 = []
    for c in range(NC):
        pr, rc = res['precision'][NAMES[c]] or 0.0, res['recall'][NAMES[c]]
        f1.append(2 * pr * rc / (pr + rc) if pr + rc else 0.0)
    res['macro_f1'] = float(np.mean(f1))
    wrong = p != y
    res['wrong_over_90'] = int((wrong & (conf > 90)).sum())
    res['wrong_over_90_share'] = float(res['wrong_over_90'] / len(y))
    for name, (ct, mt) in {'app_60_10': (60.0, 10.0), 'potato_75_10': (75.0, 10.0)}.items():
        unc = (top[:, 0] < ct) | (top[:, 0] - top[:, 1] < mt)
        res['uncertain_' + name] = {'wrong_total': int(wrong.sum()), 'wrong_flagged': int((wrong & unc).sum()),
                                    'correct_total': int((~wrong).sum()), 'correct_flagged': int((~wrong & unc).sum())}
    res['ece'] = float(sum((m.mean() * abs((~wrong)[m].mean() - conf[m].mean() / 100))
                           for lo in range(0, 100, 10)
                           for m in [(conf >= lo) & ((conf < lo + 10) if lo < 90 else (conf <= 100))] if m.any()))
    res['nll'] = float(-np.log(np.clip(probs[np.arange(len(y)), y], 1e-9, 1)).mean())
    return res


def wilson(k, n, z=1.96):
    if n == 0:
        return None
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * ((p * (1 - p) / n + z * z / (4 * n * n)) ** 0.5) / d
    return [round(c - h, 4), round(c + h, 4)]


def fit_temperature(logits, y):
    log_t = torch.zeros(1, requires_grad=True)
    opt = torch.optim.LBFGS([log_t], lr=0.05, max_iter=200)
    def closure():
        opt.zero_grad()
        loss = nn.functional.cross_entropy(logits / log_t.exp(), y)
        loss.backward()
        return loss
    opt.step(closure)
    return max(1.0, float(log_t.exp().detach()))


def cmd_train():
    os.makedirs(OUT, exist_ok=True)
    hashes = prod_hashes()
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)
    train, d = items('train')
    val, _ = items('val')
    print('train', dict(Counter(NAMES[it['class_index']] for it in train)), '| val', dict(Counter(NAMES[it['class_index']] for it in val)))
    cnt = Counter(it['class_index'] for it in train)
    sampler = WeightedRandomSampler([1.0 / cnt[it['class_index']] for it in train], num_samples=len(train), replacement=True,
                                    generator=torch.Generator().manual_seed(SEED))
    bank_src = [it['path'] for it in json.load(open(BANANA_SPLITS, encoding='utf-8'))['items'] if it['split'] == 'train']
    bank = tr.BackgroundBank(random.Random(SEED).sample(bank_src, 300), random.Random(SEED))
    dl = DataLoader(RiceDataset(train, RiceTransform(bank, SEED)), batch_size=BATCH, sampler=sampler, num_workers=0)
    yv = torch.tensor([it['class_index'] for it in val])
    model = build_model()
    crit = nn.CrossEntropyLoss(label_smoothing=0.1)
    best = {'key': None, 'epoch': None}
    logs = []

    @torch.no_grad()
    def evaluate(ep):
        model.eval()
        logits = torch.cat([model(app_tensor(val[i:i + 8])) for i in range(0, len(val), 8)])
        T = fit_temperature(logits, yv)
        m = metrics_for((logits / T).softmax(1).numpy(), yv.tolist())
        return m, T

    def run_epoch(opt, sched, stage, ep):
        t0, loss_sum, n = time.time(), 0.0, 0
        model.train()
        opt.zero_grad()
        for step, (x, y, _) in enumerate(dl, 1):
            loss = crit(model(x), y)
            (loss / ACCUM).backward()
            if step % ACCUM == 0 or step == len(dl):
                opt.step(); opt.zero_grad()
            loss_sum += loss.item() * len(y); n += len(y)
        if sched:
            sched.step()
        m, T = evaluate(ep)
        key = (round(m['macro_f1'], 4), -round(m['nll'], 4))
        improved = best['key'] is None or key > best['key']
        if improved:
            best.update(key=key, epoch=ep, temperature=T)
            torch.save(model.state_dict(), os.path.join(OUT, 'rice_best.pth'))
        logs.append({'epoch': ep, 'stage': stage, 'loss': round(loss_sum / n, 4), 'temperature': round(T, 3), 'val_acc': round(m['accuracy'], 4),
                     'val_macro_f1': round(m['macro_f1'], 4), 'val_nll': round(m['nll'], 4), 'val_wrong_over_90': m['wrong_over_90'],
                     'val_recall': m['recall'], 'chosen_so_far': improved, 'seconds': round(time.time() - t0, 1)})
        print(f"ep {ep:2d} [{stage}] loss {loss_sum / n:.3f} T {T:.2f} | val acc {m['accuracy']:.3f} F1 {m['macro_f1']:.3f} nll {m['nll']:.3f} "
              f"w90 {m['wrong_over_90']} | recall " + ' '.join(f"{v:.2f}" for v in m['recall'].values()) +
              f"{' *' if improved else ''} | {time.time() - t0:.0f}s", flush=True)
        json.dump({'best': {k: v for k, v in best.items() if k != 'key'}, 'log': logs}, open(os.path.join(OUT, 'training_log.json'), 'w'), indent=1)
        return improved

    for p in model.features.parameters():
        p.requires_grad = False
    opt = torch.optim.AdamW(model.classifier.parameters(), lr=1e-3, weight_decay=1e-4)
    ep = 0
    for _ in range(HEAD_EPOCHS):
        ep += 1
        run_epoch(opt, None, 'head', ep)
    for name, p in model.features.named_parameters():
        p.requires_grad = int(name.split('.')[0]) >= 7
    body = [p for p in model.features.parameters() if p.requires_grad]
    opt = torch.optim.AdamW([{'params': body, 'lr': 1e-4}, {'params': model.classifier.parameters(), 'lr': 5e-4}], weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=FT_EPOCHS)
    since = 0
    for _ in range(FT_EPOCHS):
        ep += 1
        since = 0 if run_epoch(opt, sched, 'finetune', ep) else since + 1
        if since >= PATIENCE:
            print('early stop'); break
    assert prod_hashes() == hashes, 'a public/models file changed!'
    print(f"best epoch {best['epoch']} temperature {best['temperature']:.3f}")


def onnx_probs(path, its):
    sess = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
    name = sess.get_inputs()[0].name
    out_name = [o.name for o in sess.get_outputs() if o.name != 'gradcam'][0]
    return np.stack([ev.to_probs(sess.run([out_name], {name: ev.preprocess(os.path.join(DATA, it['path']), True, 'crop')})[0][0]) for it in its])


def cmd_test():
    res_path = os.path.join(OUT, 'results.json')
    assert not os.path.exists(res_path), 'test already run once'
    log = json.load(open(os.path.join(OUT, 'training_log.json')))
    T = log['best']['temperature']
    hashes = prod_hashes()
    model = build_model()
    model.load_state_dict(torch.load(os.path.join(OUT, 'rice_best.pth'), map_location='cpu', weights_only=True))
    model.eval()
    with torch.no_grad():
        model.classifier[3].weight /= T
        model.classifier[3].bias /= T
    onnx_path, cam_path = os.path.join(OUT, 'rice_model.onnx'), os.path.join(OUT, 'rice_model_gradcam.onnx')
    for p in (onnx_path, cam_path):
        if os.path.exists(p):
            os.remove(p)
    torch.onnx.export(model, torch.randn(1, 3, 224, 224), onnx_path, export_params=True, opset_version=17, do_constant_folding=True,
                      input_names=['input'], output_names=['output'], dynamic_axes={'input': {0: 'batch'}, 'output': {0: 'batch'}}, dynamo=False)
    val, _ = items('val')
    xv = app_tensor(val[:16])
    with torch.no_grad():
        pt = model(xv).numpy()
    parity = float(np.abs(pt - ort.InferenceSession(onnx_path, providers=['CPUExecutionProvider']).run(None, {'input': xv.numpy()})[0]).max())
    assert parity < 1e-3
    cam = subprocess.run([sys.executable, '-I', os.path.join(DATA, 'scripts', 'add_gradcam_output.py'), onnx_path, cam_path], capture_output=True, text=True)
    print(cam.stdout, cam.stderr)
    assert cam.returncode == 0
    outs = [o.name for o in ort.InferenceSession(cam_path, providers=['CPUExecutionProvider']).get_outputs()]
    assert outs == ['output', 'gradcam'], outs

    test, d = items('test')
    y = [it['class_index'] for it in test]
    m = metrics_for(onnx_probs(cam_path, test), y)
    m['wilson_95_recall'] = {NAMES[c]: wilson(m['confusion_matrix'][c][c], sum(m['confusion_matrix'][c])) for c in range(NC)}
    m['wilson_95_accuracy'] = wilson(m['correct'], m['n'])
    rule = {
        '1_accuracy_at_least_90pct': m['accuracy'] >= 0.90,
        '2_every_class_recall_at_least_80pct': all(v >= 0.80 for v in m['recall'].values()),
        '3_wrong_over_90_at_most_3pct': m['wrong_over_90_share'] <= 0.03,
    }
    rule['pass_all'] = all(v is True for v in rule.values())
    assert prod_hashes() == hashes
    json.dump({'finished_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'best_epoch': log['best']['epoch'], 'temperature': T,
               'data': 'Rice leaf photos, Hugging Face Project-AgML/rice_disease_classification_bangladesh raw, CC BY 4.0; WHITE-BACKGROUND LEAVES ONLY (lab style)',
               'onnx_gradcam': os.path.relpath(cam_path, DATA), 'onnx_gradcam_sha256': pf.sha256(cam_path), 'outputs': outs,
               'pytorch_onnx_parity': parity, 'gradcam_check': cam.stdout.strip(), 'class_order': NAMES, 'caveat': 'white-background leaves only; not tested on field photos', 'adoption_rule': rule, 'test': m,
               'public_models_unchanged': hashes}, open(res_path, 'w', encoding='utf-8'), indent=1)
    print(json.dumps({k: m[k] for k in ('n', 'correct', 'accuracy', 'wilson_95_accuracy', 'macro_f1', 'recall', 'wilson_95_recall', 'wrong_over_90', 'confusion_matrix')}, indent=1))
    print(json.dumps(rule, indent=1))


if __name__ == '__main__':
    {'train': cmd_train, 'test': cmd_test}[sys.argv[1]]()

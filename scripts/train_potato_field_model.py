"""
Train our own potato leaf classifier (Early Blight / Healthy / Late Blight) on the sampled Tanzania field photos
(Zenodo 8286529, CC BY 4.0) and compare it ONCE with the website's current potato model on sealed test photos.

Steps
  1. Split (saved to EXP/potato_splits.json): byte-identical copies removed; photos grouped if their file numbers are
     close (same capture session / plant, blocks of 25) or they look alike (dHash <= 3); groups split 70/15/15 per class.
  2. Train: MobileNetV3-Large starting from the local tomato model weights (no download), new 3-class head,
     phone-camera augmentation. Diseased photos are also zoomed in deeply so "close-up" does not mean "healthy".
  3. Choose the best round on VALIDATION (average F1, early vs late blight mix-ups weigh in), calibrate confidence
     (temperature) on VALIDATION, export ONNX (+ parity check).
  4. Evaluate the new model and the website's potato model once on the TEST photos, website preprocessing for each.

Nothing in public/models is changed. data/benchmark/ is never read.
Usage: py -I -u scripts/train_potato_field_model.py
"""
import hashlib, importlib.util, json, os, random, re, sys, time
from collections import Counter, defaultdict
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

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXP = os.path.join(REPO, 'training_artifacts', 'experiments', 'phase_e_20261203_potato_field')
RAW = os.path.join(REPO, 'data', 'external_field', 'potato_tanzania_zenodo8286529', 'raw')
WEBSITE_MODEL = os.path.join(REPO, 'public', 'models', 'potato_disease.onnx')
FOLDERS = {'earlyblt': 0, 'healthy': 1, 'lateblt': 2}   # same order as the website's potato classes
NAMES = ['Early Blight', 'Healthy', 'Late Blight']
SEED, BLOCK, NEAR = 42, 25, 3


def load(name, rel):
    spec = importlib.util.spec_from_file_location(name, os.path.join(REPO, rel))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


tr = load('tr', 'scripts/train_tomato_field_candidate.py')
ev = load('ev', 'scripts/evaluate_models_per_class.py')


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for c in iter(lambda: f.read(1 << 20), b''):
            h.update(c)
    return h.hexdigest()


def dhash(path):
    im = Image.open(path)
    im.draft('L', (64, 64))
    px = np.asarray(im.convert('L').resize((9, 8), Image.BILINEAR), np.int16)
    return int(''.join('1' if b else '0' for b in (px[:, :-1] > px[:, 1:]).flatten()), 2)


# ---------------- 1. Split ----------------

def make_split():
    items, seen = [], set()
    for folder, c in FOLDERS.items():
        for f in sorted(os.listdir(os.path.join(RAW, folder))):
            if not f.lower().endswith(('.jpg', '.jpeg', '.png')):
                continue
            p = os.path.join(RAW, folder, f)
            h = sha256(p)
            if h in seen:
                continue
            seen.add(h)
            num = int(re.search(r'(\d+)', f).group(1))
            items.append({'path': os.path.relpath(p, REPO).replace(chr(92), '/'), 'class_index': c, 'sha256': h,
                          'num': num, '_dh': dhash(p)})
    parent = list(range(len(items)))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    block = {}
    for i, it in enumerate(items):
        key = (it['class_index'], it['num'] // BLOCK)
        if key in block:
            parent[find(i)] = find(block[key])
        else:
            block[key] = i
    H = np.array([it['_dh'] for it in items], np.uint64)
    for i in range(len(items)):
        d = np.unpackbits((H[i] ^ H[i + 1:]).view(np.uint8).reshape(-1, 8), axis=1).sum(1)
        for j in np.nonzero(d <= NEAR)[0]:
            parent[find(i)] = find(i + 1 + int(j))
    groups = defaultdict(list)
    for i in range(len(items)):
        groups[find(i)].append(i)
    rng = random.Random(SEED)
    for c in range(3):
        gs = [g for g, m in groups.items() if Counter(items[i]['class_index'] for i in m).most_common(1)[0][0] == c]
        rng.shuffle(gs)
        total = sum(len(groups[g]) for g in gs)
        got = {'test': 0, 'val': 0}
        for g in gs:
            split = 'test' if got['test'] < 0.15 * total else 'val' if got['val'] < 0.15 * total else 'train'
            if split != 'train':
                got[split] += len(groups[g])
            for i in groups[g]:
                items[i]['split'] = split
    # Closest photos in different splits (leak check).
    min_cross = 64
    for i in range(len(items)):
        d = np.unpackbits((H[i] ^ H).view(np.uint8).reshape(-1, 8), axis=1).sum(1)
        other = np.array([items[j]['split'] != items[i]['split'] for j in range(len(items))])
        if other.any():
            min_cross = min(min_cross, int(d[other].min()))
    for it in items:
        it['dhash'] = f"{it.pop('_dh'):016x}"
    counts = {s: dict(sorted(Counter(NAMES[it['class_index']] for it in items if it['split'] == s).items())) for s in ('train', 'val', 'test')}
    return items, counts, min_cross, len(groups)


# ---------------- 2. Training ----------------

class PotatoTransform(tr.TrainTransform):
    def __init__(self, seed):
        super().__init__(None, seed)
        self.rrc = transforms.RandomResizedCrop(224, scale=(0.12, 1.0), ratio=(0.75, 1.33))  # deep zoom-ins too


class PotatoDataset(Dataset):
    def __init__(self, items, tf=None):
        self.items, self.tf = items, tf

    def __len__(self):
        return len(self.items)

    def __getitem__(self, i):
        it = self.items[i]
        im = tr.load_rgb(os.path.join(REPO, it['path']))
        return (self.tf(im, 'field') if self.tf else tr.EVAL_TF(im)), it['class_index'], i


def build_model():
    model = tr.build_model()  # tomato weights (hash-checked inside), fused MobileNetV3-Large
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, 3)
    return model


def macro_f1(y, p):
    f1s = []
    for c in range(3):
        tp = sum(1 for a, b in zip(y, p) if a == c == b)
        fp = sum(1 for a, b in zip(y, p) if a != c and b == c)
        fn = sum(1 for a, b in zip(y, p) if a == c and b != c)
        f1s.append(2 * tp / (2 * tp + fp + fn) if tp else 0.0)
    return float(np.mean(f1s))


@torch.no_grad()
def predict(model, loader):
    model.eval()
    out, idx = [], []
    for x, _, i in loader:
        out.append(model(x))
        idx.append(i)
    order = torch.cat(idx).argsort()
    return torch.cat(out)[order]


def main():
    os.makedirs(EXP, exist_ok=True)
    web_hash = sha256(WEBSITE_MODEL)
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)

    items, counts, min_cross, n_groups = make_split()
    with open(os.path.join(EXP, 'potato_splits.json'), 'w', encoding='utf-8') as fh:
        json.dump({'seed': SEED, 'block': BLOCK, 'near_dhash': NEAR, 'groups': n_groups, 'counts': counts,
                   'min_dhash_between_splits': min_cross, 'items': items}, fh, indent=1)
    print(f'photos {len(items)} in {n_groups} groups | closest photos in different splits: dHash {min_cross}')
    for s, c in counts.items():
        print(f'  {s:5s} {c}')
    train = [it for it in items if it['split'] == 'train']
    val = [it for it in items if it['split'] == 'val']
    yv = [it['class_index'] for it in val]

    cnt = Counter(it['class_index'] for it in train)
    sampler = WeightedRandomSampler([1.0 / cnt[it['class_index']] for it in train], num_samples=len(train), replacement=True,
                                    generator=torch.Generator().manual_seed(SEED))
    train_dl = DataLoader(PotatoDataset(train, PotatoTransform(SEED)), batch_size=24, sampler=sampler, num_workers=0)
    val_dl = DataLoader(PotatoDataset(val), batch_size=48, shuffle=False, num_workers=0)

    model = build_model()
    crit = nn.CrossEntropyLoss(label_smoothing=0.1)
    best = {'score': -1, 'epoch': None}
    best_path = os.path.join(EXP, 'potato_best.pth')
    logs = []

    def run_epoch(opt, sched, stage, ep):
        model.train()
        t0, loss_sum, n = time.time(), 0.0, 0
        for x, y, _ in train_dl:
            opt.zero_grad()
            loss = crit(model(x), y)
            loss.backward()
            opt.step()
            loss_sum += loss.item() * len(y)
            n += len(y)
        if sched:
            sched.step()
        p = predict(model, val_dl).argmax(1).tolist()
        f1 = macro_f1(yv, p)
        acc = float(np.mean([a == b for a, b in zip(yv, p)]))
        blight_mix = sum(1 for a, b in zip(yv, p) if {a, b} == {0, 2}) / max(1, sum(1 for a in yv if a in (0, 2)))
        score = f1 - 0.5 * blight_mix
        improved = score > best['score']
        if improved:
            best.update(score=score, epoch=ep)
            torch.save(model.state_dict(), best_path)
        rec = {'epoch': ep, 'stage': stage, 'loss': round(loss_sum / n, 4), 'val_acc': round(acc, 4), 'val_f1': round(f1, 4),
               'val_blight_mixups': round(blight_mix, 4), 'score': round(score, 4), 'seconds': round(time.time() - t0, 1)}
        logs.append(rec)
        print(f"ep {ep:2d} [{stage}] loss {rec['loss']:.3f} | val acc {acc:.3f} F1 {f1:.3f} blight mix-ups {blight_mix:.3f} "
              f"| score {score:.4f}{' *' if improved else ''} | {rec['seconds']}s", flush=True)
        with open(os.path.join(EXP, 'potato_training_log.json'), 'w', encoding='utf-8') as fh:
            json.dump(logs, fh, indent=1)
        return improved

    for p in model.features.parameters():
        p.requires_grad = False
    opt = torch.optim.AdamW(model.classifier.parameters(), lr=1e-3, weight_decay=1e-4)
    ep = 0
    for _ in range(3):
        ep += 1
        run_epoch(opt, None, 'head', ep)
    for name, p in model.features.named_parameters():
        p.requires_grad = int(name.split('.')[0]) >= 7
    body = [p for p in model.features.parameters() if p.requires_grad]
    opt = torch.optim.AdamW([{'params': body, 'lr': 1e-4}, {'params': model.classifier.parameters(), 'lr': 5e-4}], weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=20)
    since = 0
    for _ in range(20):
        ep += 1
        since = 0 if run_epoch(opt, sched, 'finetune', ep) else since + 1
        if since >= 6:
            print('early stop: no validation improvement for 6 epochs')
            break

    # ---- 3. Calibrate on validation, export ----
    model.load_state_dict(torch.load(best_path, map_location='cpu', weights_only=True))
    model.eval()
    with torch.no_grad():
        xv = torch.from_numpy(np.concatenate([ev.preprocess(os.path.join(REPO, it['path']), True, 'crop') for it in val]))
        lv = model(xv)
    log_t = torch.zeros(1, requires_grad=True)
    lbfgs = torch.optim.LBFGS([log_t], lr=0.05, max_iter=200)
    def closure():
        lbfgs.zero_grad()
        loss = nn.functional.cross_entropy(lv / log_t.exp(), torch.tensor(yv))
        loss.backward()
        return loss
    lbfgs.step(closure)
    T = float(log_t.exp().detach())
    with torch.no_grad():
        model.classifier[3].weight /= T
        model.classifier[3].bias /= T
    onnx_path = os.path.join(EXP, 'potato_field_model.onnx')
    torch.onnx.export(model, torch.randn(1, 3, 224, 224), onnx_path, export_params=True, opset_version=17, do_constant_folding=True,
                      input_names=['input'], output_names=['output'], dynamic_axes={'input': {0: 'batch'}, 'output': {0: 'batch'}},
                      dynamo=False)
    with torch.no_grad():
        pt = model(xv[:24]).numpy()
    parity = float(np.abs(pt - ort.InferenceSession(onnx_path, providers=['CPUExecutionProvider']).run(None, {'input': xv[:24].numpy()})[0]).max())
    assert parity < 1e-3, 'ONNX export does not match PyTorch'
    print(f'best epoch {best["epoch"]} | temperature {T:.3f} | ONNX parity {parity:.1e}')

    # ---- 4. One-time test ----
    test = [it for it in items if it['split'] == 'test']
    yt = [it['class_index'] for it in test]
    results = {}
    for name, path, imagenet in [('website_potato_model', WEBSITE_MODEL, False), ('new_potato_field_model', onnx_path, True)]:
        sess = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
        inp = sess.get_inputs()[0].name
        probs = np.stack([ev.to_probs(sess.run(None, {inp: ev.preprocess(os.path.join(REPO, it['path']), imagenet, 'crop')})[0][0]) for it in test])
        p = probs.argmax(1)
        s = np.sort(probs, 1)[:, ::-1] * 100
        unc = (s[:, 0] < 60) | (s[:, 0] - s[:, 1] < 10)
        m = ev.metrics(yt, p.tolist(), (probs.max(1) * 100).tolist(), unc.tolist(), NAMES)
        m['correct'] = int((p == np.array(yt)).sum())
        m['blight_mixups'] = int(sum(1 for a, b in zip(yt, p) if {a, int(b)} == {0, 2}))
        results[name] = m

    assert sha256(WEBSITE_MODEL) == web_hash, 'website potato model changed!'
    summary = {'finished_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'best_epoch': best['epoch'],
               'temperature': T, 'onnx': os.path.relpath(onnx_path, REPO), 'onnx_sha256': sha256(onnx_path),
               'onnx_bytes': os.path.getsize(onnx_path), 'parity': parity, 'website_model_sha256_unchanged': web_hash,
               'test_photos': len(test), 'results': results}
    with open(os.path.join(EXP, 'potato_results.json'), 'w', encoding='utf-8') as fh:
        json.dump(summary, fh, indent=1)

    print(f'\n===== TEST ({len(test)} photos) =====')
    for name, m in results.items():
        u = m['uncertain_rule']
        print(f"{name:24s} correct {m['correct']}/{len(test)} ({100 * m['accuracy']:.1f}%)  F1 {100 * m['macro_f1_present_classes']:.1f}  "
              f"blight mix-ups {m['blight_mixups']}  wrong>90% {m['wrong_with_confidence_over_90']}  ECE {100 * m['ece']:.1f}  "
              f"uncertain caught {u['wrong_flagged']}/{u['wrong_total']}")
        for c in range(3):
            print(f"    true {NAMES[c]:13s} -> " + ', '.join(f'{NAMES[j]} {v}' for j, v in enumerate(m['confusion_matrix'][c]) if v))


if __name__ == '__main__':
    main()

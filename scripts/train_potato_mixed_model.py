"""
Mixed-source potato model: Tanzania field photos (Zenodo 8286529) + PlantDoc potato TRAIN-split photos.

Splits
  Tanzania : the existing EXP/potato_splits.json (train / val / test).
  PlantDoc : new split saved to EXP/potato_plantdoc_splits.json. Byte-identical copies removed; look-alike photos
             (dHash <= 3) grouped; per class 50% train / 25% validation / 25% test.
Training   : start from the local tomato weights, 3-class head; half of each batch draws from each source, equal per class
             within a source (PlantDoc has no healthy class). Same phone-camera augmentation with deep zoom-ins.
Choice     : best round = PlantDoc validation average F1 (Early vs Late Blight), only if Tanzania validation accuracy >= 90%
             and Tanzania validation healthy recall >= 90%. Confidence calibration on both validation sets.
Final test : once, website potato model vs mixed model, on PlantDoc test and Tanzania test, website preprocessing for each.

Nothing in public/models is changed. data/benchmark/ is never read.
Usage: py -I -u scripts/train_potato_mixed_model.py
"""
import hashlib, importlib.util, json, os, random, sys, time
from collections import Counter, defaultdict
from datetime import datetime, timezone

import numpy as np
import onnxruntime as ort
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, WeightedRandomSampler

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location('pf', os.path.join(REPO, 'scripts', 'train_potato_field_model.py'))
pf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pf)
EXP, ev, NAMES = pf.EXP, pf.ev, pf.NAMES
PD_ROOT = os.path.join(REPO, 'data', 'external_field', 'plantdoc_potato_train')
PD_FOLDERS = {'Potato leaf early blight': 0, 'Potato leaf late blight': 2}
OUT = os.path.join(EXP, 'mixed')
SEED = 42


def plantdoc_split(tanzania_items):
    items, seen = [], set()
    for folder, c in PD_FOLDERS.items():
        for f in sorted(os.listdir(os.path.join(PD_ROOT, folder))):
            p = os.path.join(PD_ROOT, folder, f)
            h = pf.sha256(p)
            if h in seen:
                continue
            seen.add(h)
            items.append({'path': os.path.relpath(p, REPO).replace(chr(92), '/'), 'class_index': c, 'sha256': h,
                          'source': 'plantdoc', '_dh': pf.dhash(p)})
    H = np.array([it['_dh'] for it in items], np.uint64)
    T = np.array([int(it['dhash'], 16) for it in tanzania_items], np.uint64)
    pc = lambda a: np.unpackbits(a.view(np.uint8).reshape(-1, 8), axis=1).sum(1)
    cross_tanzania = int(min(pc(h ^ T).min() for h in H))
    parent = list(range(len(items)))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for i in range(len(items)):
        for j in np.nonzero(pc(H[i] ^ H[i + 1:]) <= pf.NEAR)[0]:
            parent[find(i)] = find(i + 1 + int(j))
    groups = defaultdict(list)
    for i in range(len(items)):
        groups[find(i)].append(i)
    rng = random.Random(SEED)
    for c in PD_FOLDERS.values():
        gs = [g for g, m in groups.items() if Counter(items[i]['class_index'] for i in m).most_common(1)[0][0] == c]
        rng.shuffle(gs)
        total = sum(len(groups[g]) for g in gs)
        got = {'test': 0, 'val': 0}
        for g in gs:
            split = 'test' if got['test'] < 0.25 * total else 'val' if got['val'] < 0.25 * total else 'train'
            if split != 'train':
                got[split] += len(groups[g])
            for i in groups[g]:
                items[i]['split'] = split
    for it in items:
        it['dhash'] = f"{it.pop('_dh'):016x}"
    return items, cross_tanzania


def main():
    os.makedirs(OUT, exist_ok=True)
    web_hash = pf.sha256(pf.WEBSITE_MODEL)
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)

    tz = json.load(open(os.path.join(EXP, 'potato_splits.json'), encoding='utf-8'))['items']
    for it in tz:
        it['source'] = 'tanzania'
    pd, cross = plantdoc_split(tz)
    with open(os.path.join(EXP, 'potato_plantdoc_splits.json'), 'w', encoding='utf-8') as fh:
        json.dump({'seed': SEED, 'closest_to_tanzania_dhash': cross, 'items': pd}, fh, indent=1)
    for s in ('train', 'val', 'test'):
        print(f"PlantDoc {s:5s} " + str(dict(sorted(Counter(NAMES[it['class_index']] for it in pd if it['split'] == s).items()))))
    print(f'closest PlantDoc photo to any Tanzania photo: dHash {cross}')

    train = [it for it in tz + pd if it['split'] == 'train']
    cnt = Counter((it['source'], it['class_index']) for it in train)
    n_cls = {s: len({c for (ss, c) in cnt if ss == s}) for s in ('tanzania', 'plantdoc')}
    weights = [0.5 / n_cls[it['source']] / cnt[(it['source'], it['class_index'])] for it in train]
    sampler = WeightedRandomSampler(weights, num_samples=len(train), replacement=True, generator=torch.Generator().manual_seed(SEED))
    train_dl = DataLoader(pf.PotatoDataset(train, pf.PotatoTransform(SEED)), batch_size=24, sampler=sampler, num_workers=0)
    tz_val = [it for it in tz if it['split'] == 'val']
    pd_val = [it for it in pd if it['split'] == 'val']
    tz_val_dl = DataLoader(pf.PotatoDataset(tz_val), batch_size=48, num_workers=0)
    pd_val_dl = DataLoader(pf.PotatoDataset(pd_val), batch_size=48, num_workers=0)
    y_tz = [it['class_index'] for it in tz_val]
    y_pd = [it['class_index'] for it in pd_val]

    def blight_f1(y, p):
        f1s = []
        for c in (0, 2):
            tp = sum(1 for a, b in zip(y, p) if a == c == b)
            fp = sum(1 for a, b in zip(y, p) if a != c and b == c)
            fn = sum(1 for a, b in zip(y, p) if a == c and b != c)
            f1s.append(2 * tp / (2 * tp + fp + fn) if tp else 0.0)
        return float(np.mean(f1s))

    model = pf.build_model()
    crit = nn.CrossEntropyLoss(label_smoothing=0.1)
    best = {'score': -1, 'epoch': None}
    best_path = os.path.join(OUT, 'potato_mixed_best.pth')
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
        p_tz = pf.predict(model, tz_val_dl).argmax(1).tolist()
        p_pd = pf.predict(model, pd_val_dl).argmax(1).tolist()
        tz_acc = float(np.mean([a == b for a, b in zip(y_tz, p_tz)]))
        tz_healthy = float(np.mean([b == 1 for a, b in zip(y_tz, p_tz) if a == 1]))
        pd_acc = float(np.mean([a == b for a, b in zip(y_pd, p_pd)]))
        pd_f1 = blight_f1(y_pd, p_pd)
        ok = tz_acc >= 0.9 and tz_healthy >= 0.9
        score = pd_f1 if ok else -1
        improved = score > best['score']
        if improved:
            best.update(score=score, epoch=ep)
            torch.save(model.state_dict(), best_path)
        rec = {'epoch': ep, 'stage': stage, 'loss': round(loss_sum / n, 4), 'plantdoc_val_acc': round(pd_acc, 4), 'plantdoc_val_f1': round(pd_f1, 4),
               'tanzania_val_acc': round(tz_acc, 4), 'tanzania_val_healthy': round(tz_healthy, 4), 'score': round(score, 4),
               'seconds': round(time.time() - t0, 1)}
        logs.append(rec)
        print(f"ep {ep:2d} [{stage}] loss {rec['loss']:.3f} | PlantDoc val acc {pd_acc:.3f} F1 {pd_f1:.3f} | Tanzania val acc {tz_acc:.3f} "
              f"healthy {tz_healthy:.3f} | score {score:.4f}{' *' if improved else ''} | {rec['seconds']}s", flush=True)
        with open(os.path.join(OUT, 'training_log.json'), 'w', encoding='utf-8') as fh:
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

    # Calibrate on both validation sets, export.
    model.load_state_dict(torch.load(best_path, map_location='cpu', weights_only=True))
    model.eval()
    val = tz_val + pd_val
    with torch.no_grad():
        xv = torch.from_numpy(np.concatenate([ev.preprocess(os.path.join(REPO, it['path']), True, 'crop') for it in val]))
        lv = model(xv)
    yv = torch.tensor([it['class_index'] for it in val])
    log_t = torch.zeros(1, requires_grad=True)
    lbfgs = torch.optim.LBFGS([log_t], lr=0.05, max_iter=200)
    def closure():
        lbfgs.zero_grad()
        loss = nn.functional.cross_entropy(lv / log_t.exp(), yv)
        loss.backward()
        return loss
    lbfgs.step(closure)
    T = float(log_t.exp().detach())
    with torch.no_grad():
        model.classifier[3].weight /= T
        model.classifier[3].bias /= T
    onnx_path = os.path.join(OUT, 'potato_mixed_model.onnx')
    torch.onnx.export(model, torch.randn(1, 3, 224, 224), onnx_path, export_params=True, opset_version=17, do_constant_folding=True,
                      input_names=['input'], output_names=['output'], dynamic_axes={'input': {0: 'batch'}, 'output': {0: 'batch'}},
                      dynamo=False)
    with torch.no_grad():
        pt = model(xv[:24]).numpy()
    parity = float(np.abs(pt - ort.InferenceSession(onnx_path, providers=['CPUExecutionProvider']).run(None, {'input': xv[:24].numpy()})[0]).max())
    assert parity < 1e-3
    print(f'best epoch {best["epoch"]} | temperature {T:.3f} | ONNX parity {parity:.1e}')

    # One-time test.
    sets = {'plantdoc_test': [it for it in pd if it['split'] == 'test'], 'tanzania_test': [it for it in tz if it['split'] == 'test']}
    results = {}
    for sname, items in sets.items():
        y = [it['class_index'] for it in items]
        results[sname] = {}
        for name, path, imagenet in [('website_potato_model', pf.WEBSITE_MODEL, False), ('mixed_model', onnx_path, True)]:
            sess = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
            inp = sess.get_inputs()[0].name
            probs = np.stack([ev.to_probs(sess.run(None, {inp: ev.preprocess(os.path.join(REPO, it['path']), imagenet, 'crop')})[0][0]) for it in items])
            p = probs.argmax(1)
            s = np.sort(probs, 1)[:, ::-1] * 100
            unc = (s[:, 0] < 60) | (s[:, 0] - s[:, 1] < 10)
            m = ev.metrics(y, p.tolist(), (probs.max(1) * 100).tolist(), unc.tolist(), NAMES)
            m['correct'] = int((p == np.array(y)).sum())
            results[sname][name] = m
    assert pf.sha256(pf.WEBSITE_MODEL) == web_hash
    with open(os.path.join(OUT, 'results.json'), 'w', encoding='utf-8') as fh:
        json.dump({'finished_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'best_epoch': best['epoch'], 'temperature': T,
                   'onnx': os.path.relpath(onnx_path, REPO), 'onnx_sha256': pf.sha256(onnx_path), 'parity': parity, 'results': results}, fh, indent=1)
    for sname, res in results.items():
        print(f'\n===== {sname} ({len(sets[sname])} photos) =====')
        for name, m in res.items():
            u = m['uncertain_rule']
            print(f"{name:22s} correct {m['correct']}/{len(sets[sname])} ({100 * m['accuracy']:.1f}%)  wrong>90% {m['wrong_with_confidence_over_90']}  "
                  f"uncertain caught {u['wrong_flagged']}/{u['wrong_total']}")
            for c in sorted(set(it['class_index'] for it in sets[sname])):
                print(f"    true {NAMES[c]:13s} -> " + ', '.join(f'{NAMES[j]} {v}' for j, v in enumerate(m['confusion_matrix'][c]) if v))


if __name__ == '__main__':
    main()

"""
Potato model v3: the live mixed model's recipe (Tanzania field + PlantDoc) PLUS PlantVillage lab photos, to fix the
live model calling every healthy lab potato leaf "Late Blight" (0 of 10 right in Leaves/Potato, 2026-12-04).

Data
  Tanzania + PlantDoc : the same splits as the live model (potato_splits.json, potato_plantdoc_splits.json), unchanged.
  PlantVillage lab    : data/external_field/plantvillage_potato_github/raw/color/Potato___* (GitHub spMohanty/PlantVillage-Dataset,
                        downloaded 2026-12-04 with the user's approval). Look-alike photos (dHash <= 8) are grouped, then each
                        class is split by group about 60% train / 20% validation / 20% test.
  Kept out of training: every photo in Leaves/Potato (28 PlantVillage-style photos, 4 of them in the guides' demo folder),
                        matched by exact copy, PlantVillage photo id in the file name, or dHash <= 8. They are an extra test.
Training   : same start (local tomato weights), augmentation, two stages and early stop as train_potato_mixed_model.py.
             Each batch draws one third from each source, equal per class within a source.
Choice     : best round = PlantDoc validation blight F1 (as before), only if Tanzania validation accuracy >= 90%,
             Tanzania validation healthy recall >= 90%, lab validation accuracy >= 90% and lab validation healthy recall >= 90%.
Calibration: temperature fitted on all three validation sets.

ADOPTION RULE (fixed before training): recommend the new model for the website only if, on the sealed tests, compared with
the live website model (public/models/potato_field_mixed.onnx):
  1. Tanzania test right answers: at most 2 fewer (of 230);
  2. PlantDoc test right answers: at most 2 fewer (of 52);
  3. Healthy lab leaves (PlantVillage lab test healthy + Leaves/Potato healthy): at least 80% right;
  4. Wrong answers with > 90% confidence, all field tests together: not more than the live model.
Even then the website is not changed without the user's yes.

Nothing in public/models is changed. data/benchmark/ is never read.
Usage: py -I -u scripts/train_potato_lab_mixed_model.py
"""
import importlib.util, json, os, random, re, sys, time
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
LAB_ROOT = os.path.join(REPO, 'data', 'external_field', 'plantvillage_potato_github', 'raw', 'color')
LAB_FOLDERS = {'Potato___Early_blight': 0, 'Potato___healthy': 1, 'Potato___Late_blight': 2}
LEAVES_ROOT = os.path.join(REPO, 'Leaves', 'Potato')
LEAVES_FOLDERS = {'Potato__Early_Blight': 0, 'Potato__Healthy_Leaf': 1, 'Potato__Late_Blight': 2}
LIVE_MODEL = os.path.join(REPO, 'public', 'models', 'potato_field_mixed.onnx')
OUT = os.path.join(REPO, 'training_artifacts', 'experiments', 'phase_h_20261204_potato_lab_mixed')
SEED, LAB_NEAR = 42, 8
UUID = re.compile(r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}')
pc = lambda a: np.unpackbits(a.view(np.uint8).reshape(-1, 8), axis=1).sum(1)


def rel(p):
    return os.path.relpath(p, REPO).replace(chr(92), '/')


def leaves_items():
    items = []
    for folder, c in LEAVES_FOLDERS.items():
        for f in sorted(os.listdir(os.path.join(LEAVES_ROOT, folder))):
            p = os.path.join(LEAVES_ROOT, folder, f)
            m = UUID.search(f)
            items.append({'path': rel(p), 'class_index': c, 'sha256': pf.sha256(p), 'dhash': f'{pf.dhash(p):016x}',
                          'uuid': m.group(0) if m else None, 'source': 'leaves', 'split': 'extra_test'})
    return items


def lab_split(leaves, field_tests):
    l_sha = {it['sha256'] for it in leaves}
    l_uuid = {it['uuid'] for it in leaves if it['uuid']}
    l_dh = np.array([int(it['dhash'], 16) for it in leaves], np.uint64)
    items, seen, dropped = [], set(), Counter()
    for folder, c in LAB_FOLDERS.items():
        for f in sorted(os.listdir(os.path.join(LAB_ROOT, folder))):
            p = os.path.join(LAB_ROOT, folder, f)
            h, m, d = pf.sha256(p), UUID.search(f), pf.dhash(p)
            if h in seen:
                dropped['exact repeat inside download'] += 1
                continue
            seen.add(h)
            if h in l_sha or (m and m.group(0) in l_uuid) or pc(np.uint64(d) ^ l_dh).min() <= LAB_NEAR:
                dropped['same as or looks like a Leaves/Potato photo'] += 1
                continue
            items.append({'path': rel(p), 'class_index': c, 'sha256': h, 'source': 'lab', '_dh': d})
    H = np.array([it['_dh'] for it in items], np.uint64)
    F = np.array([int(it['dhash'], 16) for it in field_tests], np.uint64)
    closest_field = int(min(pc(h ^ F).min() for h in H))
    parent = list(range(len(items)))
    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for i in range(len(items)):
        for j in np.nonzero(pc(H[i] ^ H[i + 1:]) <= LAB_NEAR)[0]:
            parent[find(i)] = find(i + 1 + int(j))
    groups = defaultdict(list)
    for i in range(len(items)):
        groups[find(i)].append(i)
    rng = random.Random(SEED)
    for c in LAB_FOLDERS.values():
        gs = [g for g, mem in groups.items() if Counter(items[i]['class_index'] for i in mem).most_common(1)[0][0] == c]
        rng.shuffle(gs)
        total = sum(len(groups[g]) for g in gs)
        got = {'test': 0, 'val': 0}
        for g in gs:
            split = 'test' if got['test'] < 0.2 * total else 'val' if got['val'] < 0.2 * total else 'train'
            if split != 'train':
                got[split] += len(groups[g])
            for i in groups[g]:
                items[i]['split'] = split
    # Groups whose members have mixed classes: drop (label conflict).
    for g, mem in groups.items():
        if len({items[i]['class_index'] for i in mem}) > 1:
            for i in mem:
                items[i]['split'] = 'dropped_label_conflict'
    for it in items:
        it['dhash'] = f"{it.pop('_dh'):016x}"
    return items, dict(dropped), closest_field, len(groups)


def main():
    os.makedirs(OUT, exist_ok=True)
    protected = {p: pf.sha256(p) for p in [LIVE_MODEL] + [os.path.join(REPO, 'public', 'models', f) for f in os.listdir(os.path.join(REPO, 'public', 'models')) if f.endswith('.onnx')]}
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)

    tz = json.load(open(os.path.join(EXP, 'potato_splits.json'), encoding='utf-8'))['items']
    for it in tz:
        it['source'] = 'tanzania'
    pd = json.load(open(os.path.join(EXP, 'potato_plantdoc_splits.json'), encoding='utf-8'))['items']
    leaves = leaves_items()
    field_tests = [it for it in tz + pd if it['split'] == 'test']
    lab, dropped, closest_field, n_groups = lab_split(leaves, field_tests)
    counts = {s: dict(sorted(Counter(NAMES[it['class_index']] for it in lab if it['split'] == s).items())) for s in ('train', 'val', 'test', 'dropped_label_conflict')}
    with open(os.path.join(OUT, 'lab_splits.json'), 'w', encoding='utf-8') as fh:
        json.dump({'seed': SEED, 'near_dhash': LAB_NEAR, 'groups': n_groups, 'dropped': dropped, 'counts': counts,
                   'closest_lab_photo_to_any_field_test_photo_dhash': closest_field, 'items': lab, 'leaves_extra_test': leaves}, fh, indent=1)
    print('lab split', counts, '| left out', dropped, '| closest lab photo to a field test photo: dHash', closest_field, flush=True)

    train = [it for it in tz + pd + lab if it['split'] == 'train']
    cnt = Counter((it['source'], it['class_index']) for it in train)
    n_cls = {s: len({c for (ss, c) in cnt if ss == s}) for s in ('tanzania', 'plantdoc', 'lab')}
    weights = [1 / 3 / n_cls[it['source']] / cnt[(it['source'], it['class_index'])] for it in train]
    sampler = WeightedRandomSampler(weights, num_samples=len(train), replacement=True, generator=torch.Generator().manual_seed(SEED))
    train_dl = DataLoader(pf.PotatoDataset(train, pf.PotatoTransform(SEED)), batch_size=24, sampler=sampler, num_workers=0)
    vals = {s: [it for it in src if it['split'] == 'val'] for s, src in (('tanzania', tz), ('plantdoc', pd), ('lab', lab))}
    val_dl = {s: DataLoader(pf.PotatoDataset(v), batch_size=48, num_workers=0) for s, v in vals.items()}
    yv = {s: [it['class_index'] for it in v] for s, v in vals.items()}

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
    best_path = os.path.join(OUT, 'potato_lab_mixed_best.pth')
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
        p = {s: pf.predict(model, dl).argmax(1).tolist() for s, dl in val_dl.items()}
        acc = {s: float(np.mean([a == b for a, b in zip(yv[s], p[s])])) for s in p}
        healthy = {s: float(np.mean([b == 1 for a, b in zip(yv[s], p[s]) if a == 1])) for s in ('tanzania', 'lab')}
        pd_f1 = blight_f1(yv['plantdoc'], p['plantdoc'])
        ok = acc['tanzania'] >= 0.9 and healthy['tanzania'] >= 0.9 and acc['lab'] >= 0.9 and healthy['lab'] >= 0.9
        score = pd_f1 if ok else -1
        improved = score > best['score']
        if improved:
            best.update(score=score, epoch=ep)
            torch.save(model.state_dict(), best_path)
        rec = {'epoch': ep, 'stage': stage, 'loss': round(loss_sum / n, 4), 'plantdoc_val_acc': round(acc['plantdoc'], 4),
               'plantdoc_val_f1': round(pd_f1, 4), 'tanzania_val_acc': round(acc['tanzania'], 4), 'tanzania_val_healthy': round(healthy['tanzania'], 4),
               'lab_val_acc': round(acc['lab'], 4), 'lab_val_healthy': round(healthy['lab'], 4), 'score': round(score, 4), 'seconds': round(time.time() - t0, 1)}
        logs.append(rec)
        print(f"ep {ep:2d} [{stage}] loss {rec['loss']:.3f} | PlantDoc val acc {acc['plantdoc']:.3f} F1 {pd_f1:.3f} | Tanzania val {acc['tanzania']:.3f} "
              f"healthy {healthy['tanzania']:.3f} | lab val {acc['lab']:.3f} healthy {healthy['lab']:.3f} | score {score:.4f}{' *' if improved else ''} | {rec['seconds']}s", flush=True)
        with open(os.path.join(OUT, 'training_log.json'), 'w', encoding='utf-8') as fh:
            json.dump(logs, fh, indent=1)
        return improved

    for prm in model.features.parameters():
        prm.requires_grad = False
    opt = torch.optim.AdamW(model.classifier.parameters(), lr=1e-3, weight_decay=1e-4)
    ep = 0
    for _ in range(3):
        ep += 1
        run_epoch(opt, None, 'head', ep)
    for name, prm in model.features.named_parameters():
        prm.requires_grad = int(name.split('.')[0]) >= 7
    body = [prm for prm in model.features.parameters() if prm.requires_grad]
    opt = torch.optim.AdamW([{'params': body, 'lr': 1e-4}, {'params': model.classifier.parameters(), 'lr': 5e-4}], weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=20)
    since = 0
    for _ in range(20):
        ep += 1
        since = 0 if run_epoch(opt, sched, 'finetune', ep) else since + 1
        if since >= 6:
            print('early stop: no validation improvement for 6 epochs')
            break
    if best['epoch'] is None:
        print('NO ROUND PASSED THE VALIDATION GATES - no model exported')
        return

    # Calibrate on all validation sets, export.
    model.load_state_dict(torch.load(best_path, map_location='cpu', weights_only=True))
    model.eval()
    val = vals['tanzania'] + vals['plantdoc'] + vals['lab']
    with torch.no_grad():
        xv = torch.from_numpy(np.concatenate([ev.preprocess(os.path.join(REPO, it['path']), True, 'crop') for it in val]))
        lv = model(xv)
    yt = torch.tensor([it['class_index'] for it in val])
    log_t = torch.zeros(1, requires_grad=True)
    lbfgs = torch.optim.LBFGS([log_t], lr=0.05, max_iter=200)
    def closure():
        lbfgs.zero_grad()
        loss = nn.functional.cross_entropy(lv / log_t.exp(), yt)
        loss.backward()
        return loss
    lbfgs.step(closure)
    T = float(log_t.exp().detach())
    with torch.no_grad():
        model.classifier[3].weight /= T
        model.classifier[3].bias /= T
    onnx_path = os.path.join(OUT, 'potato_lab_mixed_model.onnx')
    torch.onnx.export(model, torch.randn(1, 3, 224, 224), onnx_path, export_params=True, opset_version=17, do_constant_folding=True,
                      input_names=['input'], output_names=['output'], dynamic_axes={'input': {0: 'batch'}, 'output': {0: 'batch'}},
                      dynamo=False)
    with torch.no_grad():
        pt = model(xv[:24]).numpy()
    parity = float(np.abs(pt - ort.InferenceSession(onnx_path, providers=['CPUExecutionProvider']).run(None, {'input': xv[:24].numpy()})[0]).max())
    assert parity < 1e-3
    print(f'best epoch {best["epoch"]} | temperature {T:.3f} | ONNX parity {parity:.1e}', flush=True)

    # One-time sealed test: live website model vs new model, both with ImageNet preprocessing (as on the website).
    sets = {'tanzania_test': [it for it in tz if it['split'] == 'test'], 'plantdoc_test': [it for it in pd if it['split'] == 'test'],
            'lab_test': [it for it in lab if it['split'] == 'test'], 'leaves_potato': leaves}
    results = {}
    for sname, items in sets.items():
        y = [it['class_index'] for it in items]
        results[sname] = {}
        for name, path in (('live_website_model', LIVE_MODEL), ('new_model', onnx_path)):
            sess = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
            inp = sess.get_inputs()[0].name
            probs = np.stack([ev.to_probs(sess.run(None, {inp: ev.preprocess(os.path.join(REPO, it['path']), True, 'crop')})[0][0]) for it in items])
            p = probs.argmax(1)
            s = np.sort(probs, 1)[:, ::-1] * 100
            unc = (s[:, 0] < 60) | (s[:, 0] - s[:, 1] < 10)
            m = ev.metrics(y, p.tolist(), (probs.max(1) * 100).tolist(), unc.tolist(), NAMES)
            m['correct'] = int((p == np.array(y)).sum())
            m['healthy_right'] = int(sum(1 for a, b in zip(y, p) if a == b == 1))
            m['healthy_total'] = int(sum(1 for a in y if a == 1))
            results[sname][name] = m
    for pth, h in protected.items():
        assert pf.sha256(pth) == h, f'protected model changed: {pth}'

    R = lambda s, n, k: results[s][n][k]
    healthy_lab = lambda n: (R('lab_test', n, 'healthy_right') + R('leaves_potato', n, 'healthy_right'),
                             R('lab_test', n, 'healthy_total') + R('leaves_potato', n, 'healthy_total'))
    conf_wrong = lambda n: R('tanzania_test', n, 'wrong_with_confidence_over_90') + R('plantdoc_test', n, 'wrong_with_confidence_over_90')
    hr, ht = healthy_lab('new_model')
    rule = {
        '1_tanzania_at_most_2_fewer': R('tanzania_test', 'new_model', 'correct') >= R('tanzania_test', 'live_website_model', 'correct') - 2,
        '2_plantdoc_at_most_2_fewer': R('plantdoc_test', 'new_model', 'correct') >= R('plantdoc_test', 'live_website_model', 'correct') - 2,
        '3_healthy_lab_at_least_80pct': ht > 0 and hr / ht >= 0.8,
        '4_confident_wrong_field_not_more': conf_wrong('new_model') <= conf_wrong('live_website_model'),
    }
    rule['recommend'] = all(rule.values())
    with open(os.path.join(OUT, 'results.json'), 'w', encoding='utf-8') as fh:
        json.dump({'finished_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'best_epoch': best['epoch'], 'temperature': T,
                   'onnx': rel(onnx_path), 'onnx_sha256': pf.sha256(onnx_path), 'parity': parity, 'lab_counts': counts,
                   'adoption_rule': rule, 'results': results}, fh, indent=1)
    for sname, res in results.items():
        print(f'\n===== {sname} ({len(sets[sname])} photos) =====')
        for name, m in res.items():
            print(f"{name:20s} correct {m['correct']}/{len(sets[sname])} ({100 * m['accuracy']:.1f}%)  healthy {m['healthy_right']}/{m['healthy_total']}  "
                  f"wrong>90% {m['wrong_with_confidence_over_90']}")
            for c in sorted(set(it['class_index'] for it in sets[sname])):
                print(f"    true {NAMES[c]:13s} -> " + ', '.join(f'{NAMES[j]} {v}' for j, v in enumerate(m['confusion_matrix'][c]) if v))
    print('\nadoption rule:', json.dumps(rule, indent=1))


if __name__ == '__main__':
    main()

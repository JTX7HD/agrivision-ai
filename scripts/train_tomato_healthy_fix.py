"""
Tomato "healthy-leaf fix": keep everything the production model learned about diseases and retrain only its final
decision layer (classifier[3], 1280 -> 10) so it can also recognise healthy field leaves.

Data use (no test photo is used for training or for any choice):
  train  : the 'train' split of training_artifacts/.../splits.json (PlantDoc train photos + PlantVillage anchors),
           with the same background randomisation / phone-camera augmentation as the field candidate.
  tune   : the 'val' split of splits.json + the TUNE half of the Pakistan photos (split by photo session).
  final  : evaluated ONCE after every choice is fixed: the HOLDOUT half of the Pakistan photos, the splits.json 'test'
           split (field and lab, second look) - for production, field candidate, fix A (this) and fix B (combine rule).

Fix A = production with a retrained last layer (one model, same size, app unchanged).
Fix B = rule over two models: if the field candidate gives Healthy >= t, answer Healthy; else production's answer.

Nothing in public/models is changed. data/benchmark/ is never read.
Usage: py -I scripts/train_tomato_healthy_fix.py
"""
import hashlib, importlib.util, json, os, random, re, sys
from collections import Counter, defaultdict
from datetime import datetime, timezone

import numpy as np
import onnxruntime as ort
import torch
import torch.nn.functional as F

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXP = os.path.join(REPO, 'training_artifacts', 'experiments', 'phase_d_20261203_tomato_field')
OUT = os.path.join(EXP, 'healthy_fix')
PROD = os.path.join(REPO, 'public', 'models', 'tomato_mobilenetv3_v2.onnx')
CAND = os.path.join(EXP, 'tomato_field_candidate.onnx')
PAK_ROOT = os.path.join(REPO, 'data', 'external_field', 'tomato_pakistan_v2', 'raw')
HEALTHY, SEED, VIEWS = 9, 42, 6


def load(name, rel):
    spec = importlib.util.spec_from_file_location(name, os.path.join(REPO, rel))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


tr = load('tr', 'scripts/train_tomato_field_candidate.py')
ev = load('ev', 'scripts/evaluate_models_per_class.py')
NAMES = ev.CROPS['Tomato'][2]


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for c in iter(lambda: f.read(1 << 20), b''):
            h.update(c)
    return h.hexdigest()


# ---------------- Pakistan tune / holdout split by photo session ----------------

def pakistan_split():
    photos = json.load(open(os.path.join(EXP, 'external_pakistan_results.json'), encoding='utf-8'))['items']
    def session_key(name):
        m = re.match(r'IMG_(\d{8})_(\d{2})(\d{2})(\d{2})', name)
        if m:  # camera photo: seconds since midnight
            return ('cam', m.group(1)), int(m.group(2)) * 3600 + int(m.group(3)) * 60 + int(m.group(4))
        m = re.match(r'IMG-(\d{8})-WA(\d+)', name)
        return ('wa', m.group(1)), int(m.group(2))
    by_day = defaultdict(list)
    for p in photos:
        day, t = session_key(os.path.basename(p['path']))
        by_day[day].append((t, p))
    groups = []
    for day, lst in sorted(by_day.items()):
        lst.sort(key=lambda x: x[0])
        gap = 60 if day[0] == 'cam' else 10   # 60 s between camera shots, 10 WhatsApp numbers
        cur = [lst[0][1]]
        for (t0, _), (t1, p) in zip(lst, lst[1:]):
            if t1 - t0 > gap:
                groups.append(cur)
                cur = []
            cur.append(p)
        groups.append(cur)
    rng = random.Random(SEED)
    by_class = defaultdict(list)
    for g in groups:
        by_class[Counter(p['class_index'] for p in g).most_common(1)[0][0]].append(g)
    tune, hold = [], []
    for c in sorted(by_class):
        gs = by_class[c]
        rng.shuffle(gs)
        n_total = sum(len(g) for g in gs)
        got = 0
        for g in gs:
            (tune if got < n_total / 2 else hold).extend(g)
            if got < n_total / 2:
                got += len(g)
    return tune, hold, len(groups)


# ---------------- Features ----------------

def head_input(model, x):
    """1280-d input of the final layer (frozen part of the production model)."""
    f = model.features(x)
    f = model.avgpool(f).flatten(1)
    return model.classifier[:3](f)


def app_features(model, paths):
    out = []
    with torch.no_grad():
        for s in range(0, len(paths), 32):
            x = torch.from_numpy(np.concatenate([ev.preprocess(p, True, 'crop') for p in paths[s:s + 32]]))
            out.append(head_input(model, x))
    return torch.cat(out)


def train_features(model, items, bank):
    feats, ys, doms = [], [], []
    with torch.no_grad():
        for v in range(VIEWS):
            tf = tr.TrainTransform(bank, SEED + v)
            batch = []
            for it in items:
                batch.append(tf(tr.load_rgb(os.path.join(REPO, it['path'])), it['domain']))
                if len(batch) == 48:
                    feats.append(head_input(model, torch.stack(batch)))
                    batch = []
            if batch:
                feats.append(head_input(model, torch.stack(batch)))
            ys += [it['class_index'] for it in items]
            doms += [it['domain'] for it in items]
            print(f'  augmented view {v + 1}/{VIEWS} done', flush=True)
    return torch.cat(feats), torch.tensor(ys), doms


# ---------------- Head training ----------------

def train_head(W0, b0, X, y, doms, lam, healthy_w, epochs=60):
    torch.manual_seed(SEED)
    W = W0.clone().requires_grad_(True)
    b = b0.clone().requires_grad_(True)
    # Equal weight per (domain, class); field 0.6 / lab 0.4; Healthy boosted.
    keys = list(zip(doms, y.tolist()))
    cnt = Counter(keys)
    dom_w = {'field': 0.6, 'lab': 0.4}
    n_cls = {d: len({c for dd, c in cnt if dd == d}) for d in dom_w}
    w = torch.tensor([dom_w[d] / n_cls[d] / cnt[(d, c)] * (healthy_w if c == HEALTHY else 1.0) for d, c in keys])
    w = w / w.sum()
    opt = torch.optim.Adam([W, b], lr=1e-3)
    for _ in range(epochs):
        perm = torch.randperm(len(y))
        for s in range(0, len(y), 256):
            i = perm[s:s + 256]
            loss = (F.cross_entropy(X[i] @ W.T + b, y[i], reduction='none', label_smoothing=0.1) * w[i]).sum() / w[i].sum()
            loss = loss + lam * ((W - W0) ** 2).sum()
            opt.zero_grad()
            loss.backward()
            opt.step()
    return W.detach(), b.detach()


def macro_f1_all(y, p, classes):
    f1s = []
    for c in classes:
        tp = sum(1 for a, b in zip(y, p) if a == c and b == c)
        fp = sum(1 for a, b in zip(y, p) if a != c and b == c)
        fn = sum(1 for a, b in zip(y, p) if a == c and b != c)
        f1s.append(2 * tp / (2 * tp + fp + fn) if tp else 0.0)
    return float(np.mean(f1s))


def score(y_field, p_field, y_lab, p_lab):
    """Tune score: field macro-F1 over present classes (Healthy counted even if never predicted). Lab gate: <= 2 errors."""
    lab_err = sum(1 for a, b in zip(y_lab, p_lab) if a != b)
    f1 = macro_f1_all(y_field, p_field, sorted(set(y_field)))
    return (f1 if lab_err <= 2 else -1.0), f1, lab_err


def softmax(z):
    z = z - z.max(1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(1, keepdims=True)


def onnx_probs(path, paths):
    sess = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
    inp = sess.get_inputs()[0].name
    return np.stack([ev.to_probs(sess.run(None, {inp: ev.preprocess(p, True, 'crop')})[0][0]) for p in paths])


def main():
    os.makedirs(OUT, exist_ok=True)
    prod_hash = sha256(PROD)
    items = json.load(open(os.path.join(EXP, 'splits.json'), encoding='utf-8'))['items']
    train = [it for it in items if it['split'] == 'train']
    val = [it for it in items if it['split'] == 'val']
    test = [it for it in items if it['split'] == 'test']
    pak_tune, pak_hold, n_groups = pakistan_split()
    print(f'train {len(train)} | tune: val {len(val)} + Pakistan {len(pak_tune)} | final: Pakistan {len(pak_hold)} + test {len(test)} '
          f'| Pakistan photo sessions: {n_groups}')
    print('Pakistan tune per class   ', dict(sorted(Counter(NAMES[p["class_index"]] for p in pak_tune).items())))
    print('Pakistan holdout per class', dict(sorted(Counter(NAMES[p["class_index"]] for p in pak_hold).items())))

    model = tr.build_model().eval()
    for p in model.parameters():
        p.requires_grad_(False)
    W0 = model.classifier[3].weight.detach().clone()
    b0 = model.classifier[3].bias.detach().clone()

    print('Computing augmented training features ...', flush=True)
    bank = tr.BackgroundBank([it['path'] for it in train if it['domain'] == 'field'], random.Random(1))
    Xtr, ytr, dtr = train_features(model, train, bank)

    abspath = lambda it: os.path.join(REPO, it['path'])
    pakpath = lambda p: os.path.join(PAK_ROOT, p['path'])
    tune_field = [it for it in val if it['domain'] == 'field']
    tune_lab = [it for it in val if it['domain'] == 'lab']
    X_tf = app_features(model, [abspath(it) for it in tune_field] + [pakpath(p) for p in pak_tune])
    y_tf = [it['class_index'] for it in tune_field] + [p['class_index'] for p in pak_tune]
    X_tl = app_features(model, [abspath(it) for it in tune_lab])
    y_tl = [it['class_index'] for it in tune_lab]

    # Sanity: the untouched head must reproduce production.
    p0 = (X_tf @ W0.T + b0).argmax(1).tolist()
    s0 = score(y_tf, p0, y_tl, (X_tl @ W0.T + b0).argmax(1).tolist())
    print(f'production on tune: field macro-F1 {s0[1]:.3f}, lab errors {s0[2]}')

    # ---- Fix A grid (choices made on tune only) ----
    grid = []
    for lam in (0.0, 1e-4, 1e-3, 1e-2):
        for hw in (1.0, 2.0, 4.0):
            W, b = train_head(W0, b0, Xtr, ytr, dtr, lam, hw)
            sc = score(y_tf, (X_tf @ W.T + b).argmax(1).tolist(), y_tl, (X_tl @ W.T + b).argmax(1).tolist())
            grid.append({'lambda': lam, 'healthy_weight': hw, 'score': sc[0], 'field_f1': sc[1], 'lab_errors': sc[2]})
            print(f'  fix A  lambda {lam:<7g} healthy x{hw:<4g}  tune field macro-F1 {sc[1]:.3f}  lab errors {sc[2]}', flush=True)
    best = max(grid, key=lambda g: g['score'])
    print('chosen fix A:', best)
    W, b = train_head(W0, b0, Xtr, ytr, dtr, best['lambda'], best['healthy_weight'])
    with torch.no_grad():
        model.classifier[3].weight.copy_(W)
        model.classifier[3].bias.copy_(b)
    fixA = os.path.join(OUT, 'tomato_healthy_fix_A.onnx')
    torch.onnx.export(model, torch.randn(1, 3, 224, 224), fixA, export_params=True, opset_version=17, do_constant_folding=True,
                      input_names=['input'], output_names=['output'], dynamic_axes={'input': {0: 'batch'}, 'output': {0: 'batch'}},
                      dynamo=False)
    xs = torch.from_numpy(np.concatenate([ev.preprocess(abspath(it), True, 'crop') for it in tune_field[:16]]))
    with torch.no_grad():
        parity = float(np.abs(model(xs).numpy() - ort.InferenceSession(fixA, providers=['CPUExecutionProvider']).run(None, {'input': xs.numpy()})[0]).max())
    print(f'fix A ONNX parity (max logit diff): {parity:.2e}')
    assert parity < 1e-3

    # ---- Fix B threshold (tune only) ----
    tune_paths = [abspath(it) for it in tune_field] + [pakpath(p) for p in pak_tune]
    pp_t, pc_t = onnx_probs(PROD, tune_paths), onnx_probs(CAND, tune_paths)
    pp_l, pc_l = onnx_probs(PROD, [abspath(it) for it in tune_lab]), onnx_probs(CAND, [abspath(it) for it in tune_lab])
    def rule(pp, pc, t):
        return np.where(pc[:, HEALTHY] >= t, HEALTHY, pp.argmax(1)).tolist()
    b_grid = []
    for t in np.arange(0.3, 0.96, 0.05):
        sc = score(y_tf, rule(pp_t, pc_t, t), y_tl, rule(pp_l, pc_l, t))
        b_grid.append({'threshold': round(float(t), 2), 'score': sc[0], 'field_f1': sc[1], 'lab_errors': sc[2]})
    best_b = max(b_grid, key=lambda g: g['score'])
    print('chosen fix B:', best_b)

    # ---- Final, once ----
    sets = {'pakistan_holdout': ([pakpath(p) for p in pak_hold], [p['class_index'] for p in pak_hold]),
            'plantdoc_test_field': ([abspath(it) for it in test if it['domain'] == 'field'], [it['class_index'] for it in test if it['domain'] == 'field']),
            'lab_test': ([abspath(it) for it in test if it['domain'] == 'lab'], [it['class_index'] for it in test if it['domain'] == 'lab'])}
    results = {}
    for sname, (paths, y) in sets.items():
        pp, pc, pa = onnx_probs(PROD, paths), onnx_probs(CAND, paths), onnx_probs(fixA, paths)
        pb_pred = rule(pp, pc, best_b['threshold'])
        # Fix B confidence: candidate's healthy prob when it answers Healthy, else production's probabilities.
        pb_probs = np.where((pc[:, HEALTHY] >= best_b['threshold'])[:, None], pc, pp)
        results[sname] = {}
        for mname, probs, pred in [('production', pp, pp.argmax(1).tolist()), ('field_candidate', pc, pc.argmax(1).tolist()),
                                   ('fix_A_retrained_last_layer', pa, pa.argmax(1).tolist()), ('fix_B_two_model_rule', pb_probs, pb_pred)]:
            s = np.sort(probs, 1)[:, ::-1] * 100
            unc = (s[:, 0] < 60) | (s[:, 0] - s[:, 1] < 10)
            m = ev.metrics(y, pred, (probs.max(1) * 100).tolist(), unc.tolist(), NAMES)
            m['macro_f1_all_present_true_classes'] = macro_f1_all(y, pred, sorted(set(y)))
            m['correct'] = int(sum(1 for a, b in zip(y, pred) if a == b))
            results[sname][mname] = m

    assert sha256(PROD) == prod_hash, 'production model changed!'
    out = {'created_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'production_sha256': prod_hash,
           'pakistan_tune': [p['path'] for p in pak_tune], 'pakistan_holdout': [p['path'] for p in pak_hold],
           'fix_A_grid': grid, 'fix_A_chosen': best, 'fix_A_onnx': os.path.relpath(fixA, REPO), 'fix_A_onnx_sha256': sha256(fixA),
           'fix_A_parity': parity, 'fix_B_grid': b_grid, 'fix_B_chosen': best_b, 'results': results}
    with open(os.path.join(OUT, 'healthy_fix_results.json'), 'w', encoding='utf-8') as fh:
        json.dump(out, fh, indent=1)

    for sname, res in results.items():
        n = len(sets[sname][1])
        print(f'\n===== {sname} ({n} photos) =====')
        for mname, m in res.items():
            u = m['uncertain_rule']
            print(f"{mname:28s} correct {m['correct']:3d}/{n}  macroF1(all) {100 * m['macro_f1_all_present_true_classes']:5.1f}  "
                  f"ECE {100 * m['ece']:4.1f}  wrong>90% {m['wrong_with_confidence_over_90']:2d}  uncertain caught {u['wrong_flagged']}/{u['wrong_total']}")
        print(f"{'class':24s}  n   " + '  '.join(k[:10].rjust(10) for k in res))
        for c in sorted(set(sets[sname][1])):
            row = [res[k]['per_class'][c]['correct'] for k in res]
            print(f"{NAMES[c]:24s} {res['production']['per_class'][c]['support']:3d}   " + '  '.join(f'{v:10d}' for v in row))
    print('\nSaved', os.path.relpath(os.path.join(OUT, 'healthy_fix_results.json'), REPO))


if __name__ == '__main__':
    main()

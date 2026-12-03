"""
Two-fold cross-check of "Fix B" (two-model rule: if the field candidate gives Healthy >= t, answer Healthy,
otherwise the production model's answer) on the 323 usable Pakistan phone photos.

The photos are cut into photo sessions (10-minute blocks of camera time, or blocks of 20 WhatsApp numbers per day), and
the sessions of each class are split into two folds. The threshold t is chosen on PlantDoc validation + fold A and
tested on fold B, then the other way round. So every Pakistan photo is judged with a threshold chosen without it.
Neither model was trained on any Pakistan photo. Read-only; never reads data/benchmark/.

Usage: py -I scripts/crossfit_tomato_fix_b.py
"""
import importlib.util, json, os, random, re, sys
from collections import Counter, defaultdict

import numpy as np
import onnxruntime as ort

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXP = os.path.join(REPO, 'training_artifacts', 'experiments', 'phase_d_20261203_tomato_field')
PAK = os.path.join(REPO, 'data', 'external_field', 'tomato_pakistan_v2', 'raw')
PROD = os.path.join(REPO, 'public', 'models', 'tomato_mobilenetv3_v2.onnx')
CAND = os.path.join(EXP, 'tomato_field_candidate.onnx')
HEALTHY, SEED = 9, 7

spec = importlib.util.spec_from_file_location('ev', os.path.join(REPO, 'scripts', 'evaluate_models_per_class.py'))
ev = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ev)
NAMES = ev.CROPS['Tomato'][2]


def session(name):
    m = re.match(r'IMG_(\d{8})_(\d{2})(\d{2})', name)
    if m:
        return f'cam{m.group(1)}_{(int(m.group(2)) * 60 + int(m.group(3))) // 10}'
    m = re.match(r'IMG-(\d{8})-WA(\d+)', name)
    return f'wa{m.group(1)}_{int(m.group(2)) // 20}'


def probs(path, files):
    s = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
    i = s.get_inputs()[0].name
    return np.stack([ev.to_probs(s.run(None, {i: ev.preprocess(f, True, 'crop')})[0][0]) for f in files])


def macro_f1(y, p):
    f1s = []
    for c in sorted(set(y)):
        tp = sum(1 for a, b in zip(y, p) if a == c == b)
        fp = sum(1 for a, b in zip(y, p) if a != c and b == c)
        fn = sum(1 for a, b in zip(y, p) if a == c and b != c)
        f1s.append(2 * tp / (2 * tp + fp + fn) if tp else 0.0)
    return float(np.mean(f1s))


def rule(pp, pc, t):
    return np.where(pc[:, HEALTHY] >= t, HEALTHY, pp.argmax(1))


def main():
    photos = json.load(open(os.path.join(EXP, 'external_pakistan_results.json'), encoding='utf-8'))['items']
    groups = defaultdict(list)
    for i, p in enumerate(photos):
        groups[session(os.path.basename(p['path']))].append(i)
    by_class = defaultdict(list)
    for g, idx in groups.items():
        by_class[Counter(photos[i]['class_index'] for i in idx).most_common(1)[0][0]].append(g)
    fold = np.zeros(len(photos), int)
    rng = random.Random(SEED)
    for c, gs in sorted(by_class.items()):
        gs.sort()
        rng.shuffle(gs)
        sizes = [0, 0]
        for g in sorted(gs, key=lambda g: -len(groups[g])):  # largest sessions first, fill the smaller fold
            k = 0 if sizes[0] <= sizes[1] else 1
            fold[groups[g]] = k
            sizes[k] += len(groups[g])
    y = np.array([p['class_index'] for p in photos])
    files = [os.path.join(PAK, p['path']) for p in photos]
    pp, pc = probs(PROD, files), probs(CAND, files)

    items = json.load(open(os.path.join(EXP, 'splits.json'), encoding='utf-8'))['items']
    val = [it for it in items if it['split'] == 'val']
    vf = [os.path.join(REPO, it['path']) for it in val]
    vy = np.array([it['class_index'] for it in val])
    vdom = np.array([it['domain'] for it in val])
    vpp, vpc = probs(PROD, vf), probs(CAND, vf)

    print(f'{len(groups)} photo sessions')
    for k in (0, 1):
        print(f'fold {k}:', dict(sorted(Counter(NAMES[c] for c in y[fold == k]).items())))

    pred_b = np.zeros(len(photos), int)
    chosen = {}
    for test_k in (0, 1):
        tune = fold != test_k
        best = None
        for t in np.round(np.arange(0.3, 0.96, 0.05), 2):
            yf = np.concatenate([vy[vdom == 'field'], y[tune]])
            pf = np.concatenate([rule(vpp, vpc, t)[vdom == 'field'], rule(pp[tune], pc[tune], t)])
            lab_err = int((rule(vpp, vpc, t)[vdom == 'lab'] != vy[vdom == 'lab']).sum())
            s = macro_f1(yf.tolist(), pf.tolist()) if lab_err <= 2 else -1
            if best is None or s > best[0]:
                best = (s, float(t))
        chosen[test_k] = best[1]
        pred_b[fold == test_k] = rule(pp[fold == test_k], pc[fold == test_k], best[1])
        print(f'threshold chosen without fold {test_k}: {best[1]}')

    preds = {'production': pp.argmax(1), 'field_candidate': pc.argmax(1), 'fix_B (cross-checked)': pred_b}
    print(f'\nAll 323 Pakistan photos, each judged with a threshold chosen without it')
    for name, p in preds.items():
        print(f'{name:24s} correct {int((p == y).sum()):3d}/323  macro-F1 {100 * macro_f1(y.tolist(), p.tolist()):5.1f}')
    print(f"{'class':24s}   n  " + '  '.join(n[:12].rjust(12) for n in preds))
    for c in sorted(set(y.tolist())):
        m = y == c
        print(f'{NAMES[c]:24s} {int(m.sum()):3d}  ' + '  '.join(f'{int((p[m] == c).sum()):12d}' for p in preds.values()))
    # Healthy precision: how often a "Healthy" answer is right.
    for name, p in preds.items():
        said = p == HEALTHY
        print(f'{name:24s} said Healthy {int(said.sum())} times, right {int((said & (y == HEALTHY)).sum())}')

    out = {'thresholds': chosen, 'fold_of_photo': {photos[i]['path']: int(fold[i]) for i in range(len(photos))},
           'results': {n: {'correct': int((p == y).sum()), 'macro_f1': macro_f1(y.tolist(), p.tolist()),
                           'per_class_correct': {NAMES[c]: int(((p == c) & (y == c)).sum()) for c in sorted(set(y.tolist()))}}
                       for n, p in preds.items()}}
    with open(os.path.join(EXP, 'healthy_fix', 'fix_b_crossfit.json'), 'w', encoding='utf-8') as fh:
        json.dump(out, fh, indent=1)


if __name__ == '__main__':
    main()

"""
Evaluate the production tomato model and the field candidate on the usable part of the Pakistan tomato dataset
(Mendeley 3mbnb82mxd v2): the authors' own phone photos, with every exact / near copy of a photo we already used removed
and near-duplicates collapsed. Nothing here is used for training. Read-only; never reads data/benchmark/.

Labels come from the dataset authors and have NOT been checked by an expert.
Usage: py -I scripts/evaluate_tomato_external_field.py
"""
import importlib.util, json, os, re, sys
from collections import Counter
from datetime import datetime, timezone

import numpy as np
import onnxruntime as ort

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.join(REPO, 'data', 'external_field', 'tomato_pakistan_v2')
EXP = os.path.join(REPO, 'training_artifacts', 'experiments', 'phase_d_20261203_tomato_field')
MODELS = {'production': os.path.join(REPO, 'public', 'models', 'tomato_mobilenetv3_v2.onnx'),
          'candidate': os.path.join(EXP, 'tomato_field_candidate.onnx')}
# Dataset folder -> index in the app's tomato classes.
FOLDER_TO_CLASS = {'Tomato_Early_blight_leaf': 1, 'Tomato_leaf_late_blight': 2, 'Tomato_mold_leaf': 3,
                   'Tomato_Septoria_leaf_spot': 4, 'Tomato_leaf_yellow_curl_virus': 7, 'Tomato_Healthy_leaf': 9}
PHONE_NAME = re.compile(r'IMG[-_]\d+[-_](WA)?\d+\.jpg$')
NEAR = 5

spec = importlib.util.spec_from_file_location('ev', os.path.join(REPO, 'scripts', 'evaluate_models_per_class.py'))
ev = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ev)
NAMES = ev.CROPS['Tomato'][2]


def popcount(a):
    return np.unpackbits(a.view(np.uint8).reshape(*a.shape, 8), axis=-1).sum(-1)


def select_photos():
    inv = json.load(open(os.path.join(ROOT, 'inventory.json'), encoding='utf-8'))['items']
    prev = json.load(open(os.path.join(EXP, 'splits.json'), encoding='utf-8'))['items']
    prev_sha = {p['sha256'] for p in prev}
    P = np.array([int(p['dhash'], 16) for p in prev], np.uint64)
    keep, seen = [], []
    for it in inv:
        if 'Dataset (raw)' not in it['path'] or not PHONE_NAME.match(os.path.basename(it['path'])):
            continue
        if it['sha256'] in prev_sha:
            continue
        h = int(it['dhash'], 16)
        if popcount(P ^ np.uint64(h)).min() <= NEAR:
            continue
        if any(bin(h ^ s).count('1') <= NEAR for s in seen):
            continue
        seen.append(h)
        keep.append({'path': it['path'], 'class_index': FOLDER_TO_CLASS[it['class_folder'].split('/')[-1]], 'sha256': it['sha256']})
    return keep


def main():
    photos = select_photos()
    y = [p['class_index'] for p in photos]
    xs = [ev.preprocess(os.path.join(ROOT, 'raw', p['path']), True, 'crop') for p in photos]
    out = {'created_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'),
           'dataset': 'Mendeley 3mbnb82mxd v2 (CC BY 4.0), authors own phone photos only, overlaps with used photos removed',
           'labels_expert_checked': False, 'photos': len(photos),
           'per_class': {NAMES[c]: n for c, n in sorted(Counter(y).items())}, 'results': {}, 'items': photos}
    for name, path in MODELS.items():
        sess = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
        inp = sess.get_inputs()[0].name
        probs = np.stack([ev.to_probs(sess.run(None, {inp: x})[0][0]) for x in xs])
        p = probs.argmax(1)
        s = np.sort(probs, 1)[:, ::-1] * 100
        unc = (s[:, 0] < 60) | (s[:, 0] - s[:, 1] < 10)
        m = ev.metrics(y, p.tolist(), (probs.max(1) * 100).tolist(), unc.tolist(), NAMES)
        m['predictions'] = p.tolist()
        out['results'][name] = m
    with open(os.path.join(EXP, 'external_pakistan_results.json'), 'w', encoding='utf-8') as fh:
        json.dump(out, fh, indent=1)

    pct = lambda v: '  -  ' if v is None else f'{100 * v:5.1f}'
    print(f'Photos: {len(photos)}  {out["per_class"]}')
    for name in MODELS:
        m = out['results'][name]
        u = m['uncertain_rule']
        print(f"{name:10s} correct {sum(1 for a, b in zip(y, m['predictions']) if a == b)}/{len(y)} ({pct(m['accuracy'])})  "
              f"macroF1 {pct(m['macro_f1_present_classes'])}  ECE {100 * m['ece']:.1f}  wrong>90% {m['wrong_with_confidence_over_90']}  "
              f"uncertain caught {u['wrong_flagged']}/{u['wrong_total']} (correct flagged {u['correct_flagged']}/{u['correct_total']})")
    print(f"{'class':24s}   n  prod   cand    (recall)   prod-F1 cand-F1")
    for c in sorted(set(y)):
        a, b = out['results']['production']['per_class'][c], out['results']['candidate']['per_class'][c]
        print(f"{NAMES[c]:24s} {a['support']:3d} {a['correct']:4d} {b['correct']:6d}   {pct(a['recall'])} {pct(b['recall'])}   {pct(a['f1'])} {pct(b['f1'])}")
    for name in MODELS:
        cm = out['results'][name]['confusion_matrix']
        print(f'\n{name}: what each true class was called (only non-zero)')
        for c in sorted(set(y)):
            calls = {NAMES[j]: v for j, v in enumerate(cm[c]) if v}
            print(f'  {NAMES[c]:24s} {calls}')
    print('\nSaved', os.path.relpath(os.path.join(EXP, 'external_pakistan_results.json'), REPO))


if __name__ == '__main__':
    main()

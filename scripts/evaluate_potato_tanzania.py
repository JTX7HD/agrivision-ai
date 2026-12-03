"""
Test the website's potato model (public/models/potato_disease.onnx) on the sampled Tanzania field photos
(Zenodo record 8286529, CC BY 4.0, labels checked by plant pathologists). Same preprocessing as the website:
centre square crop, resize to 224, pixels scaled to 0-1, model outputs probabilities.
Read-only; never reads data/benchmark/.

Usage: py -I scripts/evaluate_potato_tanzania.py
"""
import hashlib, importlib.util, json, os, sys
from collections import Counter

import numpy as np
import onnxruntime as ort

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.join(REPO, 'data', 'external_field', 'potato_tanzania_zenodo8286529', 'raw')
MODEL = os.path.join(REPO, 'public', 'models', 'potato_disease.onnx')
FOLDER_TO_CLASS = {'earlyblt': 0, 'healthy': 1, 'lateblt': 2}

spec = importlib.util.spec_from_file_location('ev', os.path.join(REPO, 'scripts', 'evaluate_models_per_class.py'))
ev = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ev)
NAMES = ev.CROPS['Potato'][2]


def main():
    files, y, seen, dup = [], [], set(), 0
    for folder, c in FOLDER_TO_CLASS.items():
        d = os.path.join(ROOT, folder)
        for f in sorted(os.listdir(d)):
            if f.lower().endswith(('.jpg', '.jpeg', '.png')):
                with open(os.path.join(d, f), 'rb') as fh:
                    h = hashlib.sha256(fh.read()).hexdigest()
                if h in seen:  # byte-identical copy: count once
                    dup += 1
                    continue
                seen.add(h)
                files.append(os.path.join(d, f))
                y.append(c)
    print(f'skipped {dup} byte-identical copies')
    sess = ort.InferenceSession(MODEL, providers=['CPUExecutionProvider'])
    inp = sess.get_inputs()[0].name
    probs = np.stack([ev.to_probs(sess.run(None, {inp: ev.preprocess(f, False, 'crop')})[0][0]) for f in files])
    p = probs.argmax(1)
    s = np.sort(probs, 1)[:, ::-1] * 100
    unc = (s[:, 0] < 60) | (s[:, 0] - s[:, 1] < 10)
    m = ev.metrics(y, p.tolist(), (probs.max(1) * 100).tolist(), unc.tolist(), NAMES)
    u = m['uncertain_rule']
    print(f'Photos: {len(y)}  ' + str({NAMES[c]: n for c, n in sorted(Counter(y).items())}))
    print(f"correct {int((p == np.array(y)).sum())}/{len(y)} ({100 * m['accuracy']:.1f}%)  average F1 {100 * m['macro_f1_present_classes']:.1f}%  "
          f"wrong with >90% confidence {m['wrong_with_confidence_over_90']}  uncertain rule caught {u['wrong_flagged']}/{u['wrong_total']}")
    for c, name in enumerate(NAMES):
        row = m['confusion_matrix'][c]
        print(f'  true {name:14s} -> ' + ', '.join(f'{NAMES[j]} {v}' for j, v in enumerate(row) if v))
    out = os.path.join(os.path.dirname(ROOT), 'potato_model_results.json')
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump({'model': os.path.relpath(MODEL, REPO), 'photos': len(y), 'metrics': m}, fh, indent=1)
    print('Saved', os.path.relpath(out, REPO))


if __name__ == '__main__':
    main()

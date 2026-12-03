"""
Test the website's potato model and the new Tanzania-trained potato model on PlantDoc potato TRAIN-split photos
(early and late blight only; PlantDoc has no healthy potato class). These photos come from many different sources,
so they check whether the new model works outside Tanzania. Byte-identical copies are counted once.
Read-only; never reads data/benchmark/.
Usage: py -I scripts/evaluate_potato_plantdoc.py
"""
import hashlib, importlib.util, json, os, sys
import numpy as np, onnxruntime as ort
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.join(REPO, 'data', 'external_field', 'plantdoc_potato_train')
EXP = os.path.join(REPO, 'training_artifacts', 'experiments', 'phase_e_20261203_potato_field')
MODELS = [('website_potato_model', os.path.join(REPO, 'public', 'models', 'potato_disease.onnx'), False),
          ('new_potato_field_model', os.path.join(EXP, 'potato_field_model.onnx'), True)]
FOLDERS = {'Potato leaf early blight': 0, 'Potato leaf late blight': 2}
NAMES = ['Early Blight', 'Healthy', 'Late Blight']
spec = importlib.util.spec_from_file_location('ev', os.path.join(REPO, 'scripts', 'evaluate_models_per_class.py'))
ev = importlib.util.module_from_spec(spec); spec.loader.exec_module(ev)

files, y, seen, bad = [], [], set(), []
for folder, c in FOLDERS.items():
    for f in sorted(os.listdir(os.path.join(ROOT, folder))):
        p = os.path.join(ROOT, folder, f)
        h = hashlib.sha256(open(p, 'rb').read()).hexdigest()
        if h in seen:
            continue
        seen.add(h)
        try:
            ev.preprocess(p, True, 'crop')
        except Exception as e:
            bad.append(f); continue
        files.append(p); y.append(c)
print(f'photos {len(files)} (Early Blight {y.count(0)}, Late Blight {y.count(2)}) | unreadable {len(bad)}')
out = {}
for name, path, imagenet in MODELS:
    sess = ort.InferenceSession(path, providers=['CPUExecutionProvider'])
    inp = sess.get_inputs()[0].name
    probs = np.stack([ev.to_probs(sess.run(None, {inp: ev.preprocess(f, imagenet, 'crop')})[0][0]) for f in files])
    p = probs.argmax(1)
    s = np.sort(probs, 1)[:, ::-1] * 100
    unc = (s[:, 0] < 60) | (s[:, 0] - s[:, 1] < 10)
    m = ev.metrics(y, p.tolist(), (probs.max(1) * 100).tolist(), unc.tolist(), NAMES)
    m['correct'] = int((p == np.array(y)).sum())
    out[name] = m
    u = m['uncertain_rule']
    print(f"{name:24s} correct {m['correct']}/{len(y)} ({100 * m['accuracy']:.1f}%)  wrong>90% {m['wrong_with_confidence_over_90']}  "
          f"uncertain caught {u['wrong_flagged']}/{u['wrong_total']}")
    for c in (0, 2):
        print(f"    true {NAMES[c]:13s} -> " + ', '.join(f'{NAMES[j]} {v}' for j, v in enumerate(m['confusion_matrix'][c]) if v))
json.dump({'photos': len(files), 'unreadable': bad, 'results': out}, open(os.path.join(EXP, 'plantdoc_potato_results.json'), 'w', encoding='utf-8'), indent=1)

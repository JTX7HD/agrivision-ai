"""Multi-view check ("steadier answers"): does averaging a few flipped copies of a photo help the live models?

RULE (written 2026-12-21, before any test photo was scored; not changed afterwards):
  Views are exact tensor operations on the 224x224 input, so the browser does exactly the same:
    V2 = original + left-right flip;  V4 = original + left-right + up-down + both flips.
  The app's answer is the class with the highest AVERAGE probability over the views.
  1. Choose on VALIDATION photos only, per crop: V2 or V4, whichever gets more right
     (tie: fewer wrong answers above 90% confidence, then fewer views).
     Also on validation: a "views disagree -> not sure" rule is kept only if it flags more wrong answers than right ones.
  2. Then score the TEST photos once, single view vs the chosen setting.
     Multi-view is switched on for a crop only if, on test:
       a. right answers are not lower than single view by more than max(1, 0.5% of photos), and
       b. wrong answers above 90% confidence are not more than single view.
     The cost is reported: how many right answers become "not sure", and how many wrong answers get flagged.
  Uncertain ("not sure") uses the app rule: top below 60% or margin below 10 points (plus the disagree rule if kept).
  Chilli has no fair held-out photos here, so it stays single view (not measured).
  Never uses data/benchmark/. Tomato test photos, potato, banana and maize test photos were already scored once
  for their own models; this is a second look and is reported as such.

Usage: py -I scripts/evaluate_multiview.py val|test
"""
import json, os, sys, collections
import numpy as np
import onnxruntime as ort
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
WT = os.path.abspath(os.path.join(HERE, '..'))
REPO = os.environ.get('AGRI_REPO', r'C:/Users/joel tom/.gemini/antigravity-ide/scratch/agrivision-ai')
OUT = os.path.join(REPO, 'training_artifacts', 'experiments', 'phase_o_20261221_multiview')
MODELS = os.path.join(WT, 'public', 'models')
MEAN = np.array([0.485, 0.456, 0.406], np.float32)
STD = np.array([0.229, 0.224, 0.225], np.float32)
VIEWS = {'V2': ['id', 'h'], 'V4': ['id', 'h', 'v', 'hv']}


def load(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    s = min(w, h)
    l, t = (w - s) // 2, (h - s) // 2
    im = im.crop((l, t, l + s, t + s)).resize((224, 224), Image.BILINEAR)
    x = (np.asarray(im, np.float32) / 255.0 - MEAN) / STD
    return x.transpose(2, 0, 1)  # CHW


def view(x, v):
    if v == 'h': return x[:, :, ::-1]
    if v == 'v': return x[:, ::-1, :]
    if v == 'hv': return x[:, ::-1, ::-1]
    return x


def probs(sess, x):
    name = sess.get_inputs()[0].name
    outs = [o.name for o in sess.get_outputs() if o.name != 'gradcam']
    z = np.asarray(sess.run(outs[:1], {name: np.ascontiguousarray(x[None])})[0], np.float64).ravel()
    if z.min() >= 0 and abs(z.sum() - 1) < 1e-3: return z
    e = np.exp(z - z.max()); return e / e.sum()


def items(crop, split):
    ta = os.path.join(REPO, 'training_artifacts')
    if crop == 'tomato':
        d = json.load(open(os.path.join(ta, 'experiments/phase_d_20261203_tomato_field/splits.json'), encoding='utf-8'))
        return [(os.path.join(REPO, i['path']), i['class_index'], i['domain']) for i in d['items'] if i['split'] == split]
    if crop == 'potato':
        a = json.load(open(os.path.join(ta, 'experiments/phase_e_20261203_potato_field/potato_splits.json'), encoding='utf-8'))['items']
        b = json.load(open(os.path.join(ta, 'experiments/phase_e_20261203_potato_field/potato_plantdoc_splits.json'), encoding='utf-8'))['items']
        return [(os.path.join(REPO, i['path']), i['class_index'], 'tanzania') for i in a if i['split'] == split] + \
               [(os.path.join(REPO, i['path']), i['class_index'], 'plantdoc') for i in b if i['split'] == split]
    if crop == 'banana':
        d = json.load(open(os.path.join(ta, 'experiments/phase_j_20261218_banana/banana_splits.json'), encoding='utf-8'))
        return [(os.path.join(REPO, i['path']), i['class_index'], 'tanzania') for i in d['items'] if i['split'] == split]
    if crop == 'maize':
        if split == 'val':
            d = json.load(open(os.path.join(ta, 'newcrops/train_maize/maize_splits.json'), encoding='utf-8'))
            return [(os.path.join(ta, 'newcrops', i['path']), i['class_index'], i['source']) for i in d['items'] if i['split'] == 'val']
        root = os.path.join(ta, 'newcrops/testsets/Project-AgML__corn_leaf_disease_classification/images')
        known = {'Common_Rust': 0, 'Northern-Leaf-Blight': 4}
        out = []
        for folder in sorted(os.listdir(root)):
            for f in sorted(os.listdir(os.path.join(root, folder))):
                out.append((os.path.join(root, folder, f), known.get(folder, -1), 'china'))
        return out
    raise ValueError(crop)


def sessions(crop):
    o = ort.SessionOptions(); o.log_severity_level = 3
    S = lambda f: ort.InferenceSession(os.path.join(MODELS, f), o, providers=['CPUExecutionProvider'])
    if crop == 'tomato': return {'main': S('tomato_mobilenetv3_v2_gradcam.onnx'), 'check': S('tomato_field_healthy_check_gradcam.onnx')}
    return {'main': S({'potato': 'potato_field_mixed_gradcam.onnx', 'banana': 'banana_field_gradcam.onnx',
                       'maize': 'maize_field_gradcam.onnx'}[crop])}


def answer(crop, S, x, views):
    """Mirrors the app: average each model's probabilities over the views; tomato then applies its healthy check (Fix B)."""
    def avg(sess):
        ps = [probs(sess, view(x, v)) for v in views]
        return np.mean(ps, 0), [int(np.argmax(p)) for p in ps]
    if crop == 'tomato':
        p, tops = avg(S['check'])
        if int(np.argmax(p)) == 9 and p[9] * 100 >= 60:
            return p, tops
    return avg(S['main'])


def score(rows):
    n = len(rows)
    known = [r for r in rows if r['y'] >= 0]
    right = sum(r['pred'] == r['y'] for r in known)
    wrong_hi = sum(r['pred'] != r['y'] and r['conf'] > 90 for r in known)
    unc = lambda r, dis: r['conf'] < 60 or r['margin'] < 10 or (dis and r['disagree'])
    res = {'photos': n, 'known': len(known), 'right': right, 'wrong_above_90': wrong_hi}
    for dis in (False, True):
        k = 'with_disagree' if dis else 'app_rule'
        res[k] = {'right_marked_unsure': sum(r['pred'] == r['y'] and unc(r, dis) for r in known),
                  'wrong_flagged_unsure': sum(r['pred'] != r['y'] and unc(r, dis) for r in known),
                  'unknown_disease_above_90': sum(r['y'] < 0 and r['conf'] > 90 for r in rows),
                  'unknown_disease_flagged': sum(r['y'] < 0 and unc(r, dis) for r in rows)}
    return res


def run(crop, split, settings):
    S = sessions(crop)
    rows = {k: [] for k in settings}
    its = items(crop, split)
    for i, (path, y, dom) in enumerate(its):
        x = load(path)
        for k in settings:
            p, tops = answer(crop, S, x, ['id'] if k == 'single' else VIEWS[k])
            o = np.sort(p)[::-1]
            rows[k].append({'y': y, 'pred': int(np.argmax(p)), 'conf': float(o[0] * 100), 'margin': float((o[0] - o[1]) * 100),
                            'disagree': len(set(tops)) > 1, 'domain': dom})
        if i % 200 == 0: print(f'  {crop} {split} {i}/{len(its)}', flush=True)
    return {k: score(v) | {'by_domain': {d: score([r for r in v if r['domain'] == d]) for d in sorted({r['domain'] for r in v})}}
            for k, v in rows.items()}


def main():
    phase = sys.argv[1]
    os.makedirs(OUT, exist_ok=True)
    crops = ['tomato', 'potato', 'banana', 'maize']
    if phase == 'val':
        res, choice = {}, {}
        for c in crops:
            r = run(c, 'val', ['single', 'V2', 'V4'])
            res[c] = r
            best = sorted(['V2', 'V4'], key=lambda k: (-r[k]['right'], r[k]['wrong_above_90'], len(VIEWS[k])))[0]
            w = r[best]['with_disagree']; a = r[best]['app_rule']
            extra_wrong = w['wrong_flagged_unsure'] - a['wrong_flagged_unsure']
            extra_right = w['right_marked_unsure'] - a['right_marked_unsure']
            choice[c] = {'views': best, 'disagree_rule': extra_wrong > extra_right,
                         'disagree_extra_wrong_flagged': extra_wrong, 'disagree_extra_right_unsure': extra_right}
            print(c, json.dumps(choice[c]), flush=True)
        json.dump({'results': res, 'choice': choice}, open(os.path.join(OUT, 'val.json'), 'w'), indent=1)
    elif phase == 'test':
        if os.path.exists(os.path.join(OUT, 'test.json')):
            sys.exit('Test already scored once; not running again.')
        choice = json.load(open(os.path.join(OUT, 'val.json')))['choice']
        res, decision = {}, {}
        for c in crops:
            k = choice[c]['views']
            r = run(c, 'test', ['single', k])
            res[c] = r
            s, m = r['single'], r[k]
            ok_a = m['right'] >= s['right'] - max(1, int(0.005 * s['known']))
            ok_b = m['wrong_above_90'] <= s['wrong_above_90']
            decision[c] = {'views': k, 'disagree_rule': choice[c]['disagree_rule'], 'rule_a_right': ok_a, 'rule_b_wrong90': ok_b, 'switch_on': ok_a and ok_b}
            print(c, json.dumps(decision[c]), flush=True)
        json.dump({'results': res, 'decision': decision}, open(os.path.join(OUT, 'test.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()

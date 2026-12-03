"""
AgriVision AI - per-class evaluation of the PRODUCTION models on any folder of labelled photos.

Read-only: it never changes models or images, and it checks the model files' SHA-256 before and after.
It refuses to read data/benchmark/ (protected).

Folder layout (same as Leaves/ and Images/):
    <root>/<Crop>/<ClassFolder>/<photo>.jpg      Crop = Tomato | Potato | Chilli

Preprocessing copies the app (src/services/onnx/imagePreprocessor.ts): aspect-preserving centre crop,
resize to 224x224, RGB, 0-1 scaling; tomato additionally uses ImageNet mean/std.
"Uncertain" copies src/services/onnx/resultFormatter.ts: top confidence < 60% OR top-two margin < 10 points.

Usage:
    py -I scripts/evaluate_models_per_class.py --root Leaves --label "Leaves library (sanity, NOT independent)"
    py -I scripts/evaluate_models_per_class.py --root data/honest_test --label "Honest field test v1" --out docs/eval
Options:
    --variant crop|stretch|centre60    preprocessing probe (default crop = what the app does)
    --manifest path.csv                optional CSV with relative_path + source_dataset for per-source results
"""
import argparse, csv, hashlib, json, os, re, sys
from datetime import datetime, timezone
import numpy as np
import onnxruntime as ort
from PIL import Image

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(REPO, 'public', 'models')
PROTECTED = os.path.normcase(os.path.join(REPO, 'data', 'benchmark'))
CONF_T, MARGIN_T = 60.0, 10.0
IMG_EXT = ('.jpg', '.jpeg', '.png', '.webp', '.bmp')

# Class order = model output order (tomato from src/models/cropAdapters, potato/chilli from model metadata).
CROPS = {
    'Tomato': ('tomato_mobilenetv3_v2.onnx', True, ['Bacterial Spot', 'Early Blight', 'Late Blight', 'Leaf Mold',
               'Septoria Leaf Spot', 'Spider Mites', 'Target Spot', 'Yellow Leaf Curl Virus', 'Mosaic Virus', 'Healthy']),
    'Potato': ('potato_disease.onnx', False, ['Early Blight', 'Healthy', 'Late Blight']),
    'Chilli': ('chilli_disease.onnx', False, ['Bacterial Spot', 'Cercospora Leaf Spot', 'Curl Virus', 'Healthy',
               'Nutrition Deficiency', 'Others', 'Powdery Mildew', 'White Spot']),
}
ALIASES = {'leafcurlvirus': 'curlvirus', 'yellowleafcurl': 'yellowleafcurlvirus', 'tomatoyellowleafcurlvirus': 'yellowleafcurlvirus',
           'tomatomosaicvirus': 'mosaicvirus', 'spidermitestwospottedspidermite': 'spidermites', 'healthyleaf': 'healthy',
           'nutrientdeficiency': 'nutritiondeficiency', 'septorialeafspot': 'septorialeafspot', 'leafmold': 'leafmold'}
MEAN = np.array([0.485, 0.456, 0.406], np.float32)
STD = np.array([0.229, 0.224, 0.225], np.float32)


def norm_key(s):
    k = re.sub(r'[^a-z0-9]', '', s.lower())
    k = re.sub(r'^(tomato|potato|chilli|chili|pepper)+', '', k)
    return ALIASES.get(k, k)


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def preprocess(path, imagenet, variant):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    if variant in ('crop', 'centre60'):
        s = min(w, h)
        if variant == 'centre60':
            s = int(s * 0.6)
        l, t = (w - s) // 2, (h - s) // 2
        im = im.crop((l, t, l + s, t + s))
    im = im.resize((224, 224), Image.BILINEAR)
    x = np.asarray(im, np.float32) / 255.0
    if imagenet:
        x = (x - MEAN) / STD
    return x.transpose(2, 0, 1)[None].astype(np.float32)


def to_probs(z):
    z = np.asarray(z, np.float64).ravel()
    if z.min() >= 0 and abs(z.sum() - 1) < 1e-3:
        return z
    z = z - z.max()
    e = np.exp(z)
    return e / e.sum()


def metrics(y, p, conf, unc, names):
    n = len(names)
    cm = np.zeros((n, n), int)
    for a, b in zip(y, p):
        cm[a, b] += 1
    per = []
    for i, name in enumerate(names):
        tp, fn, fp = cm[i, i], cm[i].sum() - cm[i, i], cm[:, i].sum() - cm[i, i]
        prec = tp / (tp + fp) if tp + fp else None
        rec = tp / (tp + fn) if tp + fn else None
        f1 = 2 * prec * rec / (prec + rec) if prec and rec else (0.0 if (prec is not None and rec is not None) else None)
        per.append({'class': name, 'support': int(cm[i].sum()), 'correct': int(tp), 'precision': prec, 'recall': rec, 'f1': f1})
    y, p, conf, unc = map(np.asarray, (y, p, conf, unc))
    correct = y == p
    wrong = ~correct
    # Expected calibration error over 10 confidence bins.
    ece = 0.0
    for lo in range(0, 100, 10):
        m = (conf >= lo) & (conf < lo + 10 if lo < 90 else conf <= 100)
        if m.any():
            ece += m.mean() * abs(correct[m].mean() - conf[m].mean() / 100)
    f1s = [c['f1'] for c in per if c['support'] > 0 and c['f1'] is not None]
    return {
        'n': int(len(y)), 'correct': int(correct.sum()), 'accuracy': float(correct.mean()) if len(y) else None,
        'macro_f1_present_classes': float(np.mean(f1s)) if f1s else None,
        'ece': float(ece),
        'wrong_with_confidence_over_90': int((wrong & (conf > 90)).sum()),
        'uncertain_rule': {
            'wrong_total': int(wrong.sum()), 'wrong_flagged': int((wrong & unc).sum()),
            'correct_total': int(correct.sum()), 'correct_flagged': int((correct & unc).sum()),
        },
        'per_class': per, 'confusion_matrix': cm.tolist(), 'labels': names,
    }


def pct(v):
    return '-' if v is None else f'{100 * v:.1f}%'


def to_markdown(rep):
    out = [f"# Per-class evaluation: {rep['label']}", '',
           f"- Run: {rep['run_at']}  |  folder: `{rep['root']}`  |  preprocessing: `{rep['variant']}`",
           f"- Uncertain rule: confidence < {CONF_T:.0f}% or top-two margin < {MARGIN_T:.0f} points (same as the app)",
           '- Small classes (< 30 photos) give unreliable percentages: one photo can move a class by 10 points or more.', '']
    for crop, r in rep['crops'].items():
        m = r['metrics']
        u = m['uncertain_rule']
        out += [f"## {crop}: {m['correct']} / {m['n']} correct ({pct(m['accuracy'])})", '',
                f"- Macro F1 (classes with photos): {pct(m['macro_f1_present_classes'])}  |  calibration error (ECE): {100 * m['ece']:.1f} points",
                f"- Wrong answers given with > 90% confidence: {m['wrong_with_confidence_over_90']} of {u['wrong_total']}",
                f"- Uncertain rule caught {u['wrong_flagged']} of {u['wrong_total']} wrong answers, and also flagged {u['correct_flagged']} of {u['correct_total']} correct ones", '',
                '| Class | Photos | Correct | Recall | Precision | F1 |', '|---|---:|---:|---:|---:|---:|']
        for c in m['per_class']:
            out.append(f"| {c['class']} | {c['support']} | {c['correct']} | {pct(c['recall'])} | {pct(c['precision'])} | {pct(c['f1'])} |")
        out += ['', '<details><summary>Confusion table (rows = true class, columns = AI answer)</summary>', '',
                '| true \\ AI | ' + ' | '.join(m['labels']) + ' |', '|---|' + '---:|' * len(m['labels'])]
        for name, row in zip(m['labels'], m['confusion_matrix']):
            out.append(f'| {name} | ' + ' | '.join(str(v) for v in row) + ' |')
        out += ['', '</details>', '']
        if r.get('by_source'):
            out += ['| Source | Photos | Correct |', '|---|---:|---:|']
            for src, (n, k) in sorted(r['by_source'].items(), key=lambda kv: -kv[1][0]):
                out.append(f'| {src} | {n} | {k} ({100 * k / n:.0f}%) |')
            out.append('')
        if r['unmapped_folders']:
            out += [f"Skipped folders (no matching class): {', '.join(r['unmapped_folders'])}", '']
    return '\n'.join(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--root', required=True)
    ap.add_argument('--label', required=True)
    ap.add_argument('--variant', default='crop', choices=['crop', 'stretch', 'centre60'])
    ap.add_argument('--manifest')
    ap.add_argument('--out', help='folder for <name>.json and <name>.md (default: print only)')
    args = ap.parse_args()

    root = os.path.abspath(args.root)
    if os.path.normcase(root).startswith(PROTECTED) or PROTECTED.startswith(os.path.normcase(root) + os.sep):
        sys.exit('Refusing: data/benchmark/ is protected and must not be read by this script.')

    sources = {}
    if args.manifest:
        for row in csv.DictReader(open(args.manifest, encoding='utf-8')):
            sources[os.path.basename(row.get('relative_path') or row.get('filename', ''))] = (row.get('source_dataset') or 'unknown').split(' (')[0]

    model_hash_before = {c: sha256(os.path.join(MODELS, f)) for c, (f, _, _) in CROPS.items()}
    rep = {'label': args.label, 'root': os.path.relpath(root, REPO), 'variant': args.variant,
           'run_at': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'crops': {}}

    for crop, (fname, imagenet, names) in CROPS.items():
        crop_dir = next((os.path.join(root, d) for d in os.listdir(root)
                         if os.path.isdir(os.path.join(root, d)) and norm_key(d) in ('', crop.lower()) and d.lower().startswith(crop.lower()[:4])), None)
        if not crop_dir:
            continue
        sess = ort.InferenceSession(os.path.join(MODELS, fname), providers=['CPUExecutionProvider'])
        inp = sess.get_inputs()[0].name
        keys = [norm_key(n) for n in names]
        y, p, conf, unc, rows, unmapped, by_source = [], [], [], [], [], [], {}
        for folder in sorted(os.listdir(crop_dir)):
            fdir = os.path.join(crop_dir, folder)
            if not os.path.isdir(fdir):
                continue
            k = norm_key(folder)
            if k not in keys:
                unmapped.append(folder)
                continue
            t = keys.index(k)
            for f in sorted(os.listdir(fdir)):
                if not f.lower().endswith(IMG_EXT):
                    continue
                pr = to_probs(sess.run(None, {inp: preprocess(os.path.join(fdir, f), imagenet, args.variant)})[0])
                order = np.argsort(pr)[::-1]
                top, margin = 100 * pr[order[0]], 100 * (pr[order[0]] - pr[order[1]])
                y.append(t); p.append(int(order[0])); conf.append(top); unc.append(top < CONF_T or margin < MARGIN_T)
                rows.append({'file': os.path.relpath(os.path.join(fdir, f), REPO), 'true': names[t], 'pred': names[order[0]],
                             'confidence': round(top, 2), 'margin': round(margin, 2), 'uncertain': bool(unc[-1])})
                src = sources.get(f)
                if src:
                    n, kk = by_source.get(src, (0, 0))
                    by_source[src] = (n + 1, kk + int(order[0] == t))
        if y:
            rep['crops'][crop] = {'metrics': metrics(y, p, conf, unc, names), 'unmapped_folders': unmapped,
                                  'by_source': by_source, 'predictions': rows}

    model_hash_after = {c: sha256(os.path.join(MODELS, f)) for c, (f, _, _) in CROPS.items()}
    rep['models_unchanged'] = model_hash_before == model_hash_after
    rep['model_sha256'] = model_hash_after
    md = to_markdown(rep)
    print(md)
    print(f"\nModels unchanged: {rep['models_unchanged']}")
    if args.out:
        os.makedirs(args.out, exist_ok=True)
        base = re.sub(r'[^a-z0-9]+', '_', args.label.lower()).strip('_')[:60] + f'_{args.variant}'
        with open(os.path.join(args.out, base + '.json'), 'w', encoding='utf-8') as fh:
            json.dump(rep, fh, indent=2)
        with open(os.path.join(args.out, base + '.md'), 'w', encoding='utf-8') as fh:
            fh.write(md + '\n')
        print('Saved', os.path.join(args.out, base + '.md'))


if __name__ == '__main__':
    main()

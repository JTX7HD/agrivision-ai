"""
Steps 3-5 of the tomato domain-shift plan, run ONCE after training:

  A. Confidence calibration (temperature scaling) fitted on VALIDATION photos only.
  B. "Uncertain" rule thresholds tuned on VALIDATION photos only (reported; the app is not changed).
  C. Export the calibrated candidate to ONNX inside the experiment folder; check PyTorch-vs-ONNX parity.
  D. Evaluate the PRODUCTION model and the CANDIDATE, separately, on the sealed TEST photos
     (lab and field reported separately), with the app's own preprocessing.

Nothing in public/models/ is changed. data/benchmark/ is never read.
Usage: py -I scripts/finalize_tomato_field_candidate.py
"""
import hashlib, importlib.util, json, os, sys
from datetime import datetime, timezone

import numpy as np
import onnxruntime as ort
import torch

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXP = os.path.join(REPO, 'training_artifacts', 'experiments', 'phase_d_20261203_tomato_field')
PROD = os.path.join(REPO, 'public', 'models', 'tomato_mobilenetv3_v2.onnx')
CAND_ONNX = os.path.join(EXP, 'tomato_field_candidate.onnx')


def load_module(name, rel):
    spec = importlib.util.spec_from_file_location(name, os.path.join(REPO, rel))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


tr = load_module('tr', 'scripts/train_tomato_field_candidate.py')
ev = load_module('ev', 'scripts/evaluate_models_per_class.py')
NAMES = ev.CROPS['Tomato'][2]


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for c in iter(lambda: f.read(1 << 20), b''):
            h.update(c)
    return h.hexdigest()


def softmax(z, axis=-1):
    z = z - z.max(axis=axis, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=axis, keepdims=True)


def onnx_logits(sess, paths):
    inp = sess.get_inputs()[0].name
    return np.stack([sess.run(None, {inp: ev.preprocess(os.path.join(REPO, p), True, 'crop')})[0][0] for p in paths])


def flags(probs, conf_t, margin_t):
    s = np.sort(probs, axis=1)[:, ::-1] * 100
    return (s[:, 0] < conf_t) | (s[:, 0] - s[:, 1] < margin_t)


def main():
    prod_hash = sha256(PROD)
    items = json.load(open(os.path.join(EXP, 'splits.json'), encoding='utf-8'))['items']
    summary = json.load(open(os.path.join(EXP, 'training_summary.json'), encoding='utf-8'))
    val = [it for it in items if it['split'] == 'val']
    test = [it for it in items if it['split'] == 'test']
    train_sha = {it['sha256'] for it in items if it['split'] == 'train'}
    assert not any(it['sha256'] in train_sha for it in val + test), 'leak: a val/test photo is identical to a train photo'

    # ---- Candidate model (PyTorch) ----
    model = tr.build_model()
    model.load_state_dict(torch.load(os.path.join(REPO, summary['best_checkpoint']), map_location='cpu', weights_only=True))
    model.eval()

    # ---- A. Temperature scaling on validation ----
    with torch.no_grad():
        xv = torch.from_numpy(np.concatenate([ev.preprocess(os.path.join(REPO, it['path']), True, 'crop') for it in val]))
        val_logits = model(xv)
    yv = torch.tensor([it['class_index'] for it in val])
    log_t = torch.zeros(1, requires_grad=True)
    opt = torch.optim.LBFGS([log_t], lr=0.05, max_iter=200)
    def closure():
        opt.zero_grad()
        loss = torch.nn.functional.cross_entropy(val_logits / log_t.exp(), yv)
        loss.backward()
        return loss
    opt.step(closure)
    T = float(log_t.exp())
    print(f'Temperature fitted on validation: {T:.3f}')

    # Bake the temperature into the last layer so the app needs no change (argmax is unchanged).
    with torch.no_grad():
        model.classifier[3].weight /= T
        model.classifier[3].bias /= T

    # ---- C. Export + parity ----
    torch.onnx.export(model, torch.randn(1, 3, 224, 224), CAND_ONNX, export_params=True, opset_version=17,
                      do_constant_folding=True, input_names=['input'], output_names=['output'],
                      dynamic_axes={'input': {0: 'batch'}, 'output': {0: 'batch'}}, dynamo=False)
    cand = ort.InferenceSession(CAND_ONNX, providers=['CPUExecutionProvider'])
    with torch.no_grad():
        pt = model(xv[:24]).numpy()
    ox = cand.run(None, {'input': xv[:24].numpy()})[0]
    parity = float(np.abs(pt - ox).max())
    print(f'PyTorch vs ONNX max logit difference: {parity:.2e}')
    assert parity < 1e-3, 'ONNX export does not match PyTorch'

    prod = ort.InferenceSession(PROD, providers=['CPUExecutionProvider'])

    # ---- B. Uncertain-rule thresholds tuned on validation (both models, for a fair comparison) ----
    vpaths = [it['path'] for it in val]
    yv_np = yv.numpy()
    tuning = {}
    for name, sess in [('production', prod), ('candidate', cand)]:
        pv = softmax(onnx_logits(sess, vpaths))
        wrong = pv.argmax(1) != yv_np
        best = None
        for c in range(40, 85, 5):
            for m in range(5, 35, 5):
                f = flags(pv, c, m)
                caught = (f & wrong).sum() / max(1, wrong.sum())
                false_alarm = (f & ~wrong).sum() / max(1, (~wrong).sum())
                score = caught - 0.5 * false_alarm
                if best is None or score > best['score']:
                    best = {'confidence_threshold': c, 'margin_threshold': m, 'score': round(float(score), 4),
                            'val_wrong_caught': f'{int((f & wrong).sum())}/{int(wrong.sum())}',
                            'val_correct_flagged': f'{int((f & ~wrong).sum())}/{int((~wrong).sum())}'}
        tuning[name] = best
        print(f'{name}: validation-tuned uncertain rule = {best}')

    # ---- D. One-time evaluation on the sealed test photos ----
    results = {}
    for name, sess, rule in [('production', prod, (60, 10)), ('candidate', cand, (60, 10))]:
        results[name] = {}
        for dom in ('lab', 'field'):
            sel = [it for it in test if it['domain'] == dom]
            probs = softmax(onnx_logits(sess, [it['path'] for it in sel]))
            y = [it['class_index'] for it in sel]
            p = probs.argmax(1).tolist()
            conf = (probs.max(1) * 100).tolist()
            unc = flags(probs, *rule).tolist()
            m = ev.metrics(y, p, conf, unc, NAMES)
            t_rule = tuning[name]
            unc_t = flags(probs, t_rule['confidence_threshold'], t_rule['margin_threshold'])
            wrong = np.array(y) != np.array(p)
            m['uncertain_rule_val_tuned'] = {'caught': int((unc_t & wrong).sum()), 'wrong_total': int(wrong.sum()),
                                             'correct_flagged': int((unc_t & ~wrong).sum()), 'correct_total': int((~wrong).sum())}
            results[name][dom] = m

    # Per-class lab regression check (> 5 points recall drop) and field change.
    deltas = []
    for c, nm in enumerate(NAMES):
        row = {'class': nm}
        for dom in ('lab', 'field'):
            a = results['production'][dom]['per_class'][c]
            b = results['candidate'][dom]['per_class'][c]
            row[dom] = {'support': a['support'], 'prod_recall': a['recall'], 'cand_recall': b['recall'],
                        'prod_f1': a['f1'], 'cand_f1': b['f1']}
        lab = row['lab']
        row['lab_regression_over_5pts'] = bool(lab['support'] and lab['prod_recall'] is not None and lab['cand_recall'] is not None
                                               and lab['prod_recall'] - lab['cand_recall'] > 0.05)
        deltas.append(row)

    assert sha256(PROD) == prod_hash, 'production model changed!'
    out = {'created_utc': datetime.now(timezone.utc).isoformat(timespec='seconds'),
           'temperature': T, 'onnx_parity_max_abs_logit_diff': parity,
           'candidate_onnx': os.path.relpath(CAND_ONNX, REPO), 'candidate_onnx_sha256': sha256(CAND_ONNX),
           'production_onnx_sha256': prod_hash, 'best_epoch': summary['best_epoch'],
           'uncertain_rule_tuning_on_validation': tuning,
           'test_counts': {d: sum(1 for it in test if it['domain'] == d) for d in ('lab', 'field')},
           'results': results, 'per_class_comparison': deltas,
           'independent_field_set': 'not available (data/honest_test/ does not exist)'}
    with open(os.path.join(EXP, 'test_results.json'), 'w', encoding='utf-8') as fh:
        json.dump(out, fh, indent=1)

    pct = lambda v: '  -  ' if v is None else f'{100 * v:5.1f}'
    for dom in ('lab', 'field'):
        print(f'\n===== TEST: {dom} ({out["test_counts"][dom]} photos) =====')
        for name in ('production', 'candidate'):
            m = results[name][dom]
            u = m['uncertain_rule']
            print(f"{name:10s} acc {pct(m['accuracy'])}  macroF1 {pct(m['macro_f1_present_classes'])}  ECE {100 * m['ece']:.1f}  "
                  f"wrong>90% {m['wrong_with_confidence_over_90']}  uncertain(60/10) caught {u['wrong_flagged']}/{u['wrong_total']}")
        print(f"{'class':24s} n   prodR  candR  prodF1 candF1")
        for row in deltas:
            r = row[dom]
            if r['support']:
                print(f"{row['class']:24s} {r['support']:3d} {pct(r['prod_recall'])} {pct(r['cand_recall'])} {pct(r['prod_f1'])} {pct(r['cand_f1'])}"
                      + ('  <-- lab drop > 5 pts' if dom == 'lab' and row['lab_regression_over_5pts'] else ''))
    print('\nSaved', os.path.relpath(os.path.join(EXP, 'test_results.json'), REPO))


if __name__ == '__main__':
    main()

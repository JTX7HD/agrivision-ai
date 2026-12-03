"""
Export a trained tomato candidate checkpoint to ONNX for the website, with confidence calibration
(temperature scaling) fitted on the splits.json VALIDATION photos only. No test photo is read.

Usage: py -I scripts/export_tomato_candidate.py <experiment sub-folder, e.g. with_pakistan>
Writes <sub-folder>/tomato_candidate.onnx and <sub-folder>/export_summary.json.
"""
import hashlib, importlib.util, json, os, sys

import numpy as np
import onnxruntime as ort
import torch

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXP = os.path.join(REPO, 'training_artifacts', 'experiments', 'phase_d_20261203_tomato_field')


def load(name, rel):
    spec = importlib.util.spec_from_file_location(name, os.path.join(REPO, rel))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for c in iter(lambda: f.read(1 << 20), b''):
            h.update(c)
    return h.hexdigest()


def main():
    sub = os.path.join(EXP, sys.argv[1])
    tr = load('tr', 'scripts/train_tomato_field_candidate.py')
    ev = load('ev', 'scripts/evaluate_models_per_class.py')
    val = [it for it in json.load(open(os.path.join(EXP, 'splits.json'), encoding='utf-8'))['items'] if it['split'] == 'val']

    model = tr.build_model()
    model.load_state_dict(torch.load(os.path.join(sub, 'candidate_best.pth'), map_location='cpu', weights_only=True))
    model.eval()
    with torch.no_grad():
        xv = torch.from_numpy(np.concatenate([ev.preprocess(os.path.join(REPO, it['path']), True, 'crop') for it in val]))
        logits = model(xv)
    y = torch.tensor([it['class_index'] for it in val])
    log_t = torch.zeros(1, requires_grad=True)
    opt = torch.optim.LBFGS([log_t], lr=0.05, max_iter=200)
    def closure():
        opt.zero_grad()
        loss = torch.nn.functional.cross_entropy(logits / log_t.exp(), y)
        loss.backward()
        return loss
    opt.step(closure)
    T = float(log_t.exp().detach())
    with torch.no_grad():
        model.classifier[3].weight /= T
        model.classifier[3].bias /= T
    out = os.path.join(sub, 'tomato_candidate.onnx')
    torch.onnx.export(model, torch.randn(1, 3, 224, 224), out, export_params=True, opset_version=17, do_constant_folding=True,
                      input_names=['input'], output_names=['output'], dynamic_axes={'input': {0: 'batch'}, 'output': {0: 'batch'}},
                      dynamo=False)
    with torch.no_grad():
        pt = model(xv[:24]).numpy()
    ox = ort.InferenceSession(out, providers=['CPUExecutionProvider']).run(None, {'input': xv[:24].numpy()})[0]
    parity = float(np.abs(pt - ox).max())
    assert parity < 1e-3, 'ONNX export does not match PyTorch'
    summary = {'temperature_fitted_on_validation': T, 'onnx': os.path.relpath(out, REPO), 'onnx_sha256': sha256(out),
               'onnx_bytes': os.path.getsize(out), 'parity_max_abs_logit_diff': parity}
    with open(os.path.join(sub, 'export_summary.json'), 'w', encoding='utf-8') as fh:
        json.dump(summary, fh, indent=1)
    print(json.dumps(summary, indent=1))


if __name__ == '__main__':
    main()

"""
Make a copy of a MobileNetV3 classifier ONNX file that ALSO outputs Grad-CAM maps, so the website can show
Grad-CAM (Selvaraju et al. 2017) without gradients in the browser. The original file is never changed.

How: the model ends with  A = last conv features [N,960,7,7] -> mean -> z = W1 x + b1 -> HardSwish -> logits = W2 h + b2.
Grad-CAM weights are d(logit_c)/dA_k averaged over the 7x7 grid. Because the head is this small, the gradient can be
written with ordinary ONNX operations:
    d logit_c / d pooled = W1^T ( hswish'(z) * W2[c] )      hswish'(z) = 0 (z<=-3), (2z+3)/6 (-3<z<3), 1 (z>=3)
    cam_c = ReLU( sum_k  grad_ck * A_k )                     (the 1/49 averaging factor is dropped; maps are normalised later)
New output 'gradcam' has shape [N, classes, 7, 7]. The 'output' logits are produced by the unchanged original nodes.

Checks: logits identical to the original file; Grad-CAM equal to a PyTorch autograd reference.
Usage: py -I scripts/add_gradcam_output.py public/models/x.onnx public/models/x_gradcam.onnx
"""
import os, sys

import numpy as np
import onnx
import onnxruntime as ort
from onnx import helper, numpy_helper, TensorProto


def find_head(g):
    nodes = list(g.node)
    gemms = [n for n in nodes if n.op_type == 'Gemm']
    assert len(gemms) == 2, f'expected 2 Gemm nodes in the head, found {len(gemms)}'
    g1, g2 = gemms
    for gm in (g1, g2):
        attrs = {a.name: helper.get_attribute_value(a) for a in gm.attribute}
        assert attrs.get('transB', 0) == 1 and attrs.get('transA', 0) == 0 and attrs.get('alpha', 1.0) == 1.0, attrs
    hs = [n for n in nodes if n.op_type == 'HardSwish' and n.input[0] == g1.output[0]]
    assert hs and g2.input[0] == hs[0].output[0], 'head is not Gemm -> HardSwish -> Gemm'
    pool = [n for n in nodes if n.op_type in ('GlobalAveragePool', 'ReduceMean')][-1]
    feat = pool.input[0]
    inits = {i.name: i for i in g.initializer}
    w1 = numpy_helper.to_array(inits[g1.input[1]])   # [hidden, 960]
    w2 = numpy_helper.to_array(inits[g2.input[1]])   # [classes, hidden]
    return feat, g1.output[0], g1.input[1], g2.input[1], w1.shape, w2.shape


def add_gradcam(src, dst):
    m = onnx.load(src)
    g = m.graph
    feat, z, w1_name, w2_name, w1_shape, w2_shape = find_head(g)
    n_cls = w2_shape[0]
    c = lambda name, val, dt=np.float32: g.initializer.append(numpy_helper.from_array(np.array(val, dtype=dt), name))
    c('gc_three', 3.0); c('gc_mthree', -3.0); c('gc_one', 1.0); c('gc_zero', 0.0); c('gc_two', 2.0); c('gc_six', 6.0)
    c('gc_ax1', [1], np.int64)
    c('gc_shapeA', [0, 0, -1], np.int64)
    c('gc_shapeOut', [0, 0, 7, 7], np.int64)
    N = lambda op, ins, outs, **kw: g.node.append(helper.make_node(op, ins, outs, **kw))
    # hswish'(z)
    N('Mul', [z, 'gc_two'], ['gc_2z'])
    N('Add', ['gc_2z', 'gc_three'], ['gc_2z3'])
    N('Div', ['gc_2z3', 'gc_six'], ['gc_mid'])
    N('GreaterOrEqual', [z, 'gc_three'], ['gc_hi'])
    N('LessOrEqual', [z, 'gc_mthree'], ['gc_lo'])
    N('Where', ['gc_lo', 'gc_zero', 'gc_mid'], ['gc_d1'])
    N('Where', ['gc_hi', 'gc_one', 'gc_d1'], ['gc_d'])            # [N, hidden]
    # M[n,c,h] = W2[c,h] * d[n,h];  G = M @ W1  -> [N, classes, 960]
    N('Unsqueeze', ['gc_d', 'gc_ax1'], ['gc_d3'])                  # [N, 1, hidden]
    N('Mul', ['gc_d3', w2_name], ['gc_M'])                         # [N, classes, hidden]
    N('MatMul', ['gc_M', w1_name], ['gc_G'])                       # [N, classes, 960]
    # cam = ReLU(G @ A.reshape(N,960,49)) -> [N, classes, 7, 7]
    N('Reshape', [feat, 'gc_shapeA'], ['gc_A'])                    # [N, 960, 49]
    N('MatMul', ['gc_G', 'gc_A'], ['gc_cam_flat'])                 # [N, classes, 49]
    N('Relu', ['gc_cam_flat'], ['gc_cam_relu'])
    N('Reshape', ['gc_cam_relu', 'gc_shapeOut'], ['gradcam'])
    g.output.append(helper.make_tensor_value_info('gradcam', TensorProto.FLOAT, ['batch', n_cls, 7, 7]))
    onnx.checker.check_model(m)
    onnx.save(m, dst)
    return feat, w1_shape, w2_shape


def verify(src, dst):
    import torch
    rng = np.random.default_rng(0)
    x = rng.standard_normal((3, 3, 224, 224)).astype(np.float32)
    a = ort.InferenceSession(src, providers=['CPUExecutionProvider'])
    b = ort.InferenceSession(dst, providers=['CPUExecutionProvider'])
    in_a, in_b = a.get_inputs()[0].name, b.get_inputs()[0].name
    logits_a = a.run(None, {in_a: x})[0]
    logits_b, cam = b.run(['output', 'gradcam'], {in_b: x})
    same = float(np.abs(logits_a - logits_b).max())
    # Reference: PyTorch autograd through the same head, starting from the real last-conv features.
    m = onnx.load(dst)
    feat, _, w1n, w2n, _, _ = find_head(m.graph)
    inits = {i.name: numpy_helper.to_array(i) for i in m.graph.initializer}
    gemms = [n for n in m.graph.node if n.op_type == 'Gemm']
    b1n, b2n = gemms[0].input[2], gemms[1].input[2]
    m.graph.output.append(helper.make_tensor_value_info(feat, TensorProto.FLOAT, None))
    feat_sess = ort.InferenceSession(m.SerializeToString(), providers=['CPUExecutionProvider'])
    A = torch.tensor(feat_sess.run([feat], {in_b: x})[0], requires_grad=True)
    W1, B1, W2, B2 = (torch.tensor(inits[k]) for k in (w1n, b1n, w2n, b2n))
    logits = torch.nn.functional.hardswish(A.mean(dim=(2, 3)) @ W1.T + B1) @ W2.T + B2
    worst = 0.0
    for n in range(x.shape[0]):
        for cidx in range(W2.shape[0]):
            grad, = torch.autograd.grad(logits[n, cidx], A, retain_graph=True)
            alpha = grad[n].sum(dim=(1, 2))                  # = 49 * mean gradient (matches dropped 1/49)
            ref = torch.relu((alpha[:, None, None] * A[n]).sum(0)).detach().numpy()
            scale = max(1e-6, float(np.abs(ref).max()))
            worst = max(worst, float(np.abs(ref - cam[n, cidx]).max()) / scale)
    return same, worst, float(np.abs(logits_a - logits.detach().numpy()).max())


if __name__ == '__main__':
    src, dst = sys.argv[1], sys.argv[2]
    assert os.path.abspath(src) != os.path.abspath(dst), 'refusing to overwrite the original model'
    assert not os.path.exists(dst), f'{dst} already exists'
    feat, s1, s2 = add_gradcam(src, dst)
    same, worst, head_ok = verify(src, dst)
    print(f'{os.path.basename(dst)}: features {feat} | W1 {s1} W2 {s2} | logits changed by {same:.1e} | '
          f'Grad-CAM vs PyTorch autograd max rel. error {worst:.1e} | head re-implementation check {head_ok:.1e} | '
          f'size {os.path.getsize(dst) / 1e6:.2f} MB (original {os.path.getsize(src) / 1e6:.2f} MB)')
    assert same == 0.0 and worst < 1e-3 and head_ok < 1e-3

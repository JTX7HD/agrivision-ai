/** Multi-view helpers: flips match numpy's x[:, :, ::-1] / x[:, ::-1, :], and averaging works. */
import assert from 'node:assert/strict';
import { averageProbabilities, flipCHW, viewsDisagree } from '../src/services/onnx/multiView.ts';

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`  ✓ ${name}`); };
// 2 channels, 2 rows, 3 columns: value = c*100 + y*10 + x
const C = 2, H = 2, W = 3;
const x = new Float32Array(C * H * W).map((_, i) => { const c = Math.floor(i / (H * W)), y = Math.floor((i % (H * W)) / W), xx = i % W; return c * 100 + y * 10 + xx; });
const at = (d: Float32Array, c: number, y: number, xx: number) => d[c * H * W + y * W + xx];

test('id returns the same data', () => assert.equal(flipCHW(x, C, H, W, 'id'), x));
test('h flips left-right in every channel', () => {
  const f = flipCHW(x, C, H, W, 'h');
  assert.equal(at(f, 1, 0, 0), 102); assert.equal(at(f, 0, 1, 2), 10);
});
test('v flips up-down', () => { const f = flipCHW(x, C, H, W, 'v'); assert.equal(at(f, 0, 0, 1), 11); });
test('hv flips both', () => { const f = flipCHW(x, C, H, W, 'hv'); assert.equal(at(f, 1, 0, 0), 112); });
test('averages probabilities and spots disagreement', () => {
  assert.deepEqual(averageProbabilities([[0.8, 0.2], [0.4, 0.6]]).map((v) => +v.toFixed(3)), [0.6, 0.4]);
  assert.equal(viewsDisagree([[0.8, 0.2], [0.4, 0.6]]), true);
  assert.equal(viewsDisagree([[0.8, 0.2], [0.7, 0.3]]), false);
});
console.log(`All ${passed} multi-view tests passed.`);

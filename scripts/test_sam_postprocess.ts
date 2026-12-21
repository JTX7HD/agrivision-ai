// Checks that MobileSAM's low-resolution mask is mapped back onto the photo in the right place.
import { upscaleLowResMask } from '../src/services/pipeline/leafSegmentationService';

let failed = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' ' + detail : ''}`);
  if (!ok) failed++;
}

function bbox(mask: Float32Array, w: number, h: number) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x] > 0) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}

// A rectangle at a known place in the photo, drawn into the 256x256 mask of the padded 1024 frame.
for (const [W, H] of [[400, 532], [532, 400], [512, 512], [3000, 4000]]) {
  const s = 1024 / Math.max(W, H);
  const newW = Math.round(W * s), newH = Math.round(H * s);
  const rect = [Math.round(W * 0.55), Math.round(H * 0.2), Math.round(W * 0.85), Math.round(H * 0.6)];
  const low = new Float32Array(256 * 256).fill(-10);
  for (let r = 0; r < 256; r++) for (let c = 0; c < 256; c++) {
    const fx = (c + 0.5) * 4, fy = (r + 0.5) * 4; // centre of this cell in the 1024 frame
    if (fx >= rect[0] * s && fx <= rect[2] * s && fy >= rect[1] * s && fy <= rect[3] * s) low[r * 256 + c] = 10;
  }
  const out = upscaleLowResMask(low, 256, 256, newW, newH, W, H);
  const b = bbox(out, W, H);
  const tol = Math.ceil(4 / s) + 2; // one low-res cell, in photo pixels
  const err = Math.max(...b.map((v, i) => Math.abs(v - rect[i])));
  check(`${W}x${H} mask lands on the rectangle`, err <= tol, `(error ${err}px, allowed ${tol}px)`);
  check(`${W}x${H} mask has the photo's size`, out.length === W * H);
}

// Nothing in the padding area (outside the photo) can leak into the mask.
{
  const W = 400, H = 532, s = 1024 / 532, newW = Math.round(W * s), newH = 1024;
  const low = new Float32Array(256 * 256).fill(-10);
  for (let r = 0; r < 256; r++) for (let c = Math.ceil(newW / 4) + 1; c < 256; c++) low[r * 256 + c] = 10;
  const out = upscaleLowResMask(low, 256, 256, newW, newH, W, H);
  let n = 0; for (const v of out) if (v > 0) n++;
  check('padding area is ignored', n === 0, `(${n} leaf pixels)`);
}

if (failed) { console.log(`${failed} check(s) failed.`); process.exit(1); }
console.log('All SAM post-processing checks passed.');

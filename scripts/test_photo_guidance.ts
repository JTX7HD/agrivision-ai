import { evaluateImageQualityFromPixels } from '../src/services/onnx/imageQualityCheck.ts';
import { describePhotoQuality, getPhotoGuidanceCopy } from '../src/components/scanner/photoGuidanceCopy.ts';

let failed = 0;
function check(cond: boolean, msg: string) {
  console.log(`${cond ? '[PASS]' : '[FAIL]'} ${msg}`);
  if (!cond) failed++;
}

function rgba(w: number, h: number, f: (x: number, y: number) => [number, number, number]): Uint8Array {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = f(x, y);
    const i = (y * w + x) * 4;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  return d;
}
// Deterministic pseudo-random texture: sharp, varied edges around a mean brightness.
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const textured = (mean: number, amp: number) => () => {
  const v = Math.max(0, Math.min(255, mean + (rnd() - 0.5) * amp));
  return [v * 0.6, v, v * 0.5] as [number, number, number];
};
const W = 128, H = 128;

const good = evaluateImageQualityFromPixels(rgba(W, H, textured(110, 120)), W, H, { originalWidth: 1024, originalHeight: 768 });
check(good.isSuitable && !good.warnings, 'sharp, well-lit, large photo: suitable and no warnings');

const dark = evaluateImageQualityFromPixels(rgba(W, H, () => [3, 4, 3]), W, H);
check(!dark.isSuitable && dark.issueCode === 'dark', 'very dark photo: rejected with code dark');

const bright = evaluateImageQualityFromPixels(rgba(W, H, () => [252, 252, 252]), W, H);
check(!bright.isSuitable && bright.issueCode === 'bright', 'washed-out photo: rejected with code bright');

const blank = evaluateImageQualityFromPixels(rgba(W, H, () => [120, 130, 120]), W, H);
check(!blank.isSuitable && blank.issueCode === 'blank', 'uniform photo: rejected with code blank');

const blurry = evaluateImageQualityFromPixels(rgba(W, H, (x) => { const v = 100 + 40 * Math.sin(x / 40); return [v * 0.6, v, v * 0.5]; }), W, H);
check(!blurry.isSuitable && blurry.issueCode === 'blurry', 'smooth gradient photo: rejected with code blurry');

const dim = evaluateImageQualityFromPixels(rgba(W, H, textured(35, 50)), W, H, { originalWidth: 1024, originalHeight: 768 });
check(dim.isSuitable && dim.warnings?.includes('dim') === true, 'dim but usable photo: passes with warning dim');

const neutral = (mean: number, amp: number) => () => { const v = Math.max(0, Math.min(255, mean + (rnd() - 0.5) * amp)); return [v * 0.88, v, v * 0.8] as [number, number, number]; };
const glare = evaluateImageQualityFromPixels(rgba(W, H, neutral(244, 20)), W, H, { originalWidth: 1024, originalHeight: 768 });
check(glare.isSuitable && glare.warnings?.includes('glare') === true, 'bright but usable photo: passes with warning glare');

const small = evaluateImageQualityFromPixels(rgba(W, H, textured(110, 120)), W, H, { originalWidth: 200, originalHeight: 150 });
check(small.isSuitable && small.warnings?.includes('lowResolution') === true, 'small original: passes with warning lowResolution');

const unknownSize = evaluateImageQualityFromPixels(rgba(W, H, textured(110, 120)), W, H);
check(!unknownSize.warnings?.includes('lowResolution'), 'unknown original size: no lowResolution warning');

// Gentle sinusoid: Laplacian variance about 50, i.e. above the blur threshold (35) but below twice it (70).
const soft = evaluateImageQualityFromPixels(rgba(W, H, (x) => { const v = 110 + 90 * Math.sin(x / 3); return [v * 0.9, v, v * 0.7]; }), W, H, { originalWidth: 1024, originalHeight: 768 });
check(soft.isSuitable && soft.warnings?.includes('soft') === true, `slightly soft photo (blur score ${soft.blurScore}): passes with warning soft`);

const en = getPhotoGuidanceCopy('en');
const hi = getPhotoGuidanceCopy('hi');
check(getPhotoGuidanceCopy('ta') === en, 'languages without copy fall back to English');
check(describePhotoQuality(good, en) === null, 'no guidance shown for a good photo');
const g1 = describePhotoQuality(dark, en);
check(g1?.kind === 'issue' && g1.messages[0] === en.issues.dark, 'issue guidance uses the translated message for the code');
const g2 = describePhotoQuality(dim, hi);
check(g2?.kind === 'warning' && g2.messages.includes(hi.warnings.dim), 'warning guidance in Hindi');
const g3 = describePhotoQuality({ isSuitable: false, issueDescription: 'custom' }, en);
check(g3?.messages[0] === 'custom', 'unknown issue falls back to the validator text');
const codes = Object.keys(en.issues).sort().join();
check(codes === Object.keys(hi.issues).sort().join() && Object.keys(en.warnings).sort().join() === Object.keys(hi.warnings).sort().join(), 'English and Hindi cover the same codes');

// Not-a-plant check (selfie, room, document): almost no green and not mostly yellow-brown.
const roomGrey = evaluateImageQualityFromPixels(rgba(W, H, () => { const v = 60 + rnd() * 120; return [v, v * 0.95, v * 0.9]; }), W, H);
check(!roomGrey.isSuitable && roomGrey.issueCode === 'notPlant', 'grey-beige indoor scene: rejected with code notPlant');
const blueWall = evaluateImageQualityFromPixels(rgba(W, H, () => { const v = 60 + rnd() * 120; return [v * 0.5, v * 0.6, v]; }), W, H);
check(!blueWall.isSuitable && blueWall.issueCode === 'notPlant', 'blue scene: rejected with code notPlant');
const pale = evaluateImageQualityFromPixels(rgba(W, H, () => { const v = 60 + rnd() * 120; return [v * 0.7, v, v * 0.95]; }), W, H);
check(pale.isSuitable, 'pale blue-green leaf (banana-like): not rejected');
const brownLeaf = evaluateImageQualityFromPixels(rgba(W, H, () => { const v = 60 + rnd() * 120; return [v, v * 0.62, v * 0.28]; }), W, H);
check(brownLeaf.isSuitable, 'mostly brown dead leaf: not rejected');
const notPlantMsg = describePhotoQuality(roomGrey, en);
check(notPlantMsg?.kind === 'issue' && notPlantMsg.messages[0] === en.issues.notPlant, 'notPlant guidance uses the translated message');

if (failed) { console.error(`${failed} check(s) failed`); process.exit(1); }
console.log('all checks passed');

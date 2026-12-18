/**
 * "Is this a leaf?" gate. A small image classifier (MobileNetV3, 2 classes: other / leaf) that runs BEFORE any disease
 * model, so selfies, rooms, objects and other non-leaf photos are refused instead of being given a disease name.
 *
 * Evidence (scripts/train_leafgate_v2.py, one-time test on photos never used for training, rule fixed beforehand):
 * 99.0% of 1,345 test leaf photos accepted (every source at least 93%), 99.96% of 2,500 everyday photos refused, 100% of
 * the 1,073 photos with people filling the frame and of the 683 with lots of green, and both selfies a user reported.
 * Limits: it is tested against everyday photos (COCO) and our crop photo sources; it does not prove every possible
 * non-leaf photo is refused, and a leaf of a crop we have no photos of may be refused too.
 * Preprocessing matches the disease models: square centre crop, bilinear 224, ImageNet normalise.
 */
import { loadInferenceSession } from '../onnx/modelLoader';
import { preprocessImageToTensor } from '../onnx/imagePreprocessor';
import { LEAF_GATE_MODEL } from './modelPaths';

/** Chosen on validation photos only: the highest cut-off that still accepts 99% of validation leaves. */
export const LEAF_GATE_THRESHOLD = 0.79;

export const LEAF_GATE_MESSAGE =
  'This does not look like a plant leaf. Please take a close-up photo of one leaf, with the leaf filling most of the frame.';

export interface LeafGateResult {
  isLeaf: boolean;
  leafProbability: number;
  inferenceTimeMs: number;
}

/** Softmax over the two outputs [other, leaf]; returns P(leaf). */
export function leafProbabilityFromLogits(logits: ArrayLike<number>): number {
  const other = logits[0];
  const leaf = logits[1];
  const m = Math.max(other, leaf);
  const eo = Math.exp(other - m);
  const el = Math.exp(leaf - m);
  return el / (eo + el);
}

export function decideLeaf(leafProbability: number, threshold: number = LEAF_GATE_THRESHOLD): boolean {
  return leafProbability >= threshold;
}

/**
 * Runs the gate. Returns null where there is no browser (tests, server rendering). Throws a readable error when the
 * model cannot be loaded, because letting a photo through unchecked would defeat the gate.
 */
export async function runLeafGate(imageDataUrl: string): Promise<LeafGateResult | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const t0 = performance.now();
  const input = await preprocessImageToTensor(imageDataUrl, 224, 224, 'imagenet');
  const session = await loadInferenceSession(LEAF_GATE_MODEL);
  if (!session) {
    throw new Error('Could not load the leaf check. Connect to the internet once, reload the app, and try again.');
  }
  const ort = await import('onnxruntime-web/wasm');
  const feeds: Record<string, unknown> = { [session.inputNames[0] || 'input']: new ort.Tensor('float32', input, [1, 3, 224, 224]) };
  const out = await session.run(feeds);
  const tensor = out[session.outputNames[0] || 'output'];
  const p = leafProbabilityFromLogits(tensor.data as Float32Array);
  return { isLeaf: decideLeaf(p), leafProbability: p, inferenceTimeMs: Math.round(performance.now() - t0) };
}

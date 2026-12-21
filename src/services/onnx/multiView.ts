/**
 * Multi-view ("steadier answers"): the same photo is also shown to the model flipped, and the
 * class probabilities are averaged. Flips are exact copies of the 224x224 input, so the Python
 * check (scripts/evaluate_multiview.py) measures exactly what the app does.
 */
export type ViewKind = 'id' | 'h' | 'v' | 'hv';

export const VIEW_SETS = {
  V2: ['id', 'h'],
  V4: ['id', 'h', 'v', 'hv'],
} as const satisfies Record<string, readonly ViewKind[]>;

/** Flips a CHW float tensor. 'h' = left-right, 'v' = up-down, 'hv' = both. */
export function flipCHW(data: Float32Array, channels: number, height: number, width: number, kind: ViewKind): Float32Array {
  if (kind === 'id') return data;
  const out = new Float32Array(data.length);
  const flipH = kind === 'h' || kind === 'hv';
  const flipV = kind === 'v' || kind === 'hv';
  for (let c = 0; c < channels; c++) {
    const base = c * height * width;
    for (let y = 0; y < height; y++) {
      const sy = flipV ? height - 1 - y : y;
      for (let x = 0; x < width; x++) {
        const sx = flipH ? width - 1 - x : x;
        out[base + y * width + x] = data[base + sy * width + sx];
      }
    }
  }
  return out;
}

/** Element-wise mean of several probability vectors. */
export function averageProbabilities(all: number[][]): number[] {
  const n = all[0].length;
  const mean = new Array(n).fill(0);
  for (const p of all) for (let i = 0; i < n; i++) mean[i] += p[i] / all.length;
  return mean;
}

const argmax = (p: number[]) => p.reduce((best, v, i) => (v > p[best] ? i : best), 0);

/** True when the views do not all pick the same class. */
export function viewsDisagree(all: number[][]): boolean {
  return new Set(all.map(argmax)).size > 1;
}

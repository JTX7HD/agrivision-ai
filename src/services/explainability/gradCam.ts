import type { FormattedONNXResult } from '../onnx/resultFormatter';
import type { LimeExplanation, LimeFeatureAttribution } from '../../models/types';
import { getSpatialDescription } from './limeExplainer';

/**
 * Grad-CAM (Selvaraju et al., 2017) for the website's MobileNetV3 models.
 *
 * The browser cannot compute gradients, so the model files ending in `_gradcam.onnx` compute the Grad-CAM maps
 * inside the model (scripts/add_gradcam_output.py) and return them as a second output, `gradcam` [classes, 7, 7].
 * This file only turns the 7x7 map for the chosen class into a coloured overlay on the exact square of the photo
 * the model saw (centre square crop, as in imagePreprocessor.ts).
 */

const SIZE = 224;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load the photo for the Grad-CAM heatmap.'));
    img.src = src;
  });
}

/** Blue -> green -> yellow -> red for 0..1 (a "jet"-style scale). */
function heatColour(v: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, v));
  const r = Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * t - 3))));
  const g = Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * t - 2))));
  const b = Math.round(255 * Math.min(1, Math.max(0, 1.5 - Math.abs(4 * t - 1))));
  return [r, g, b];
}

export function hasGradCam(result: Pick<FormattedONNXResult, 'gradCam'> | null | undefined): boolean {
  return Boolean(result?.gradCam && result.gradCam.allClasses.length > 0);
}

export async function buildGradCamExplanation(
  imageDataUrl: string,
  result: FormattedONNXResult,
  targetClassIndex?: number
): Promise<LimeExplanation | null> {
  const cam = result.gradCam;
  if (!cam) return null;
  const classIdx = targetClassIndex ?? result.predictedClassIndex;
  const cells = cam.size * cam.size;
  const raw = cam.allClasses.slice(classIdx * cells, classIdx * cells + cells);
  if (raw.length !== cells) return null;
  const peak = Math.max(...raw);
  const target = result.classProbabilities.find((c) => c.classIndex === classIdx);
  const name = target?.displayName || result.disease?.name || `class ${classIdx}`;

  // Photo square the model actually classified.
  const img = await loadImage(imageDataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const side = Math.min(w, h);
  const photo = document.createElement('canvas');
  photo.width = SIZE;
  photo.height = SIZE;
  const pctx = photo.getContext('2d');
  if (!pctx) return null;
  pctx.imageSmoothingEnabled = true;
  pctx.imageSmoothingQuality = 'high';
  pctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIZE, SIZE);

  if (!(peak > 0)) {
    return {
      method: 'grad-cam',
      heatmapImageUrl: photo.toDataURL('image/jpeg', 0.85),
      topFeatures: [],
      rawWeights: raw,
      summary: `Grad-CAM found no area that clearly pushed the model towards "${name}".`
    };
  }
  const norm = raw.map((v) => v / peak);

  // 7x7 coloured map, smoothly enlarged onto the photo.
  const small = document.createElement('canvas');
  small.width = cam.size;
  small.height = cam.size;
  const sctx = small.getContext('2d');
  if (!sctx) return null;
  const px = sctx.createImageData(cam.size, cam.size);
  norm.forEach((v, i) => {
    const [r, g, b] = heatColour(v);
    px.data[i * 4] = r;
    px.data[i * 4 + 1] = g;
    px.data[i * 4 + 2] = b;
    px.data[i * 4 + 3] = Math.round(255 * (0.15 + 0.55 * v));
  });
  sctx.putImageData(px, 0, 0);
  pctx.drawImage(small, 0, 0, SIZE, SIZE);

  const ranked = norm.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v).slice(0, 3);
  const topFeatures: LimeFeatureAttribution[] = ranked.map(({ v, i }) => ({
    featureIndex: i,
    importance: v,
    description: getSpatialDescription(i, cam.size),
    regionBox: {
      x: (i % cam.size) / cam.size,
      y: Math.floor(i / cam.size) / cam.size,
      width: 1 / cam.size,
      height: 1 / cam.size,
      coordinateType: 'normalized'
    }
  }));

  return {
    method: 'grad-cam',
    heatmapImageUrl: photo.toDataURL('image/jpeg', 0.85),
    topFeatures,
    rawWeights: raw,
    summary: `Grad-CAM: red and yellow areas are where the model found the most evidence for "${name}"; blue areas mattered little. It comes from the same single model run as the diagnosis.`
  };
}

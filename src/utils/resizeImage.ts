/**
 * Phone photos are often 12+ megapixels. The disease classifier only looks at a 224×224 crop and the
 * leaf detector at 640×640, so analysing the full-size photo just wastes memory (iPhones may reload
 * the tab) and time. We shrink the longest side to MAX_SIDE before analysis.
 *
 * Photos already at or below MAX_SIDE are returned unchanged, so small images keep identical pixels.
 */
export const MAX_ANALYSIS_SIDE = 1280;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read this image.'));
    img.src = src;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('Could not read this image.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Returns a data URL no larger than maxSide on its longest edge.
 * Accepts a File/Blob (upload) or a data URL (camera capture). Browsers apply EXIF rotation when
 * drawing <img> elements, so portrait phone photos stay upright.
 */
export async function prepareImageForAnalysis(input: Blob | string, maxSide = MAX_ANALYSIS_SIDE): Promise<string> {
  const isBlob = typeof input !== 'string';
  const objectUrl = isBlob ? URL.createObjectURL(input) : null;
  try {
    const img = await loadImage(objectUrl ?? (input as string));
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const scale = Math.min(1, maxSide / Math.max(w, h));

    if (scale === 1) {
      return isBlob ? blobToDataUrl(input) : (input as string);
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return isBlob ? blobToDataUrl(input) : (input as string);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.92);
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

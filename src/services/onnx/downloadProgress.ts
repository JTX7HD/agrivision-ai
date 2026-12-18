import { useSyncExternalStore } from 'react';

/**
 * Tiny shared store for model download progress, so the analysis screen can show
 * "Downloading AI model… 9 of 17 MB" instead of looking frozen on slow networks.
 */
export interface ModelDownload {
  /** Model path, e.g. /models/tomato_mobilenetv3_v2.onnx */
  path: string;
  loadedBytes: number;
  /** Total size if the server reported it (may be missing or compressed on some hosts). */
  totalBytes: number | null;
}

let active: ModelDownload | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function setModelDownload(next: ModelDownload | null): void {
  active = next;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useModelDownload(): ModelDownload | null {
  return useSyncExternalStore(subscribe, () => active, () => null);
}

/**
 * Exact file sizes of the bundled models, used when the server compresses the download and therefore
 * cannot tell the browser the real size up front. If a model is replaced, update its size here
 * (a wrong value is harmless: it is ignored once more bytes than expected arrive).
 */
export const KNOWN_MODEL_BYTES: Record<string, number> = {
  '/models/banana_field_gradcam.onnx': 16816671,
  '/models/chilli_disease.onnx': 6191953,
  '/models/leaf_gate_v2.onnx': 16810606,
  '/models/maize_field_gradcam.onnx': 16832045,
  '/models/mobile_sam.decoder.quant.onnx': 8742607,
  '/models/mobile_sam.encoder.quant.onnx': 11018056,
  '/models/potato_disease.onnx': 21798793,
  '/models/potato_field_mixed.onnx': 16815730,
  '/models/tomato_field_healthy_check.onnx': 16851600,
  '/models/tomato_mobilenetv3_v2.onnx': 17142352,
  '/models/tomato_mobilenetv3_v2_gradcam.onnx': 17143155,
  '/models/tomato_field_healthy_check_gradcam.onnx': 16852541,
  '/models/potato_field_mixed_gradcam.onnx': 16816671,
  '/models/yolo11n_leaf_v1_best.onnx': 10635095,
};

/** Read a fetch response body while reporting progress. Falls back to arrayBuffer() if streaming is unavailable. */
export async function readWithProgress(response: Response, path: string): Promise<ArrayBuffer> {
  const header = Number(response.headers.get('content-length'));
  // With gzip/brotli the header is the compressed size, which the decoded stream outgrows; treat it as a hint only.
  const encoded = Boolean(response.headers.get('content-encoding'));
  const knownBytes = KNOWN_MODEL_BYTES[path.startsWith('/') ? path : `/${path}`] ?? null;
  let totalBytes: number | null = Number.isFinite(header) && header > 0 && !encoded ? header : knownBytes;

  if (!response.body || typeof response.body.getReader !== 'function') {
    return response.arrayBuffer();
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;
  let lastEmit = 0;
  setModelDownload({ path, loadedBytes, totalBytes });

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loadedBytes += value.byteLength;
      if (totalBytes !== null && loadedBytes > totalBytes) totalBytes = null;
      const now = performance.now();
      if (now - lastEmit > 120) {
        lastEmit = now;
        setModelDownload({ path, loadedBytes, totalBytes });
      }
    }
  } finally {
    setModelDownload(null);
  }

  const out = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out.buffer;
}

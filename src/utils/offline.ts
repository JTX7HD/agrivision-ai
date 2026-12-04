import type { CropId } from '../models/types';

/**
 * Offline support helpers. The service worker (public/sw.js) caches the app and each AI model
 * the first time it is used, so after one successful scan of a crop it can be scanned without internet.
 */

/** Models a scan needs (classifier + YOLO leaf check). Must match the paths used by the pipeline. */
const SCAN_MODELS: Partial<Record<CropId, string[]>> = {
  tomato: ['/models/tomato_mobilenetv3_v2_gradcam.onnx', '/models/tomato_field_healthy_check_gradcam.onnx', '/models/yolo11n_leaf_v1_best.onnx'],
  potato: ['/models/potato_field_mixed_gradcam.onnx', '/models/yolo11n_leaf_v1_best.onnx'],
  chilli: ['/models/chilli_disease.onnx', '/models/yolo11n_leaf_v1_best.onnx'],
};

const MODELS_CACHE = 'agrivision-models-v1';
const ASSETS_CACHE = 'agrivision-assets-v3';

export function registerServiceWorker(): void {
  // Only in production builds: in development the worker would fight with Vite's live reload.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('Offline support unavailable:', err));
    // Hand the worker the build files this page already loaded (they arrived before it was active).
    navigator.serviceWorker.ready
      .then((reg) => {
        const urls = new Set<string>();
        document.querySelectorAll<HTMLScriptElement>('script[src]').forEach((s) => urls.add(s.src));
        document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"], link[rel="modulepreload"]').forEach((l) => urls.add(l.href));
        performance.getEntriesByType('resource').forEach((e) => urls.add(e.name));
        reg.active?.postMessage({ type: 'CACHE_LOADED_ASSETS', urls: [...urls] });
      })
      .catch(() => undefined);
    // Ask the browser not to evict cached models under storage pressure (best effort, may be refused).
    navigator.storage?.persist?.().catch(() => undefined);
  });
}

/**
 * True only when this crop can genuinely be scanned offline right now:
 * a service worker controls the page AND the crop's models AND the AI runtime are cached.
 */
export async function isCropReadyOffline(cropId: CropId): Promise<boolean> {
  try {
    if (!('caches' in window) || !navigator.serviceWorker?.controller) return false;
    const models = SCAN_MODELS[cropId];
    if (!models) return false;

    const modelCache = await caches.open(MODELS_CACHE);
    for (const path of models) {
      if (!(await modelCache.match(path, { ignoreVary: true }))) return false;
    }
    const assets = await caches.open(ASSETS_CACHE);
    const keys = await assets.keys();
    return keys.some((req) => /ort-wasm[^/]*\.wasm$/.test(new URL(req.url).pathname));
  } catch {
    return false;
  }
}

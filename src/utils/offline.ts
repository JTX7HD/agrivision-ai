import type { CropId } from '../models/types';

/**
 * Offline-first PWA support. All weights and inference run locally in the browser.
 * Downloading is explicit so a farmer can prepare a device while connected.
 * Production models and classification thresholds are never changed here.
 */
export interface OfflineAsset {
  path: string;
  bytes: number;
  sha256?: string;
}

export const OFFLINE_ASSETS: Record<string, OfflineAsset> = {
  '/models/tomato_mobilenetv3_v2.onnx': {
    path: '/models/tomato_mobilenetv3_v2.onnx', bytes: 17142352,
    sha256: 'c1b55ccfa1dba3212649880a303d30019d4a4b1fa33fc4b822264297a06c5ab5'
  },
  '/models/potato_disease.onnx': { path: '/models/potato_disease.onnx', bytes: 21798793 },
  '/models/chilli_disease.onnx': { path: '/models/chilli_disease.onnx', bytes: 6191953 },
  '/models/yolo11n_leaf_v1_best.onnx': {
    path: '/models/yolo11n_leaf_v1_best.onnx', bytes: 10635095,
    sha256: '37705fad0ad6248399d770be80c2425e3114d30ea235f565172beb974cc1cac1'
  },
  '/models/mobile_sam.encoder.quant.onnx': { path: '/models/mobile_sam.encoder.quant.onnx', bytes: 11018056 },
  '/models/mobile_sam.decoder.quant.onnx': { path: '/models/mobile_sam.decoder.quant.onnx', bytes: 8742607 }
};

export const OFFLINE_CROPS = [
  { id: 'tomato', name: 'Tomato', emoji: '🍅', classifier: '/models/tomato_mobilenetv3_v2.onnx' },
  { id: 'potato', name: 'Potato', emoji: '🥔', classifier: '/models/potato_disease.onnx' },
  { id: 'chilli', name: 'Chilli', emoji: '🌶️', classifier: '/models/chilli_disease.onnx' }
] as const;

export type OfflineCropId = (typeof OFFLINE_CROPS)[number]['id'];
export const MODELS_CACHE = 'agrivision-models-v1';
export const ASSETS_CACHE = 'agrivision-assets-v3';
export const SHELL_CACHE = 'agrivision-shell-v3';
const YOLO_PATH = '/models/yolo11n_leaf_v1_best.onnx';
const SAM_PATHS = ['/models/mobile_sam.encoder.quant.onnx', '/models/mobile_sam.decoder.quant.onnx'] as const;

export function getCropOfflineAssets(crop: OfflineCropId, includeSam = false): OfflineAsset[] {
  const entry = OFFLINE_CROPS.find((c) => c.id === crop);
  if (!entry) throw new Error('Unsupported crop for offline download.');
  const paths = [entry.classifier, YOLO_PATH, ...(includeSam ? SAM_PATHS : [])];
  return paths.map((p) => OFFLINE_ASSETS[p]);
}

export function getPackSizeBytes(crop: OfflineCropId, includeSam = false): number {
  return getCropOfflineAssets(crop, includeSam).reduce((total, asset) => total + asset.bytes, 0);
}

export function formatOfflineBytes(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

export interface OfflineReadiness {
  ready: boolean;
  worker: boolean;
  appShell: boolean;
  javascript: boolean;
  stylesheet: boolean;
  wasm: boolean;
  missingModels: string[];
}

export async function getOfflineReadiness(crop: OfflineCropId, includeSam = false): Promise<OfflineReadiness> {
  const status: OfflineReadiness = {
    ready: false, worker: false, appShell: false, javascript: false,
    stylesheet: false, wasm: false, missingModels: getCropOfflineAssets(crop, includeSam).map((a) => a.path)
  };
  if (typeof window === 'undefined' || !('caches' in window)) return status;
  try {
    status.worker = Boolean(navigator.serviceWorker?.controller);
    const shell = await caches.open(SHELL_CACHE);
    status.appShell = Boolean(await shell.match('/', { ignoreVary: true }));
    const assets = await caches.open(ASSETS_CACHE);
    const paths = (await assets.keys()).map((req) => new URL(req.url).pathname);
    status.javascript = paths.some((p) => p.startsWith('/assets/') && p.endsWith('.js'));
    status.stylesheet = paths.some((p) => p.startsWith('/assets/') && p.endsWith('.css'));
    status.wasm = paths.some((p) => p.startsWith('/assets/') && /ort-wasm[^/]*\.wasm$/.test(p));
    const models = await caches.open(MODELS_CACHE);
    const missing: string[] = [];
    for (const asset of getCropOfflineAssets(crop, includeSam)) {
      if (!(await models.match(asset.path, { ignoreVary: true }))) missing.push(asset.path);
    }
    status.missingModels = missing;
    status.ready = status.worker && status.appShell && status.javascript &&
      status.stylesheet && status.wasm && missing.length === 0;
  } catch {
    // Private browsing or disabled CacheStorage can prevent offline persistence.
  }
  return status;
}

/** Compatibility helper used by the existing scanner badge. */
export async function isCropReadyOffline(cropId: CropId): Promise<boolean> {
  if (!OFFLINE_CROPS.some((entry) => entry.id === cropId)) return false;
  return (await getOfflineReadiness(cropId as OfflineCropId)).ready;
}

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('Offline support unavailable:', err));
    navigator.serviceWorker.ready.then((registration) => {
      const urls = collectLoadedAssetUrls();
      registration.active?.postMessage({ type: 'CACHE_LOADED_ASSETS', urls });
    }).catch(() => undefined);
    navigator.storage?.persist?.().catch(() => undefined);
  });
}

function collectLoadedAssetUrls(): string[] {
  const urls = new Set<string>();
  document.querySelectorAll<HTMLScriptElement>('script[src]').forEach((s) => urls.add(s.src));
  document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"],link[rel="modulepreload"]').forEach((l) => urls.add(l.href));
  performance.getEntriesByType('resource').forEach((entry) => urls.add(entry.name));
  return [...urls].filter((value) => {
    try {
      const url = new URL(value, location.origin);
      return url.origin === location.origin && url.pathname.startsWith('/assets/');
    } catch {
      return false;
    }
  });
}

async function ensureServiceWorker(): Promise<void> {
  if (!('serviceWorker' in navigator) || !('caches' in window)) {
    throw new Error('This browser does not support offline app storage.');
  }
  if (!window.isSecureContext) {
    throw new Error('Offline installation needs HTTPS or localhost.');
  }
  await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        navigator.serviceWorker.removeEventListener('controllerchange', onChange);
        reject(new Error('Service worker is installing. Reload the app and try again.'));
      }, 12000);
      const onChange = () => {
        if (!navigator.serviceWorker.controller) return;
        clearTimeout(timer);
        navigator.serviceWorker.removeEventListener('controllerchange', onChange);
        resolve();
      };
      navigator.serviceWorker.addEventListener('controllerchange', onChange);
      onChange();
    });
  }
}

async function cacheLoadedAppAssets(): Promise<void> {
  const urls = collectLoadedAssetUrls();
  const cache = await caches.open(ASSETS_CACHE);
  for (const url of urls) {
    const u = new URL(url);
    if (await cache.match(u.pathname + u.search, { ignoreVary: true })) continue;
    const response = await fetch(url);
    const type = response.headers.get('content-type') || '';
    if (!response.ok || response.status !== 200 || type.includes('text/html')) {
      throw new Error('Unable to cache required app asset: ' + u.pathname);
    }
    await cache.put(u.pathname + u.search, response);
  }
}

async function sha256Hex(data: Uint8Array): Promise<string> {
  const owned = new Uint8Array(data.byteLength);
  owned.set(data);
  const hash = await crypto.subtle.digest('SHA-256', owned.buffer);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function verifyModelBytes(asset: OfflineAsset, data: Uint8Array): Promise<void> {
  if (data.byteLength !== asset.bytes) {
    throw new Error('Unexpected model size for ' + asset.path + ': expected ' +
      asset.bytes + ' bytes, received ' + data.byteLength + '.');
  }
  if (asset.sha256 && await sha256Hex(data) !== asset.sha256) {
    throw new Error('Model SHA-256 mismatch: ' + asset.path);
  }
}

export interface OfflineDownloadProgress {
  file: string;
  loadedBytes: number;
  totalBytes: number;
  percent: number;
}

async function downloadAndVerifyModel(
  asset: OfflineAsset,
  onBytes: (n: number) => void
): Promise<void> {
  const models = await caches.open(MODELS_CACHE);
  const cached = await models.match(asset.path, { ignoreVary: true });
  if (cached) {
    try {
      await verifyModelBytes(asset, new Uint8Array(await cached.arrayBuffer()));
      onBytes(asset.bytes);
      return;
    } catch {
      // An older or incomplete cached response must never count as offline-ready.
      await models.delete(asset.path);
    }
  }
  if (!navigator.onLine) throw new Error('Connect to the internet to download missing AI models.');
  const response = await fetch(asset.path, { cache: 'reload' });
  const type = response.headers.get('content-type') || '';
  if (!response.ok || response.status !== 200 || type.includes('text/html')) {
    throw new Error('Could not download ' + asset.path + ' (HTTP ' + response.status + ').');
  }

  let data: Uint8Array;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        chunks.push(value);
        received += value.byteLength;
        if (received > asset.bytes) throw new Error('Download exceeded expected model size: ' + asset.path);
        onBytes(value.byteLength);
      }
    } finally {
      reader.releaseLock();
    }
    data = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.byteLength; }
  } else {
    data = new Uint8Array(await response.arrayBuffer());
    onBytes(data.byteLength);
  }
  await verifyModelBytes(asset, data);
  await models.put(asset.path, new Response(Uint8Array.from(data).buffer, {
    status: 200, headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(data.byteLength) }
  }));
}

/**
 * Download a crop's classification + YOLO models, warm the on-device WASM runtime,
 * and cache current app assets. MobileSAM is optional, since the scanner's default
 * pipeline doesn't require the extra segmentation downloads.
 */
export async function downloadOfflinePack(
  crop: OfflineCropId,
  includeSam = false,
  onProgress?: (progress: OfflineDownloadProgress) => void
): Promise<OfflineReadiness> {
  await ensureServiceWorker();
  const assets = getCropOfflineAssets(crop, includeSam);
  const totalBytes = getPackSizeBytes(crop, includeSam);
  let completed = 0;
  for (const asset of assets) {
    await downloadAndVerifyModel(asset, (n) => {
      completed += n;
      onProgress?.({
        file: asset.path.split('/').pop() || asset.path,
        loadedBytes: completed,
        totalBytes,
        percent: Math.min(100, Math.round(100 * completed / totalBytes))
      });
    });
  }

  // A successful first ONNX session initialisation also fetches/cache the exact
  // WASM runtime binaries used by the production scanner.
  const { loadInferenceSession } = await import('../services/onnx/modelLoader');
  if (!await loadInferenceSession(YOLO_PATH)) {
    throw new Error('AI runtime could not initialise after model download. Check available device memory.');
  }
  await cacheLoadedAppAssets();
  const result = await getOfflineReadiness(crop, includeSam);
  if (!result.ready) {
    throw new Error('Downloads finished, but offline readiness is incomplete. ' +
      'Check browser storage, reload while online, and retry.');
  }
  return result;
}

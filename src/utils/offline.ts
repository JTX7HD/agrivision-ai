import type { CropId } from '../models/types';
import { SCAN_MODELS, OFFLINE_CROPS, type OfflineCropId } from '../services/pipeline/modelPaths';
import { KNOWN_MODEL_BYTES } from '../services/onnx/downloadProgress';
import { watchForUpdates } from './appUpdate';

/**
 * Offline support helpers. The service worker (public/sw.js) saves the app itself on the first visit.
 * AI models are saved either the first time a crop is scanned, or ahead of time from the
 * "Download for offline" screen (downloadCropForOffline below). Both write the same caches,
 * and isCropReadyOffline checks those caches, so the "Ready offline" badge is always truthful.
 */

/** Must match the cache names in public/sw.js. */
const MODELS_CACHE = 'agrivision-models-v1';
const ASSETS_CACHE = 'agrivision-assets-v3';
/** Tells the service worker to let a download through untouched (the page stores it itself). */
const DOWNLOAD_HEADER = 'x-agrivision-download';

export { OFFLINE_CROPS, type OfflineCropId };

export function registerServiceWorker(): void {
  // Only in production builds: in development the worker would fight with Vite's live reload.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then(watchForUpdates)
      .catch((err) => console.warn('Offline support unavailable:', err));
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

function isOfflineCrop(cropId: CropId): cropId is OfflineCropId {
  return (OFFLINE_CROPS as string[]).includes(cropId);
}

async function hasEngine(): Promise<boolean> {
  const keys = await (await caches.open(ASSETS_CACHE)).keys();
  return keys.some((req) => /ort-wasm[^/]*\.wasm$/.test(new URL(req.url).pathname));
}

/**
 * True only when this crop can genuinely be scanned offline right now:
 * a service worker controls the page AND the crop's models AND the AI runtime are cached.
 */
export async function isCropReadyOffline(cropId: CropId): Promise<boolean> {
  try {
    if (!('caches' in window) || !navigator.serviceWorker?.controller || !isOfflineCrop(cropId)) return false;
    const modelCache = await caches.open(MODELS_CACHE);
    for (const path of SCAN_MODELS[cropId]) {
      if (!(await modelCache.match(path, { ignoreVary: true }))) return false;
    }
    return await hasEngine();
  } catch {
    return false;
  }
}

/** True when this browser can keep files for offline use (needs a production build with the service worker). */
export function offlineSupported(): boolean {
  return import.meta.env.PROD && 'serviceWorker' in navigator && 'caches' in window;
}

/** True once the service worker is in control of this page (offline scanning needs it). */
export function offlineWorkerActive(): boolean {
  return Boolean(navigator.serviceWorker?.controller);
}

/** Size of the AI runtime the app needs for any offline scan (used until the real size is known). */
const ENGINE_BYTES_ESTIMATE = 13_960_000;

const SHARED_MODELS = OFFLINE_CROPS.map((c) => SCAN_MODELS[c] as readonly string[]).reduce((a, b) => a.filter((p) => b.includes(p)));

/** Size of the files only this crop uses (shared files are counted separately, see sharedBytes). */
export function cropOwnBytes(cropId: OfflineCropId): number {
  return SCAN_MODELS[cropId].filter((p) => !SHARED_MODELS.includes(p)).reduce((sum, p) => sum + (KNOWN_MODEL_BYTES[p] ?? 0), 0);
}

/** Files every crop needs (AI runtime + leaf check), downloaded once with the first crop. */
export function sharedBytes(): number {
  return ENGINE_BYTES_ESTIMATE + SHARED_MODELS.reduce((sum, p) => sum + (KNOWN_MODEL_BYTES[p] ?? 0), 0);
}

export interface DownloadProgress {
  loadedBytes: number;
  totalBytes: number;
}

/** This deploy's AI runtime file(s), from the list the build writes (dist/offline-manifest.json). */
async function engineFiles(): Promise<string[]> {
  const res = await fetch('/offline-manifest.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('offline-manifest');
  const data = (await res.json()) as { engine?: unknown };
  const engine = Array.isArray(data.engine) ? data.engine.filter((f): f is string => typeof f === 'string') : [];
  if (engine.length === 0) throw new Error('offline-manifest');
  return engine;
}

/** Download one file and store it, refusing anything that is clearly not the real file. */
async function fetchAndStore(
  url: string,
  cache: Cache,
  expectedBytes: number | null,
  onBytes: (n: number) => void,
  signal: AbortSignal,
): Promise<void> {
  const res = await fetch(url, { cache: 'no-store', headers: { [DOWNLOAD_HEADER]: '1' }, signal });
  const type = res.headers.get('content-type') || '';
  // A missing file can come back as the app's own index.html with status 200.
  if (!res.ok || type.includes('text/html')) throw new Error(`download-failed:${url}`);

  const chunks: Uint8Array[] = [];
  let size = 0;
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
      onBytes(value.byteLength);
    }
  } else {
    const buf = new Uint8Array(await res.arrayBuffer());
    chunks.push(buf);
    size = buf.byteLength;
    onBytes(size);
  }
  if (expectedBytes && Math.abs(size - expectedBytes) > expectedBytes * 0.02) throw new Error(`download-size:${url}`);

  const body = new Blob(chunks as BlobPart[]);
  // Keep only the content type: the body is already decoded, so encoding/length headers would be wrong.
  const contentType = url.endsWith('.wasm') ? 'application/wasm' : type || 'application/octet-stream';
  await cache.put(url, new Response(body, { status: 200, headers: { 'content-type': contentType } }));
}

/**
 * Save everything a crop needs for offline scanning: its models, the shared leaf detector and
 * the AI runtime. Skips files already saved. Throws if offline or a file fails.
 */
export async function downloadCropForOffline(
  cropId: OfflineCropId,
  onProgress: (p: DownloadProgress) => void,
  signal: AbortSignal,
): Promise<void> {
  const modelCache = await caches.open(MODELS_CACHE);
  const assetCache = await caches.open(ASSETS_CACHE);

  const jobs: { url: string; cache: Cache; bytes: number | null }[] = [];
  if (!(await hasEngine())) {
    for (const url of await engineFiles()) jobs.push({ url, cache: assetCache, bytes: null });
  }
  for (const path of SCAN_MODELS[cropId]) {
    if (!(await modelCache.match(path, { ignoreVary: true }))) jobs.push({ url: path, cache: modelCache, bytes: KNOWN_MODEL_BYTES[path] ?? null });
  }

  const totalBytes = jobs.reduce((sum, j) => sum + (j.bytes ?? ENGINE_BYTES_ESTIMATE), 0);
  let loadedBytes = 0;
  let last = 0;
  onProgress({ loadedBytes, totalBytes });
  for (const job of jobs) {
    await fetchAndStore(job.url, job.cache, job.bytes, (n) => {
      loadedBytes += n;
      const now = performance.now();
      if (now - last > 100) {
        last = now;
        onProgress({ loadedBytes: Math.min(loadedBytes, totalBytes), totalBytes });
      }
    }, signal);
  }
  onProgress({ loadedBytes: totalBytes, totalBytes });
  // Ask the browser not to clear saved files when the phone is low on space (it may say no).
  await navigator.storage?.persist?.().catch(() => false);
}

/**
 * Remove a crop's saved models. Files another saved crop still uses (the leaf detector) stay, and the
 * AI runtime is removed only when no crop is left.
 */
export async function removeCropFromOffline(cropId: OfflineCropId): Promise<void> {
  const modelCache = await caches.open(MODELS_CACHE);
  const others = OFFLINE_CROPS.filter((c) => c !== cropId);
  const stillUsed = new Set<string>();
  for (const c of others) {
    if (await isCropReadyOffline(c)) SCAN_MODELS[c].forEach((p) => stillUsed.add(p));
  }
  for (const path of SCAN_MODELS[cropId]) {
    if (!stillUsed.has(path)) await modelCache.delete(path, { ignoreVary: true });
  }
  if (stillUsed.size === 0) {
    const assetCache = await caches.open(ASSETS_CACHE);
    for (const req of await assetCache.keys()) {
      if (new URL(req.url).pathname.endsWith('.wasm')) await assetCache.delete(req);
    }
  }
}

/** Space this site uses on the phone, if the browser reports it. */
export async function storageUsage(): Promise<{ usedBytes: number; quotaBytes: number } | null> {
  try {
    const est = await navigator.storage?.estimate?.();
    if (!est || est.usage === undefined || est.quota === undefined) return null;
    return { usedBytes: est.usage, quotaBytes: est.quota };
  } catch {
    return null;
  }
}

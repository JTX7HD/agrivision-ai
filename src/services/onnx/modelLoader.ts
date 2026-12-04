import { readWithProgress } from './downloadProgress';

const cachedSessions = new Map<string, any>();
const sessionLoadingPromises = new Map<string, Promise<any>>();

/**
 * Resolves candidate URLs to locate ONNX model binaries across various deployment configurations
 * (Vite dev server, Vercel root/subpath, PWA scope, or relative paths).
 */
function getCandidateUrls(modelPath: string): string[] {
  if (modelPath.startsWith('http://') || modelPath.startsWith('https://') || modelPath.startsWith('blob:')) {
    return [modelPath];
  }

  const urls: string[] = [];
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = modelPath.startsWith('/') ? modelPath.slice(1) : modelPath;

  // 1. Path resolved with base URL
  urls.push(`${cleanBase}${cleanPath}`);

  // 2. Absolute root path
  const rootPath = `/${cleanPath}`;
  if (!urls.includes(rootPath)) {
    urls.push(rootPath);
  }

  // 3. Absolute URL with origin (if running in a browser)
  if (typeof window !== 'undefined' && window.location?.origin) {
    const originUrl = `${window.location.origin}/${cleanPath}`;
    if (!urls.includes(originUrl)) {
      urls.push(originUrl);
    }
  }

  // 4. Relative path
  if (!urls.includes(cleanPath)) {
    urls.push(cleanPath);
  }

  return urls;
}

/**
 * Shown when this open tab is running an older build than the server has: its lazily loaded
 * files (like the ONNX runtime) were replaced by a new deploy and now 404. Only a reload helps.
 */
export const APP_UPDATED_MESSAGE = 'AgriVision was just updated. Reload the page, then choose your photo again.';

/** True when a lazy import failed because its file no longer exists on the server (new deploy). */
export function isStaleBuildError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i.test(msg);
}

/**
 * Clears cached ONNX sessions and in-flight promises.
 */
export function clearModelSessionCache(modelPath?: string): void {
  if (modelPath) {
    cachedSessions.delete(modelPath);
    sessionLoadingPromises.delete(modelPath);
  } else {
    cachedSessions.clear();
    sessionLoadingPromises.clear();
  }
}

export async function loadInferenceSession(
  modelPath: string = '/models/tomato_mobilenetv3_v2.onnx'
): Promise<any> {
  if (cachedSessions.has(modelPath)) {
    return cachedSessions.get(modelPath);
  }

  if (sessionLoadingPromises.has(modelPath)) {
    return sessionLoadingPromises.get(modelPath);
  }

  const promise = (async () => {
    try {
      const ort = await import('onnxruntime-web/wasm');
      ort.env.wasm.numThreads = 1;
      // The CPU-only ('wasm') build is bundled by Vite and served from our own origin, so the runtime
      // always matches the installed package version and works without the jsDelivr CDN.

      const candidateUrls = getCandidateUrls(modelPath);
      let modelArrayBuffer: ArrayBuffer | null = null;
      let lastFetchError: string | null = null;

      for (const url of candidateUrls) {
        try {
          const response = await fetch(url);
          const contentType = response.headers.get('content-type') || '';
          if (response.ok && !contentType.includes('text/html')) {
            modelArrayBuffer = await readWithProgress(response, modelPath);
            break;
          } else {
            lastFetchError = `HTTP ${response.status} (Content-Type: ${contentType || 'unknown'}) at ${url}`;
          }
        } catch (fetchErr) {
          lastFetchError = `${fetchErr instanceof Error ? fetchErr.message : String(fetchErr)} at ${url}`;
        }
      }

      if (!modelArrayBuffer) {
        console.warn(
          `ONNX model file '${modelPath}' not found on server. Tried candidates [${candidateUrls.join(', ')}]. Last error: ${lastFetchError}. Ensure the file exists in public/models/.`
        );
        // Evict from promise cache so subsequent retries are not permanently stuck returning null
        sessionLoadingPromises.delete(modelPath);
        return null;
      }

      const session = await ort.InferenceSession.create(modelArrayBuffer, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all'
      });

      cachedSessions.set(modelPath, session);
      return session;
    } catch (error) {
      sessionLoadingPromises.delete(modelPath);
      cachedSessions.delete(modelPath);
      console.warn(`ONNX Session creation warning for ${modelPath}:`, error);
      // Not a missing model: the page is out of date. Say so instead of blaming the model file.
      if (isStaleBuildError(error)) throw new Error(APP_UPDATED_MESSAGE);
      return null;
    }
  })();

  sessionLoadingPromises.set(modelPath, promise);
  return promise;
}


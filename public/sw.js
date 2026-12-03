/*
 * AgriVision AI service worker: lets the app open and analyse photos without internet
 * after the first successful scan.
 *
 * Why the old worker caused blank screens: it served a cached index.html that pointed at
 * build files which no longer existed after a new deploy. This version avoids that:
 *  - Pages (index.html) are ALWAYS fetched from the network first; the cache is only used offline.
 *  - Build files under /assets/ have content hashes in their names, so a cached copy can never be stale.
 *  - AI models are cached on first use. If a model file is ever replaced under the SAME name,
 *    bump MODELS_CACHE below so phones download the new one.
 *  - /api/ requests are never cached.
 */
const SHELL_CACHE = 'agrivision-shell-v3';
const ASSETS_CACHE = 'agrivision-assets-v3';
const MODELS_CACHE = 'agrivision-models-v1';
const KEEP = new Set([SHELL_CACHE, ASSETS_CACHE, MODELS_CACHE]);

const SHELL_FILES = ['/', '/manifest.json', '/favicon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      // Cache each file separately so one missing file doesn't break installation.
      .then((cache) => Promise.all(SHELL_FILES.map((url) => cache.add(url).catch(() => undefined))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function cacheFirst(request, cacheName) {
  return caches.open(cacheName).then((cache) =>
    cache.match(request, { ignoreVary: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        // Only store complete, successful, same-origin responses (never partial 206 or HTML error pages).
        const type = response.headers.get('content-type') || '';
        if (response.status === 200 && response.type === 'basic' && !type.includes('text/html')) {
          cache.put(request, response.clone());
        }
        return response;
      });
    })
  );
}

// The page loads its main JS/CSS before this worker starts controlling it, so those requests never
// pass through 'fetch' below. The page sends us the list of build files it already loaded; cache them
// so the app can open offline after a single visit.
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'CACHE_LOADED_ASSETS' || !Array.isArray(data.urls)) return;
  const urls = data.urls.filter((u) => {
    try {
      const url = new URL(u, self.location.origin);
      return url.origin === self.location.origin && (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/models/'));
    } catch {
      return false;
    }
  });
  event.waitUntil(
    Promise.all(
      urls.map((u) => {
        const cacheName = new URL(u, self.location.origin).pathname.startsWith('/models/') ? MODELS_CACHE : ASSETS_CACHE;
        return caches.open(cacheName).then((cache) =>
          cache.match(u, { ignoreVary: true }).then((hit) => hit || cache.add(u).catch(() => undefined))
        );
      })
    )
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // fonts etc. fall back to system fonts offline
  if (url.pathname.startsWith('/api/')) return;

  // Pages: network first, cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.status === 200) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match('/', { cacheName: SHELL_CACHE, ignoreVary: true }).then((r) => r || Response.error()))
    );
    return;
  }

  // AI models.
  if (url.pathname.startsWith('/models/') && url.pathname.endsWith('.onnx')) {
    event.respondWith(cacheFirst(request, MODELS_CACHE));
    return;
  }

  // Hashed build output (JS, CSS, the AI runtime .wasm).
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request, ASSETS_CACHE));
    return;
  }

  // Other small static files (icons, demo samples): network first, cache as offline fallback.
  if (/\.(png|svg|jpg|jpeg|webp|json)$/.test(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request, { ignoreVary: true }).then((r) => r || Response.error()))
    );
  }
});

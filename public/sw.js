/*
 * LeafSight service worker: lets the app open, and scan downloaded crops, without internet.
 *
 * Why the old worker caused blank screens: it served a cached index.html that pointed at
 * build files which no longer existed after a new deploy. This version avoids that:
 *  - Pages (index.html) are ALWAYS fetched from the network first; the cache is only used offline.
 *  - Build files under /assets/ have content hashes in their names, so a cached copy can never be stale.
 *  - AI models are cached on first use, or all at once from the "Download for offline" screen.
 *    If a model file is ever replaced under the SAME name, bump MODELS_CACHE (here and in
 *    src/utils/offline.ts) so phones download the new one.
 *  - /api/ requests are never cached.
 *
 * BUILD is filled in by the build (offlineManifestPlugin in vite.config.ts) with this deploy's file list:
 * `shell` (JS, CSS, fonts) is saved when the worker installs, so every screen opens offline after one
 * visit. `engine` (the ~14 MB AI runtime) is saved only for people who downloaded a crop for offline use.
 * Because the list changes with each deploy, this file changes too, so phones install the new worker.
 */
const BUILD = /*__OFFLINE_BUILD__*/{ version: 'dev', shell: [], engine: [] }/*__END__*/;

const SHELL_CACHE = 'agrivision-shell-v3';
const ASSETS_CACHE = 'agrivision-assets-v3';
const MODELS_CACHE = 'agrivision-models-v1';
/** Small settings the page shares with this worker (e.g. the update-notification opt-in). */
const SETTINGS_CACHE = 'agrivision-settings-v1';
const KEEP = new Set([SHELL_CACHE, ASSETS_CACHE, MODELS_CACHE, SETTINGS_CACHE]);
/** Must match src/utils/appUpdate.ts. */
const NOTIFY_KEY = '/__agrivision/update-notify';
const PERIODIC_TAG = 'agrivision-update-check';

const SHELL_FILES = [
  '/', '/manifest.json', '/favicon.svg',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png', '/icons/apple-touch-icon.png',
  '/home3d/tomato.webp', '/home3d/chilli.webp', '/home3d/potato.webp', '/home3d/maize.webp', '/home3d/leaf.webp',
  '/home/leaf.webp', '/home/leaf-ai.webp', '/home/leaf3d-s.webp', '/home/leaf-relief.webp', '/home/leaf-data.webp', '/home/leaf-soft.webp',
  '/home/crop-tomato.webp', '/home/crop-potato.webp', '/home/crop-banana.webp', '/home/crop-chilli.webp', '/home/crop-maize.webp',
  '/demo/potato/early-blight-02-outdoor.webp',
  '/samples/tomato_sample.jpg', '/samples/potato_sample.jpg', '/samples/chilli_sample.jpg', '/samples/maize_sample.jpg',
];

/** Requests the "Download for offline" screen makes itself; it stores them, so the worker stays out of the way. */
const DOWNLOAD_HEADER = 'x-agrivision-download';

// Cache each file separately so one missing file doesn't stop the rest.
function addAll(cache, urls) {
  return Promise.all(
    urls.map((url) => cache.match(url, { ignoreVary: true }).then((hit) => hit || cache.add(url).catch(() => undefined)))
  );
}

/** Tell open LeafSight windows how far an update download has got (the app shows it as a progress bar). */
function sendProgress(done, total) {
  self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((windows) => windows.forEach((w) => w.postMessage({ type: 'agrivision-update-progress', done, total })))
    .catch(() => undefined);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // `active` is the previous version: only report progress for an update, not the very first install.
      const isUpdate = Boolean(self.registration.active);
      const shell = await caches.open(SHELL_CACHE);
      const assets = await caches.open(ASSETS_CACHE);
      // Someone who already downloaded crops for offline use keeps that working after an update.
      const keys = await assets.keys();
      const wantEngine = keys.some((req) => new URL(req.url).pathname.endsWith('.wasm'));
      const assetUrls = wantEngine ? [...BUILD.shell, ...BUILD.engine] : BUILD.shell;
      // Only files not saved yet are downloaded, so these are the files the person is waiting for.
      const missing = [];
      for (const url of assetUrls) {
        if (!(await assets.match(url, { ignoreVary: true }))) missing.push(url);
      }
      const total = SHELL_FILES.length + missing.length;
      let done = 0;
      const tick = () => {
        done += 1;
        if (isUpdate) sendProgress(done, total);
      };
      if (isUpdate) sendProgress(0, total);
      await Promise.all([
        ...SHELL_FILES.map((url) => shell.add(url).catch(() => undefined).then(tick)),
        ...missing.map((url) => assets.add(url).catch(() => undefined).then(tick)),
      ]);
      await notifyUpdate();
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !KEEP.has(k)).map((k) => caches.delete(k)));
      // Drop build files from older deploys so storage doesn't grow with every update.
      // (A tab still open on an old deploy gets the "LeafSight was just updated" reload screen.)
      if (BUILD.version !== 'dev') {
        const current = new Set([...BUILD.shell, ...BUILD.engine]);
        const assets = await caches.open(ASSETS_CACHE);
        const cached = await assets.keys();
        await Promise.all(
          cached
            .filter((req) => {
              const p = new URL(req.url).pathname;
              return /\.(js|css|woff2|wasm)$/.test(p) && !current.has(p);
            })
            .map((req) => assets.delete(req))
        );
      }
      await self.clients.claim();
    })()
  );
});

/**
 * Tell the person a new version is out, if they turned update notifications on. Only for updates
 * (not the first install), and only when no LeafSight window is on screen: an open app shows its
 * own "New version available" bar instead. Never lets a notification problem stop the update.
 */
async function notifyUpdate() {
  try {
    if (!self.registration.active) return; // first install, not an update
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const optIn = await (await caches.open(SETTINGS_CACHE)).match(NOTIFY_KEY);
    if (!optIn) return;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.some((w) => w.visibilityState === 'visible')) return;
    const text = await optIn.json().catch(() => ({}));
    await self.registration.showNotification(text.title || 'LeafSight update available', {
      body: text.body || 'A new version is ready. Open LeafSight to start using it.',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: 'agrivision-update', // a newer update replaces an older notification instead of stacking
    });
  } catch {
    // ignore
  }
}

// Tapping the notification opens LeafSight (or brings an open one forward and reloads it).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const win = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (win) {
        await win.focus();
        await win.navigate(win.url).catch(() => undefined);
        return;
      }
      await self.clients.openWindow('/');
    })()
  );
});

// Installed apps on some Android browsers get an occasional background check; use it to look for updates.
self.addEventListener('periodicsync', (event) => {
  if (event.tag === PERIODIC_TAG) event.waitUntil(self.registration.update().catch(() => undefined));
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
// too (this also covers report images, which are not in BUILD.shell).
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
        return caches.open(cacheName).then((cache) => addAll(cache, [u]));
      })
    )
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.headers.get(DOWNLOAD_HEADER)) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname === '/offline-manifest.json') return; // always this deploy's list, straight from the network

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

  // Hashed build output (JS, CSS, fonts, the AI runtime .wasm).
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request, ASSETS_CACHE));
    return;
  }

  // Other small static files (icons, home page images, demo samples): network first, cache as offline fallback.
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

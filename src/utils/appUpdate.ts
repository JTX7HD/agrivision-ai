import { useSyncExternalStore } from 'react';

/**
 * Notices when a new deploy's service worker takes over an open tab, so the app can offer a reload.
 *
 * Each deploy changes /sw.js. The browser checks it whenever the app is opened online; for tabs left
 * open for a long time we also check every 30 minutes, when the tab comes back into view, and when
 * the phone comes back online. The new worker activates straight away (skipWaiting + clients.claim
 * in public/sw.js), which fires `controllerchange` here. The very first install also fires it, so
 * that one is ignored: nothing was running before it.
 */
const CHECK_EVERY_MS = 30 * 60 * 1000;
const MIN_GAP_MS = 5 * 60 * 1000;

let updateReady = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function watchForUpdates(reg: ServiceWorkerRegistration): void {
  let hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !updateReady) {
      updateReady = true;
      emit();
    }
    hadController = true;
  });

  let lastCheck = Date.now();
  const check = () => {
    lastCheck = Date.now();
    reg.update().catch(() => undefined); // offline or server unreachable: try again later
  };
  window.setInterval(check, CHECK_EVERY_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastCheck > MIN_GAP_MS) check();
  });
  window.addEventListener('online', check);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True once a newer version of the app has taken over this tab and a reload will show it. */
export function useUpdateReady(): boolean {
  return useSyncExternalStore(subscribe, () => updateReady, () => false);
}

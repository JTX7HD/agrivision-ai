import { useSyncExternalStore } from 'react';

/**
 * App updates: noticing a new deploy, checking for one on demand, and (if the person opts in)
 * a phone notification when one arrives.
 *
 * Each deploy changes /sw.js. The browser checks it whenever the app is opened online; for apps left
 * open for a long time we also check every 30 minutes, when the app comes back into view, and when the
 * phone comes back online. The new worker activates straight away (skipWaiting + clients.claim in
 * public/sw.js), which fires `controllerchange` here. The very first install also fires it, so that
 * one is ignored: nothing was running before it.
 *
 * Notifications come from the service worker (public/sw.js) when a new version installs while no
 * AgriVision window is on screen (the in-app bar covers that case). There is no push server, so a phone
 * only learns about an update when it checks: while the app is open or in the background, or, for
 * installed apps on Android, during the occasional background check the browser allows (periodic sync).
 */
const CHECK_EVERY_MS = 30 * 60 * 1000;
const MIN_GAP_MS = 5 * 60 * 1000;
const CHECK_TIMEOUT_MS = 60 * 1000;

/** Must match public/sw.js. */
const SETTINGS_CACHE = 'agrivision-settings-v1';
const NOTIFY_KEY = '/__agrivision/update-notify';
const PERIODIC_TAG = 'agrivision-update-check';

/** The commit this build was made from (set in vite.config.ts). */
export const APP_VERSION: string = import.meta.env.VITE_APP_COMMIT || 'dev';

let registration: ServiceWorkerRegistration | null = null;
let updateReady = false;
/** How far the download of a newer version has got; null when none is being downloaded. */
export interface UpdateProgress { done: number; total: number; percent: number }
let updateProgress: UpdateProgress | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function markUpdateReady() {
  if (updateReady) return;
  updateReady = true;
  updateProgress = null;
  emit();
}

/** The worker reports each saved file while an update installs (see sendProgress in public/sw.js). */
let progressTimer: number | undefined;
function onWorkerMessage(event: MessageEvent) {
  const data = event.data as { type?: string; done?: number; total?: number } | null;
  if (!data || data.type !== 'agrivision-update-progress' || updateReady) return;
  const total = Math.max(1, Number(data.total) || 1);
  const done = Math.min(total, Math.max(0, Number(data.done) || 0));
  updateProgress = { done, total, percent: Math.round((done / total) * 100) };
  // If the worker stops reporting (install failed, connection lost), do not leave the bar on screen.
  window.clearTimeout(progressTimer);
  progressTimer = window.setTimeout(() => {
    updateProgress = null;
    emit();
  }, 45_000);
  emit();
}

export function watchForUpdates(reg: ServiceWorkerRegistration): void {
  registration = reg;
  let hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('message', onWorkerMessage);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) markUpdateReady();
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

/** Progress of an update that is downloading right now, or null. Drives the update progress bar. */
export function useUpdateProgress(): UpdateProgress | null {
  return useSyncExternalStore(subscribe, () => updateProgress, () => null);
}

export type UpdateCheckResult = 'available' | 'up-to-date' | 'offline' | 'unsupported';

/** Wait until a newly found worker is active (or gives up), so "Update now" really loads it. */
function waitForActivation(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve) => {
    if (worker.state === 'activated' || worker.state === 'redundant') return resolve();
    const timer = window.setTimeout(resolve, CHECK_TIMEOUT_MS);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        window.clearTimeout(timer);
        resolve();
      }
    });
  });
}

/** Ask the server right now whether a newer version is out. */
export async function checkForUpdates(): Promise<UpdateCheckResult> {
  if (updateReady) return 'available';
  const reg = registration ?? (await navigator.serviceWorker?.getRegistration().catch(() => undefined)) ?? null;
  if (!import.meta.env.PROD || !reg) return 'unsupported';
  if (!navigator.onLine) return 'offline';

  // Listen before asking: with skipWaiting the new worker can install before update() returns.
  let found: ServiceWorker | null = null;
  const onFound = () => { found = reg.installing; };
  reg.addEventListener('updatefound', onFound);
  try {
    await reg.update();
  } catch {
    return 'offline';
  } finally {
    reg.removeEventListener('updatefound', onFound);
  }
  const worker: ServiceWorker | null = found ?? reg.installing ?? reg.waiting;
  if (!worker) return updateReady ? 'available' : 'up-to-date';
  await waitForActivation(worker);
  if (worker.state === 'redundant') { // install failed; the old version keeps running
    updateProgress = null;
    emit();
    return 'up-to-date';
  }
  markUpdateReady();
  return 'available';
}

/* ---------------------------------------------------------
   Update notifications (opt-in)
--------------------------------------------------------- */
export type NotifySupport = 'supported' | 'needs-install' | 'unsupported';

export function updateNotifySupport(): NotifySupport {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !('caches' in window)) return 'unsupported';
  if (typeof Notification === 'undefined') {
    // iPhone/iPad: notifications only exist for apps added to the Home Screen (iOS 16.4+).
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    return ios ? 'needs-install' : 'unsupported';
  }
  return 'supported';
}

export async function isUpdateNotifyOn(): Promise<boolean> {
  try {
    if (updateNotifySupport() !== 'supported' || Notification.permission !== 'granted') return false;
    return Boolean(await (await caches.open(SETTINGS_CACHE)).match(NOTIFY_KEY));
  } catch {
    return false;
  }
}

type PeriodicSyncReg = ServiceWorkerRegistration & {
  periodicSync?: { register: (tag: string, opts: { minInterval: number }) => Promise<void>; unregister: (tag: string) => Promise<void> };
};

/** Ask the browser to check for updates now and then even while the app is closed (installed Chrome apps). */
async function setBackgroundChecks(on: boolean): Promise<void> {
  try {
    const reg = (registration ?? (await navigator.serviceWorker.ready)) as PeriodicSyncReg;
    if (!reg.periodicSync) return;
    if (!on) return void (await reg.periodicSync.unregister(PERIODIC_TAG));
    const status = await navigator.permissions.query({ name: 'periodic-background-sync' as PermissionName });
    if (status.state === 'granted') await reg.periodicSync.register(PERIODIC_TAG, { minInterval: 12 * 60 * 60 * 1000 });
  } catch {
    // Not available in this browser; updates are still found whenever the app is opened.
  }
}

/**
 * Turn update notifications on or off. Must be called from a tap (the browser only shows the
 * permission prompt then). `text` is the notification wording in the person's language; the
 * service worker cannot read the app's language setting, so it is stored alongside the choice.
 */
export async function setUpdateNotify(on: boolean, text: { title: string; body: string }): Promise<'on' | 'off' | 'denied'> {
  const cache = await caches.open(SETTINGS_CACHE);
  if (!on) {
    await cache.delete(NOTIFY_KEY);
    await setBackgroundChecks(false);
    return 'off';
  }
  const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  await cache.put(NOTIFY_KEY, new Response(JSON.stringify(text), { headers: { 'content-type': 'application/json' } }));
  await setBackgroundChecks(true);
  return 'on';
}

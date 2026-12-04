import { useSyncExternalStore } from 'react';

/**
 * "Install app" support. Chrome and Edge on Android/desktop fire `beforeinstallprompt` once the app
 * qualifies; we keep that event so a button can open the install dialog later. It can fire before
 * React renders, so this module starts listening as soon as it is imported (from main.tsx).
 * Safari on iPhone has no such event: people add the app from the Share menu instead.
 */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallState =
  | { kind: 'installed' }
  | { kind: 'available' }
  | { kind: 'ios' }
  | { kind: 'unavailable' };

let deferred: BeforeInstallPromptEvent | null = null;
let justInstalled = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // show our own button instead of the browser's mini bar
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    justInstalled = true;
    emit();
  });
  window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', emit);
}

function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIOS(): boolean {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac with a touch screen.
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

let cached: InstallState = { kind: 'unavailable' };
function snapshot(): InstallState {
  const kind: InstallState['kind'] = isStandalone() || justInstalled ? 'installed' : deferred ? 'available' : isIOS() ? 'ios' : 'unavailable';
  if (cached.kind !== kind) cached = { kind } as InstallState;
  return cached;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, snapshot, () => cached);
}

/** Open the browser's install dialog. Returns true if the person accepted. */
export async function promptInstall(): Promise<boolean> {
  const e = deferred;
  if (!e) return false;
  deferred = null;
  emit();
  await e.prompt();
  const { outcome } = await e.userChoice;
  return outcome === 'accepted';
}

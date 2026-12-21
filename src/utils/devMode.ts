import { useEffect, useRef, useState } from 'react';

/**
 * Developer mode: shows researcher-only tools (the model training console) on this device.
 * Turned on or off by pressing and holding the version number for 3 seconds.
 *
 * This only hides the tools from farmers. It is not a lock: anyone who knows the gesture can turn it
 * on. Actions that change anything on the server must be protected on the server.
 */
const KEY = 'agrivision_dev_mode';
const EVENT = 'agrivision-dev-mode';

export function isDevMode(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

function setDevMode(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // storage blocked: nothing to remember
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useDevMode(): boolean {
  const [on, setOn] = useState(isDevMode);
  useEffect(() => {
    const update = () => setOn(isDevMode());
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', update);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener('storage', update);
    };
  }, []);
  return on;
}

/** Pointer handlers for the version number: hold 3 s to switch developer mode on or off. */
export function useDevModeHold() {
  const timer = useRef<number | null>(null);
  const cancel = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    onPointerDown: () => {
      cancel();
      timer.current = window.setTimeout(() => {
        timer.current = null;
        const next = !isDevMode();
        setDevMode(next);
        window.alert(next ? 'Developer mode on: the training console is on the dashboard.' : 'Developer mode off.');
      }, 3000);
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
  };
}

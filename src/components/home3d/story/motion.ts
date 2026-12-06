/**
 * Shared, non-component helpers for the home story.
 */
import { createContext } from 'react';

export type AnchorKind = 'tomato' | 'chilli' | 'potato' | 'maize' | 'leaf';
export const ALL_KINDS: AnchorKind[] = ['tomato', 'chilli', 'potato', 'maize', 'leaf'];

/** true while still renders should be visible (static tier, or 3D not ready yet). */
export const StillsVisible = createContext(true);

/** Set a transform on an element, unless the reader prefers reduced motion. */
let reducedQuery: MediaQueryList | null = null;
export function reducedMotion() {
  reducedQuery ??= window.matchMedia('(prefers-reduced-motion: reduce)');
  return reducedQuery.matches;
}

export function move(el: HTMLElement | null, x: number, y: number, s = 1, extra = '') {
  if (!el) return;
  if (reducedMotion()) { el.style.transform = ''; return; }
  el.style.transform = `translate3d(${x.toFixed(2)}vw, ${y.toFixed(2)}vh, 0) scale(${s.toFixed(3)}) ${extra}`;
}

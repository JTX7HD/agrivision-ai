/**
 * Tiny scroll-timeline engine for the home story.
 *
 * Each pinned chapter is a tall <section> with a sticky, viewport-high stage inside. One
 * passive scroll listener (batched with requestAnimationFrame) works out how far through
 * each chapter the reader is (0 → 1) and writes it straight onto the DOM:
 *
 *  - `--p` on the chapter: continuous progress, for CSS `calc()` transforms.
 *  - `.on` on any `[data-at="a,b"]` element while a ≤ p < b, plus `--t` (0 → 1 inside that
 *    range) for elements that animate continuously within their beat.
 *
 * No React state is touched per frame, so nothing re-renders while scrolling, and because
 * everything is a pure function of scroll position the story plays identically forwards,
 * backwards, after a refresh or a Back navigation. Native scrolling is never hijacked.
 */
import { useEffect, type RefObject } from 'react';

interface Beat { el: HTMLElement; a: number; b: number; on: boolean; continuous: boolean }
interface Entry { el: HTMLElement; beats: Beat[]; onProgress?: (p: number) => void; last: number }

const entries = new Set<Entry>();
let queued = false;
let bound = false;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function collectBeats(el: HTMLElement): Beat[] {
  return Array.from(el.querySelectorAll<HTMLElement>('[data-at]')).map((b) => {
    const [a, z] = (b.dataset.at || '0,1').split(',').map(Number);
    return { el: b, a, b: z, on: b.classList.contains('on'), continuous: b.hasAttribute('data-continuous') };
  });
}

function measure(entry: Entry) {
  const r = entry.el.getBoundingClientRect();
  const span = r.height - window.innerHeight;
  const p = span > 1 ? clamp01(-r.top / span) : r.top <= 0 ? 1 : 0;
  if (Math.abs(p - entry.last) < 0.0005 && entry.last >= 0) return;
  entry.last = p;
  entry.el.style.setProperty('--p', p.toFixed(4));
  for (const beat of entry.beats) {
    const on = p >= beat.a && (p < beat.b || (beat.b >= 1 && p >= 1));
    if (on !== beat.on) {
      beat.on = on;
      beat.el.classList.toggle('on', on);
    }
    if (beat.continuous) {
      beat.el.style.setProperty('--t', clamp01((p - beat.a) / Math.max(0.001, beat.b - beat.a)).toFixed(4));
    }
  }
  entry.onProgress?.(p);
}

function flush() {
  queued = false;
  entries.forEach(measure);
}

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(flush);
}

function bind() {
  if (bound) return;
  bound = true;
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', () => {
    entries.forEach((e) => { e.beats = collectBeats(e.el); e.last = -1; });
    schedule();
  }, { passive: true });
}

/**
 * Register a chapter. `onProgress` runs inside the animation frame with the latest progress;
 * use it for values CSS can't express (e.g. a 3D anchor's data attributes).
 */
export function useChapterProgress(ref: RefObject<HTMLElement | null>, onProgress?: (p: number) => void, deps: unknown[] = []) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    bind();
    const entry: Entry = { el, beats: collectBeats(el), onProgress, last: -1 };
    entries.add(entry);
    measure(entry); // synchronous first pass so a refresh lands on the right frame
    // Text changes (language switch) can add or replace beat elements.
    const mo = new MutationObserver(() => { entry.beats = collectBeats(el); entry.last = -1; schedule(); });
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      entries.delete(entry);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, ...deps]);
}

/** Smooth 0→1 ramp of `p` between a and b (for onProgress handlers). */
export function ramp(p: number, a: number, b: number) {
  const x = clamp01((p - a) / (b - a));
  return x * x * (3 - 2 * x);
}

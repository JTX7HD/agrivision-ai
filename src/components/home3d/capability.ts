/**
 * Decides how much of the 3D home experience a device gets. Kept free of three.js imports so
 * low-end phones never download the 3D chunk at all.
 *
 *  high   – desktop-class: full detail, antialiasing, leaves, DPR up to 1.75
 *  mid    – capable phones/tablets and modest laptops: lighter meshes, DPR ≤ 1.25
 *  static – reduced motion, Data Saver, no WebGL2, low memory/cores: still renders of the same models
 *
 * URL overrides for testing: ?no3d=1 forces static, ?3d=high|mid forces a tier.
 */
import { useEffect, useState } from 'react';

export type RenderTier = 'high' | 'mid' | 'static';

type NavigatorHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
};

function hasWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function detectRenderTier(): RenderTier {
  if (typeof window === 'undefined') return 'static';
  const params = new URLSearchParams(window.location.search);
  if (params.get('no3d') === '1') return 'static';
  const forced = params.get('3d');
  if (forced === 'high' || forced === 'mid') return hasWebGL2() ? forced : 'static';

  if (prefersReducedMotion()) return 'static';
  const nav = navigator as NavigatorHints;
  if (nav.connection?.saveData) return 'static';
  if (nav.connection?.effectiveType && /(^|-)2g$/.test(nav.connection.effectiveType)) return 'static';
  if (!hasWebGL2()) return 'static';

  const memory = nav.deviceMemory ?? 4;
  const cores = nav.hardwareConcurrency ?? 4;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = window.innerWidth < 768;

  if (memory <= 2) return 'static';
  if (coarse || small) return cores <= 4 ? 'static' : 'mid';
  if (cores <= 4 || memory < 4) return 'mid';
  return 'high';
}

/** Tier for this visit; switches to static if the user turns on reduced motion mid-session. */
export function useRenderTier(): RenderTier {
  const [tier, setTier] = useState<RenderTier>(() => detectRenderTier());
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setTier(detectRenderTier());
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return tier;
}

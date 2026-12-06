import { useEffect, useRef } from 'react';
import { createLeafScene } from './scene/leafScene';

/**
 * The 3D canvas. Loaded lazily (see HomeExperience) so three.js never blocks first paint.
 * The canvas is created inside the effect so React StrictMode's mount/unmount/mount cycle never
 * reuses a canvas whose WebGL context was already released.
 */
export default function LeafScene({ getIndex, onReady, onFail }: { getIndex: () => number; onReady: () => void; onFail: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.id = 'gl';
    canvas.setAttribute('aria-hidden', 'true');
    wrap.current?.appendChild(canvas);
    const scene = createLeafScene({
      canvas,
      getIndex,
      reduceMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    });
    if (!scene) {
      canvas.remove();
      onFail();
      return;
    }
    onReady();
    return () => {
      scene.dispose();
      canvas.remove();
    };
    // The callbacks are stable for the life of the page; the scene must be created once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={wrap} />;
}

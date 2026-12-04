/**
 * Lazy-loaded wrapper around the WebGL stage. This file (and three.js) is only fetched on
 * devices that get the 3D tier; everything else sees the still renders.
 *
 * A fresh <canvas> is created for every mount: disposing a stage force-releases its GPU
 * context, and a released context can't be reused by the next mount (React StrictMode
 * mounts effects twice in development).
 */
import { useEffect, useRef } from 'react';
import { ProduceStage, type StageTier } from './three/stage';

export default function ProduceCanvas({
  tier,
  onReady,
  onFail,
}: {
  tier: StageTier;
  onReady: () => void;
  onFail: (reason: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const cbs = useRef({ onReady, onFail });
  cbs.current = { onReady, onFail };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);
    let stage: ProduceStage | null = null;
    try {
      stage = new ProduceStage({
        canvas,
        tier,
        onReady: () => cbs.current.onReady(),
        onFail: (r) => cbs.current.onFail(r),
      });
      stage.start();
    } catch (err) {
      console.warn('3D scene unavailable, showing still images instead.', err);
      cbs.current.onFail('init-error');
    }
    return () => {
      stage?.dispose();
      canvas.remove();
    };
  }, [tier]);

  return <div ref={hostRef} aria-hidden="true" className="fixed inset-0 pointer-events-none z-30" />;
}

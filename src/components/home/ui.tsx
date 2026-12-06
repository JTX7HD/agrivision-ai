import { useEffect, useRef, useState, type ElementType, type ReactNode } from 'react';

/** Heading whose words slide up one by one when its card is revealed. */
export function Split({ as: Tag = 'h2', text }: { as?: ElementType; text: string }) {
  return (
    <Tag className="split" aria-label={text}>
      {text.split(/\s+/).map((w, i, all) => (
        <span key={i}>
          <span className="w" aria-hidden="true">
            <span style={{ transitionDelay: `${120 + i * 55}ms` }}>{w}</span>
          </span>
          {i < all.length - 1 ? ' ' : null}
        </span>
      ))}
    </Tag>
  );
}

/** Card that fades in when scrolled into view. `hold` cards wait for the intro (`released`) instead. */
export function Reveal({ className = '', hold = false, released = false, children }: { className?: string; hold?: boolean; released?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (hold) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) {
        setSeen(true);
        io.disconnect();
      }
    }, { threshold: .15 });
    io.observe(el);
    return () => io.disconnect();
  }, [hold]);
  const on = hold ? released : seen;
  return (
    <div ref={ref} className={`card reveal ${on ? 'in' : ''} ${className}`.trim()}>
      {children}
    </div>
  );
}

/** Number that counts up from 0 once it scrolls into view. */
export function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [v, setV] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      if (reduce) { setV(to); return; }
      const t0 = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / 1600);
        setV(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, { threshold: .15 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to]);
  return <span ref={ref}>{v}</span>;
}

export const LEAF_ICON = (size: number) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="var(--acc)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
    <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
  </svg>
);

/**
 * Building blocks for the home story: pinned chapters, 3D anchors, the CSS phone and buttons.
 */
import React, { useContext, useRef } from 'react';
import { cn } from '../../ui/styles';
import { useChapterProgress } from './scroll';

import { ALL_KINDS, StillsVisible, type AnchorKind } from './motion';

const STILL_DELAY: Record<AnchorKind, string> = { tomato: '0s', chilli: '-2.4s', potato: '-4.1s', maize: '-3.2s', leaf: '-1.3s' };

/**
 * An empty slot the 3D object eases into. The stage reads data-fill / data-yaw / data-pitch /
 * data-spots from the element every frame, so chapters can animate them while pinned.
 * When 3D is off, the slot shows a still render of the same model instead.
 */
export function Anchor({
  kind, className, style, fill = 0.9, ghost = false, yaw = 0, pitch = 0, spots = 0, anchorRef, eager = false,
}: {
  kind: AnchorKind; className?: string; style?: React.CSSProperties; fill?: number; ghost?: boolean;
  yaw?: number; pitch?: number; spots?: number; anchorRef?: React.Ref<HTMLDivElement>; eager?: boolean;
}) {
  const showStill = useContext(StillsVisible);
  const img = (src: string, extra?: React.CSSProperties) => (
    <img
      src={src}
      alt=""
      draggable={false}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      className={cn(
        'absolute max-w-none object-contain transition-opacity duration-700 select-none',
        showStill ? 'still-float' : 'opacity-0',
      )}
      style={{ width: `${fill * 100}%`, height: `${fill * 100}%`, animationDelay: STILL_DELAY[kind], ...extra }}
    />
  );
  return (
    <div
      ref={anchorRef}
      data-produce-anchor={kind}
      data-fill={fill}
      data-ghost={ghost ? 'true' : undefined}
      data-yaw={yaw}
      data-pitch={pitch}
      data-spots={spots}
      aria-hidden="true"
      className={cn('absolute pointer-events-none flex items-center justify-center', className)}
      style={{ ['--spots' as string]: spots, ...style }}
    >
      {!ghost && kind !== 'leaf' && img(`/home3d/${kind}.webp`, showStill ? undefined : { opacity: 0 })}
      {!ghost && kind === 'leaf' && (
        <>
          {img('/home3d/leaf.webp', showStill ? undefined : { opacity: 0 })}
          {img('/home3d/leaf-spots.webp', { opacity: showStill ? 'var(--spots)' : 0, transition: 'none' })}
        </>
      )}
    </div>
  );
}

/** Ghost anchors: where objects not featured in a chapter shrink away to. */
export function Ghosts({ except = [], at = {} }: { except?: AnchorKind[]; at?: Partial<Record<AnchorKind, string>> }) {
  const pos: Record<AnchorKind, string> = {
    tomato: 'left-[6%] top-[18%]',
    chilli: 'right-[6%] top-[14%]',
    potato: 'right-[10%] bottom-[12%]',
    maize: 'right-[24%] bottom-[7%]',
    leaf: 'left-[50%] top-[40%]',
    ...at,
  };
  return (
    <>
      {ALL_KINDS.filter((k) => !except.includes(k)).map((k) => (
        <Anchor key={k} kind={k} ghost className={cn('w-[8%] h-[8%]', pos[k])} />
      ))}
    </>
  );
}

/**
 * A pinned chapter: a tall section with three sticky layers that stay on screen together.
 * `bg` paints below the 3D canvas, `visual` (cards, phones, anchors) sits just below it,
 * and `children` (text and buttons) sits above it.
 */
export function Chapter({
  id, len, lenM, className, label, bg, visual, children, onProgress,
}: {
  id: string; len: number; lenM?: number; className?: string; label: string;
  bg?: React.ReactNode; visual?: React.ReactNode; children: React.ReactNode;
  onProgress?: (p: number) => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const cb = useRef(onProgress);
  cb.current = onProgress;
  useChapterProgress(ref, (p) => cb.current?.(p));
  return (
    <section
      ref={ref}
      id={id}
      aria-label={label}
      className={cn('chapter relative', className)}
      style={{ ['--len' as string]: len, ['--len-m' as string]: lenM ?? len }}
    >
      <div className="chapter-layer z-10" aria-hidden="true">{bg}</div>
      <div className="chapter-layer z-20">{visual}</div>
      <div className="chapter-layer chapter-text z-40">{children}</div>
    </section>
  );
}

export function Eyebrow({ children, tone = 'light', className }: { children: React.ReactNode; tone?: 'dark' | 'light'; className?: string }) {
  return (
    <p className={cn('inline-flex items-center gap-2 text-[11px] sm:text-[11.5px] font-semibold uppercase tracking-[0.2em]', tone === 'light' ? 'text-lime' : 'text-brand', className)}>
      <span className={cn('h-px w-6', tone === 'light' ? 'bg-lime/70' : 'bg-brand/60')} />
      {children}
    </p>
  );
}

/** Button that leans gently towards a fine pointer. Plain button on touch / reduced motion. */
export function MagneticButton({
  children, onClick, variant = 'light', className, size = 'lg',
}: { children: React.ReactNode; onClick: () => void; variant?: 'light' | 'dark' | 'outline-light' | 'outline-dark'; className?: string; size?: 'lg' | 'md' }) {
  const ref = useRef<HTMLButtonElement>(null);
  const move = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = el.getBoundingClientRect();
    el.style.transform = `translate(${((e.clientX - (r.left + r.width / 2)) / r.width) * 10}px, ${((e.clientY - (r.top + r.height / 2)) / r.height) * 8}px)`;
  };
  const leave = () => { if (ref.current) ref.current.style.transform = ''; };
  const styles = {
    light: 'bg-ivory text-forest hover:bg-white shadow-[0_10px_30px_-10px_rgb(0_0_0/0.5)]',
    dark: 'bg-forest text-ivory hover:bg-forest-2 shadow-[0_12px_30px_-12px_rgb(15_43_29/0.7)]',
    'outline-light': 'border border-ivory/30 text-ivory hover:bg-ivory/10',
    'outline-dark': 'border border-forest/25 text-forest hover:bg-forest/5',
  }[variant];
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      onPointerMove={move}
      onPointerLeave={leave}
      className={cn(
        'magnetic inline-flex items-center justify-center gap-2.5 rounded-full font-semibold whitespace-nowrap select-none active:scale-[0.97]',
        size === 'lg' ? 'h-13 px-6 text-[15px]' : 'h-11 px-5 text-[14px]',
        styles,
        className,
      )}
    >
      {children}
    </button>
  );
}

/** A CSS phone frame. Rotation is applied by the chapter (style), not here. */
export function Phone({
  children, className, style, phoneRef, dark = false,
}: { children: React.ReactNode; className?: string; style?: React.CSSProperties; phoneRef?: React.Ref<HTMLDivElement>; dark?: boolean }) {
  return (
    <div
      ref={phoneRef}
      className={cn('phone-3d relative aspect-[9/18.6] rounded-[2.6rem] bg-[#0b0f0c] p-[9px] ring-1 ring-white/10 shadow-[0_50px_90px_-40px_rgb(0_0_0/0.75)]', className)}
      style={style}
    >
      {/* container-type lets the screen's text use cqw units, so it scales with the phone, not the window. */}
      <div className={cn('relative h-full w-full rounded-[2.1rem] overflow-hidden [container-type:inline-size]', dark ? 'bg-[#0f1a13]' : 'bg-[linear-gradient(180deg,#f7f3e9,#ece5d3)]')}>
        <div className="absolute top-2 left-1/2 -translate-x-1/2 w-[34%] h-[3.2%] rounded-full bg-[#0b0f0c] z-10" />
        {children}
      </div>
    </div>
  );
}

/** Small label used on every visual that is not a real, live output. */
export function IllustrationTag({ children, tone = 'dark', className }: { children: React.ReactNode; tone?: 'dark' | 'light'; className?: string }) {
  return (
    <span className={cn(
      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] sm:text-[10.5px] font-medium uppercase tracking-[0.12em]',
      tone === 'dark' ? 'bg-forest/8 text-forest/70' : 'bg-ivory/10 text-ivory/70',
      className,
    )}>
      {children}
    </span>
  );
}


/**
 * Cinematic home page. The produce (tomato, chilli, potato) is the brand's visual signature:
 * on capable devices it is real-time 3D drawn by a single lazily-loaded WebGL canvas that
 * travels between "anchor" slots in each section; on everything else the same slots show
 * still renders of those same procedural models.
 *
 * Everything here is marketing/storytelling. Scanner, chat and diary visuals are labelled as
 * illustrations and never show model outputs or performance numbers.
 */
import React, { Suspense, type ComponentType, createContext, lazy, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  ArrowRight, Camera, ChevronDown, Cpu, Download, ExternalLink, FileText, Languages, Leaf, MessageSquare, ShieldCheck, Sprout, WifiOff,
} from 'lucide-react';
import type { CropId } from '../../models/types';
import { CROPS_DATA } from '../../data/cropsData';
import { useTranslation } from '../../i18n/i18nContext';
import type { TranslationDictionary } from '../../i18n/types';
import { cn } from '../ui/styles';
import { getHomeCopy, type HomeCopy } from './copy';
import { useRenderTier, type RenderTier } from './capability';

type ProduceKind = 'tomato' | 'chilli' | 'potato';
type View = 'scan' | 'agrichat' | 'diary';

/* ---------------------------------------------------------
   3D canvas (lazy). If the chunk can't load (e.g. first visit
   offline), render nothing and keep the still images.
--------------------------------------------------------- */
type CanvasProps = { tier: 'high' | 'mid'; onReady: () => void; onFail: (reason: string) => void };

function CanvasUnavailable({ onFail }: CanvasProps) {
  useEffect(() => onFail('chunk-load'), [onFail]);
  return null;
}

const ProduceCanvas = lazy<ComponentType<CanvasProps>>(() =>
  import('./ProduceCanvas').catch(() => ({ default: CanvasUnavailable })),
);

class CanvasBoundary extends React.Component<{ onFail: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** true while still renders should be visible (static tier, or 3D not ready yet). */
const StillsVisible = createContext(true);

const STILL = (kind: ProduceKind) => `/home3d/${kind}.webp`;
const STILL_DELAY: Record<ProduceKind, string> = { tomato: '0s', chilli: '-2.4s', potato: '-4.1s' };

function ProduceAnchor({
  kind, className, fill = 0.9, ghost = false, yaw = 0, eager = false,
}: { kind: ProduceKind; className?: string; fill?: number; ghost?: boolean; yaw?: number; eager?: boolean }) {
  const showStill = useContext(StillsVisible);
  return (
    <div
      data-produce-anchor={kind}
      data-fill={fill}
      data-ghost={ghost ? 'true' : undefined}
      data-yaw={yaw}
      aria-hidden="true"
      className={cn('pointer-events-none flex items-center justify-center', className)}
    >
      {!ghost && (
        <img
          src={STILL(kind)}
          alt=""
          draggable={false}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className={cn(
            'max-w-none aspect-square object-contain transition-opacity duration-700 select-none',
            showStill ? 'opacity-100 still-float' : 'opacity-0',
          )}
          style={{ width: `${fill * 100}%`, height: 'auto', maxHeight: `${fill * 100}%`, animationDelay: STILL_DELAY[kind] }}
        />
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   Micro-interactions
--------------------------------------------------------- */
function Reveal({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) { setShown(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={cn('reveal', shown && 'is-in', className)} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

/** Button that leans gently towards a fine pointer. Plain button on touch / reduced motion. */
function MagneticButton({
  children, onClick, variant = 'light', className, ariaLabel,
}: { children: React.ReactNode; onClick: () => void; variant?: 'light' | 'dark' | 'outline-light' | 'outline-dark'; className?: string; ariaLabel?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const move = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = el.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
    const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
    el.style.transform = `translate(${dx * 10}px, ${dy * 8}px)`;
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
      aria-label={ariaLabel}
      className={cn(
        'magnetic inline-flex items-center justify-center gap-2.5 h-13 px-6 rounded-full text-[15px] font-semibold whitespace-nowrap select-none active:scale-[0.97]',
        styles,
        className,
      )}
    >
      {children}
    </button>
  );
}

function Eyebrow({ children, tone = 'dark' }: { children: React.ReactNode; tone?: 'dark' | 'light' }) {
  return (
    <p className={cn('inline-flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.18em]', tone === 'light' ? 'text-lime' : 'text-brand')}>
      <span className={cn('h-px w-6', tone === 'light' ? 'bg-lime/70' : 'bg-brand/60')} />
      {children}
    </p>
  );
}

const cropLabel = (t: TranslationDictionary, id: string, fallback: string) =>
  (t.crops[id as keyof typeof t.crops] || fallback).replace(/\s*\(.*\)/, '');

/* ---------------------------------------------------------
   Sections
--------------------------------------------------------- */
function Hero({ copy, onScan, onHow }: { copy: HomeCopy; onScan: () => void; onHow: () => void }) {
  return (
    <section className="relative overflow-hidden bg-forest text-ivory">
      <div className="absolute inset-0 hero-glow" aria-hidden="true" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-forest" aria-hidden="true" />

      <div className="relative max-w-7xl mx-auto px-5 sm:px-8 grid lg:grid-cols-[1.02fr_1fr] items-center gap-2 lg:gap-6 pt-2 pb-16 lg:pb-20 lg:min-h-[calc(100svh-4rem)]">
        {/* Mobile composition: produce cluster above the headline */}
        <div className="relative h-[290px] sm:h-[360px] lg:hidden">
          <ProduceAnchor kind="chilli" eager className="absolute right-[2%] top-[0%] w-[40%] h-[64%]" fill={0.98} yaw={0.4} />
          <ProduceAnchor kind="tomato" eager className="absolute left-[8%] top-[14%] w-[56%] h-[74%]" fill={0.9} />
          <ProduceAnchor kind="potato" eager className="absolute right-[6%] bottom-[0%] w-[38%] h-[34%]" fill={1} />
        </div>

        <div className="over-3d max-w-xl">
          <Reveal><Eyebrow tone="light">{copy.eyebrow}</Eyebrow></Reveal>
          <Reveal delay={80}>
            <h1 className="mt-5 font-serif text-[44px] sm:text-[62px] lg:text-[82px] leading-[0.98] tracking-[-0.02em] font-medium text-ivory text-balance">
              {copy.heroTitle}
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="mt-6 text-[17px] sm:text-[19px] leading-relaxed text-ivory/75 max-w-lg">{copy.heroSub}</p>
          </Reveal>
          <Reveal delay={240}>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <MagneticButton onClick={onScan} variant="light">
                <Camera size={18} /> {copy.scanLeaf}
              </MagneticButton>
              <MagneticButton onClick={onHow} variant="outline-light">
                {copy.seeHow} <ArrowRight size={16} />
              </MagneticButton>
            </div>
          </Reveal>
          <Reveal delay={320}>
            <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-[13px] text-ivory/70">
              <li className="flex items-center gap-2"><ShieldCheck size={15} className="text-lime" /> {copy.trustOnDevice}</li>
              <li className="flex items-center gap-2"><Languages size={15} className="text-lime" /> {copy.trustLanguages}</li>
              <li className="flex items-center gap-2"><Sprout size={15} className="text-lime" /> {copy.trustCare}</li>
            </ul>
          </Reveal>
        </div>

        {/* Desktop composition */}
        <div className="relative hidden lg:block h-[620px]">
          <div className="absolute left-[18%] top-[20%] w-[64%] h-[60%] rounded-full bg-lime/10 blur-3xl" aria-hidden="true" />
          <ProduceAnchor kind="tomato" eager className="absolute left-[10%] top-[16%] w-[66%] h-[62%]" fill={0.95} />
          <ProduceAnchor kind="chilli" eager className="absolute right-[-2%] top-[0%] w-[34%] h-[60%]" fill={1} yaw={0.4} />
          <ProduceAnchor kind="potato" eager className="absolute left-[-6%] bottom-[0%] w-[40%] h-[30%]" fill={1} />
        </div>
      </div>

      <button
        onClick={onHow}
        className="over-3d hidden lg:flex absolute bottom-6 left-1/2 -translate-x-1/2 flex-col items-center gap-1 text-[11px] uppercase tracking-[0.2em] text-ivory/50 hover:text-ivory/80"
        aria-label={copy.seeHow}
      >
        <ChevronDown size={18} className="scroll-cue" />
      </button>
    </section>
  );
}

const CROP_STAGE: Record<ProduceKind, string> = {
  tomato: 'bg-[radial-gradient(80%_70%_at_50%_45%,#ffffff,#f1eee6)]',
  potato: 'bg-[radial-gradient(70%_55%_at_50%_100%,#e9e7e1,#9aa0a1_55%,#2b3235)]',
  chilli: 'bg-[radial-gradient(70%_60%_at_50%_40%,#1c1c1c,#050505)]',
};
const CROP_ACCENT: Record<ProduceKind, string> = {
  tomato: 'text-[#b3261e]',
  potato: 'text-[#8a6438]',
  chilli: 'text-[#c0180f]',
};

function CropShowcase({
  copy, t, onPickCrop, sectionRef,
}: { copy: HomeCopy; t: TranslationDictionary; onPickCrop: (id: CropId) => void; sectionRef: React.Ref<HTMLElement> }) {
  const order: ProduceKind[] = ['tomato', 'potato', 'chilli'];
  const crops = order.map((id) => CROPS_DATA.find((c) => c.id === id)!).filter(Boolean);
  const soon = CROPS_DATA.filter((c) => !c.supported);
  return (
    <section ref={sectionRef} id="crops" className="relative bg-ivory text-ink py-20 lg:py-28 scroll-mt-16">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <Reveal className="over-3d max-w-2xl">
          <Eyebrow>{copy.cropsEyebrow}</Eyebrow>
          <h2 className="mt-4 font-serif text-[34px] sm:text-[46px] leading-[1.04] tracking-[-0.015em] font-medium text-forest">
            {t.home.supportedCropsTitle}
          </h2>
          <p className="mt-3 text-[16px] text-ink-2">{t.home.supportedCropsSubtitle}</p>
        </Reveal>

        <div className="mt-12 grid md:grid-cols-3 gap-5 lg:gap-6">
          {crops.map((c, i) => {
            const kind = c.id as ProduceKind;
            const name = cropLabel(t, c.id, c.name);
            return (
              <Reveal key={c.id} delay={i * 90} className="min-w-0">
                <article className="crop-card group h-full flex flex-col rounded-[28px] overflow-hidden bg-white border border-ivory-2 shadow-[0_1px_2px_rgb(20_26_21/0.04),0_24px_60px_-30px_rgb(20_26_21/0.35)]">
                  <div className={cn('relative h-[250px] sm:h-[280px]', CROP_STAGE[kind])}>
                    <ProduceAnchor kind={kind} className="absolute inset-x-[12%] top-[8%] bottom-[10%]" fill={kind === 'potato' ? 0.95 : 0.9} yaw={kind === 'chilli' ? 0.3 : 0} />
                  </div>
                  <div className="over-3d relative bg-white flex-1 flex flex-col p-6 sm:p-7">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <h3 className="font-serif text-[28px] leading-tight font-medium text-forest">{name}</h3>
                      <span className={cn('shrink-0 text-[12px] font-semibold', CROP_ACCENT[kind])}>{copy.conditions(c.commonDiseasesCount)}</span>
                    </div>
                    <p className="mt-1 text-[12.5px] italic text-ink-3">{c.scientificName}</p>
                    <p className="mt-4 text-[14.5px] leading-relaxed text-ink-2 flex-1">{copy.cropBlurb[kind]}</p>
                    <button
                      onClick={() => onPickCrop(c.id)}
                      className="mt-6 inline-flex items-center justify-between gap-3 min-h-12 py-2 pl-5 pr-2 rounded-full bg-forest text-ivory text-sm font-semibold text-left hover:bg-forest-2 transition-colors"
                    >
                      <span className="min-w-0">{copy.scanCrop(name)}</span>
                      <span className="shrink-0 w-8 h-8 rounded-full bg-ivory/15 flex items-center justify-center transition-transform group-hover:translate-x-0.5">
                        <ArrowRight size={16} />
                      </span>
                    </button>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>

        {soon.length > 0 && (
          <p className="over-3d mt-8 text-[13px] text-ink-3">
            <span className="font-semibold text-ink-2">{copy.comingSoon}:</span>{' '}
            {soon.map((c) => cropLabel(t, c.id, c.name)).join(' · ')}
          </p>
        )}
      </div>
    </section>
  );
}

function ScannerStory({ copy, t, onScan }: { copy: HomeCopy; t: TranslationDictionary; onScan: () => void }) {
  const steps = [
    { title: t.home.step1Title, desc: t.home.step1Desc },
    { title: t.home.step2Title, desc: t.home.step2Desc },
    { title: t.home.step3Title, desc: t.home.step3Desc },
    { title: t.home.step4Title, desc: t.home.step4Desc },
  ];
  return (
    <section className="relative overflow-hidden bg-forest text-ivory py-20 lg:py-28">
      <div className="absolute inset-0 scanner-glow" aria-hidden="true" />
      <div className="relative max-w-7xl mx-auto px-5 sm:px-8 grid lg:grid-cols-2 gap-12 lg:gap-20 items-center">
        <Reveal>
          <div className="relative mx-auto w-full max-w-[520px] aspect-square rounded-[34px] bg-forest-2/80 border border-ivory/10 overflow-hidden scanner-grid">
            {(['tl', 'tr', 'bl', 'br'] as const).map((p) => (
              <span key={p} className={cn('absolute w-10 h-10 border-lime/80', {
                'top-6 left-6 border-t-2 border-l-2 rounded-tl-xl': p === 'tl',
                'top-6 right-6 border-t-2 border-r-2 rounded-tr-xl': p === 'tr',
                'bottom-6 left-6 border-b-2 border-l-2 rounded-bl-xl': p === 'bl',
                'bottom-6 right-6 border-b-2 border-r-2 rounded-br-xl': p === 'br',
              })} />
            ))}
            <ProduceAnchor kind="tomato" className="absolute inset-[16%]" fill={0.92} yaw={0.6} />
            <ProduceAnchor kind="chilli" ghost className="absolute -left-[10%] top-[10%] w-[30%] h-[30%]" />
            <ProduceAnchor kind="potato" ghost className="absolute -right-[10%] bottom-[8%] w-[30%] h-[30%]" />
            <div className="over-3d absolute inset-x-[10%] h-px bg-lime shadow-[0_0_18px_3px_rgb(185_224_122/0.55)] animate-scan" aria-hidden="true" />
            <ol className="over-3d absolute top-7 right-7 space-y-2 text-[11.5px] font-medium" aria-hidden="true">
              {copy.scannerStages.map((s, i) => (
                <li key={s} className="stage-chip flex items-center gap-2 px-2.5 py-1 rounded-full bg-forest/80 backdrop-blur border border-ivory/10" style={{ animationDelay: `${i * 1.1}s` }}>
                  <span className="w-1.5 h-1.5 rounded-full bg-lime" /> {s}
                </li>
              ))}
            </ol>
            <p className="over-3d absolute bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-3 py-1 rounded-full bg-black/40 text-[11px] text-ivory/75">
              {copy.illustration}
            </p>
          </div>
        </Reveal>

        <div className="over-3d">
          <Reveal><Eyebrow tone="light">{copy.scannerEyebrow}</Eyebrow></Reveal>
          <Reveal delay={80}>
            <h2 className="mt-4 font-serif text-[34px] sm:text-[48px] leading-[1.04] tracking-[-0.015em] font-medium">{copy.scannerTitle}</h2>
          </Reveal>
          <Reveal delay={140}><p className="mt-4 text-[16.5px] leading-relaxed text-ivory/70 max-w-lg">{copy.scannerBody}</p></Reveal>
          <div className="mt-9 grid sm:grid-cols-2 gap-x-8 gap-y-6">
            {steps.map((s, i) => (
              <Reveal key={s.title} delay={180 + i * 70}>
                <div>
                  <span className="font-serif text-[15px] text-lime">0{i + 1}</span>
                  <p className="mt-1 font-semibold text-[16px] text-ivory">{s.title}</p>
                  <p className="mt-1 text-[14px] leading-relaxed text-ivory/60">{s.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={420}>
            <MagneticButton onClick={onScan} variant="light" className="mt-10"><Camera size={18} /> {copy.scanLeaf}</MagneticButton>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function ChatStory({ copy, onOpen }: { copy: HomeCopy; onOpen: () => void }) {
  return (
    <section className="relative bg-ivory-2 text-ink py-20 lg:py-28">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 grid lg:grid-cols-[1fr_1.05fr] gap-12 lg:gap-20 items-center">
        <div className="over-3d">
          <Reveal><Eyebrow>{copy.chatEyebrow}</Eyebrow></Reveal>
          <Reveal delay={80}>
            <h2 className="mt-4 font-serif text-[34px] sm:text-[48px] leading-[1.04] tracking-[-0.015em] font-medium text-forest">{copy.chatTitle}</h2>
          </Reveal>
          <Reveal delay={140}><p className="mt-4 text-[16.5px] leading-relaxed text-ink-2 max-w-lg">{copy.chatBody}</p></Reveal>
          <Reveal delay={200}>
            <MagneticButton onClick={onOpen} variant="dark" className="mt-9"><MessageSquare size={18} /> {copy.chatCta}</MagneticButton>
          </Reveal>
        </div>

        <div className="relative pt-44 sm:pt-52">
          <ProduceAnchor kind="chilli" className="absolute right-[8%] top-0 w-[40%] sm:w-[30%] h-[170px] sm:h-[200px]" fill={1} yaw={1.2} />
          <ProduceAnchor kind="tomato" ghost className="absolute left-[-10%] top-[20%] w-[20%] h-[20%]" />
          <ProduceAnchor kind="potato" ghost className="absolute right-[-5%] bottom-[0%] w-[20%] h-[20%]" />
          <Reveal>
            <div className="over-3d relative rounded-[28px] bg-white border border-line shadow-[0_30px_70px_-35px_rgb(20_26_21/0.45)] p-5 sm:p-7">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-full bg-forest text-lime flex items-center justify-center"><Leaf size={17} /></span>
                  <span className="font-semibold text-[15px] text-forest">AgriChat</span>
                </div>
                <span className="text-[11px] uppercase tracking-[0.14em] text-ink-3">{copy.chatNote}</span>
              </div>
              <div className="space-y-3">
                <p className="chat-bubble ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-forest text-ivory px-4 py-3 text-[14.5px] leading-relaxed">{copy.chatQ}</p>
                <p className="chat-bubble max-w-[90%] rounded-2xl rounded-bl-md bg-ivory px-4 py-3 text-[14.5px] leading-relaxed text-ink" style={{ animationDelay: '0.25s' }}>
                  {copy.chatA}
                </p>
              </div>
              <p className="mt-5 flex items-start gap-2 text-[12px] text-ink-3"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-brand" /> {copy.safety}</p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function DiaryStory({ copy, onOpen }: { copy: HomeCopy; onOpen: () => void }) {
  return (
    <section className="relative bg-ivory text-ink py-20 lg:py-28">
      <ProduceAnchor kind="tomato" ghost className="absolute left-[4%] top-[10%] w-[10%] h-[10%]" />
      <ProduceAnchor kind="chilli" ghost className="absolute right-[4%] top-[10%] w-[10%] h-[10%]" />
      <ProduceAnchor kind="potato" ghost className="absolute right-[10%] bottom-[10%] w-[10%] h-[10%]" />
      <div className="max-w-7xl mx-auto px-5 sm:px-8 grid lg:grid-cols-[1.1fr_1fr] gap-12 lg:gap-20 items-center">
        <Reveal className="order-2 lg:order-1">
          <div className="relative grid grid-cols-2 gap-4 sm:gap-6">
            <figure className="relative">
              <div className="aspect-[4/5] rounded-[24px] overflow-hidden bg-subtle shadow-[0_24px_60px_-30px_rgb(20_26_21/0.5)]">
                <img src="/samples/tomato_sample.jpg" alt="" loading="lazy" className="w-full h-full object-cover" />
              </div>
              <figcaption className="mt-3 text-[13px] font-medium text-ink-2">{copy.diaryDay1}</figcaption>
            </figure>
            <figure className="relative mt-10 sm:mt-14">
              <div className="aspect-[4/5] rounded-[24px] border-2 border-dashed border-forest/25 bg-white/60 flex flex-col items-center justify-center gap-3 text-forest/60">
                <span className="w-12 h-12 rounded-full bg-forest/5 flex items-center justify-center"><Camera size={22} /></span>
              </div>
              <figcaption className="mt-3 text-[13px] font-medium text-ink-2">{copy.diaryDay7}</figcaption>
            </figure>
            <svg className="absolute left-[46%] top-[38%] w-[10%] text-forest/40" viewBox="0 0 40 20" fill="none" aria-hidden="true">
              <path d="M2 10h32m0 0-7-6m7 6-7 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="absolute -top-3 left-3 px-2.5 py-1 rounded-full bg-forest text-ivory text-[10.5px] uppercase tracking-[0.14em]">{copy.diaryNote}</span>
          </div>
        </Reveal>
        <div className="order-1 lg:order-2">
          <Reveal><Eyebrow>{copy.diaryEyebrow}</Eyebrow></Reveal>
          <Reveal delay={80}>
            <h2 className="mt-4 font-serif text-[34px] sm:text-[48px] leading-[1.04] tracking-[-0.015em] font-medium text-forest">{copy.diaryTitle}</h2>
          </Reveal>
          <Reveal delay={140}><p className="mt-4 text-[16.5px] leading-relaxed text-ink-2 max-w-lg">{copy.diaryBody}</p></Reveal>
          <Reveal delay={200}>
            <MagneticButton onClick={onOpen} variant="outline-dark" className="mt-9"><Sprout size={18} /> {copy.diaryCta}</MagneticButton>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function OfflineStory({ copy, onScan }: { copy: HomeCopy; onScan: () => void }) {
  return (
    <section className="relative overflow-hidden bg-forest text-ivory py-20 lg:py-28">
      <div className="absolute inset-0 hero-glow opacity-60" aria-hidden="true" />
      <ProduceAnchor kind="tomato" ghost className="absolute left-[8%] top-[6%] w-[10%] h-[10%]" />
      <ProduceAnchor kind="chilli" ghost className="absolute right-[8%] top-[6%] w-[10%] h-[10%]" />
      <div className="relative max-w-7xl mx-auto px-5 sm:px-8 grid lg:grid-cols-2 gap-14 lg:gap-20 items-center">
        <div className="over-3d">
          <Reveal><Eyebrow tone="light">{copy.offlineEyebrow}</Eyebrow></Reveal>
          <Reveal delay={80}>
            <h2 className="mt-4 font-serif text-[34px] sm:text-[48px] leading-[1.04] tracking-[-0.015em] font-medium">{copy.offlineTitle}</h2>
          </Reveal>
          <Reveal delay={140}><p className="mt-4 text-[16.5px] leading-relaxed text-ivory/70 max-w-lg">{copy.offlineBody}</p></Reveal>
          <Reveal delay={200}>
            <MagneticButton onClick={onScan} variant="light" className="mt-9"><Camera size={18} /> {copy.scanLeaf}</MagneticButton>
          </Reveal>
        </div>

        <Reveal>
          <div className="relative mx-auto w-[260px] sm:w-[290px] aspect-[9/18.5] rounded-[46px] bg-[#0b0f0c] p-[10px] shadow-[0_50px_90px_-40px_rgb(0_0_0/0.8)] ring-1 ring-ivory/10">
            <div className="relative h-full w-full rounded-[37px] overflow-hidden bg-[linear-gradient(180deg,#f7f3e9,#ece5d3)]">
              <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-24 h-6 rounded-full bg-[#0b0f0c]" />
              <div className="over-3d absolute top-12 inset-x-4 flex items-center justify-center gap-1.5 text-[11px] font-medium text-forest/70">
                <WifiOff size={13} /> {copy.phoneStatus}
              </div>
              <ProduceAnchor kind="potato" className="absolute inset-x-[10%] top-[22%] h-[34%]" fill={1} />
              <div className="over-3d absolute inset-x-4 bottom-5 space-y-2.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-forest/10 text-forest text-[11px] font-semibold">
                  <ShieldCheck size={12} /> {copy.offlineChip}
                </span>
                <div className="h-12 rounded-2xl bg-forest text-ivory flex items-center justify-center gap-2 text-[14px] font-semibold">
                  <Camera size={17} /> {copy.scanLeaf}
                </div>
                <p className="text-center text-[10.5px] text-forest/50">{copy.illustration}</p>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

const REPORT_PDF = '/AgriVision_AI_Project_Report.pdf';

function AboutProject({ copy }: { copy: HomeCopy }) {
  const link = 'inline-flex items-center gap-2 h-11 px-5 rounded-full text-[14px] font-semibold transition-colors';
  return (
    <section id="about" className="relative bg-ivory-2 text-ink py-20 lg:py-28">
      <ProduceAnchor kind="tomato" ghost className="absolute left-[4%] top-[8%] w-[10%] h-[10%]" />
      <ProduceAnchor kind="chilli" ghost className="absolute right-[4%] top-[8%] w-[10%] h-[10%]" />
      <ProduceAnchor kind="potato" ghost className="absolute right-[8%] bottom-[8%] w-[10%] h-[10%]" />
      <div className="over-3d relative max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid lg:grid-cols-[1fr_1.15fr] gap-12 lg:gap-20">
          <div>
            <Reveal><Eyebrow>{copy.aboutEyebrow}</Eyebrow></Reveal>
            <Reveal delay={80}>
              <h2 className="mt-4 font-serif text-[34px] sm:text-[48px] leading-[1.04] tracking-[-0.015em] font-medium text-forest text-balance">{copy.aboutTitle}</h2>
            </Reveal>
            <Reveal delay={140}><p className="mt-4 text-[16.5px] leading-relaxed text-ink-2 max-w-lg">{copy.aboutBody}</p></Reveal>
            <Reveal delay={200}>
              <div className="mt-8 rounded-[22px] border border-forest/15 bg-white/60 p-5 sm:p-6 max-w-lg">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">{copy.researchBasis}</p>
                <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{copy.researchDesc}</p>
              </div>
            </Reveal>
          </div>

          <div>
            <Reveal><h3 className="font-serif text-[26px] sm:text-[30px] font-medium text-forest">{copy.modelsTitle}</h3></Reveal>
            <ol className="mt-6 grid sm:grid-cols-2 gap-3 sm:gap-4">
              {copy.models.map((m, i) => (
                <li key={m.name}>
                  <Reveal delay={i * 70} className="h-full">
                    <div className="h-full rounded-[22px] bg-white border border-line p-5 shadow-[0_18px_40px_-30px_rgb(20_26_21/0.45)]">
                      <p className="flex items-center gap-2 font-semibold text-[15px] text-forest">
                        <Cpu size={16} className="shrink-0 text-brand" /> <span className="min-w-0 break-words">{m.name}</span>
                      </p>
                      <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{m.desc}</p>
                    </div>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <Reveal className="mt-12 lg:mt-16">
          <div className="rounded-[28px] bg-forest text-ivory p-6 sm:p-9 flex flex-col lg:flex-row lg:items-center gap-6 lg:gap-10">
            <span className="w-12 h-12 rounded-2xl bg-ivory/10 text-lime flex items-center justify-center shrink-0"><FileText size={22} /></span>
            <div className="min-w-0 flex-1">
              <h3 className="font-serif text-[24px] sm:text-[28px] font-medium">{copy.reportTitle}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-ivory/70 max-w-2xl">{copy.reportBody}</p>
            </div>
            <div className="flex flex-wrap gap-2.5 lg:flex-col lg:items-stretch shrink-0">
              <a href={REPORT_PDF} download="AgriVision_AI_Project_Report.pdf" className={cn(link, 'bg-ivory text-forest hover:bg-white justify-center')}>
                <Download size={16} /> {copy.reportPdf}
              </a>
              <a href="/project_report.html" target="_blank" rel="noopener noreferrer" className={cn(link, 'border border-ivory/30 text-ivory hover:bg-ivory/10 justify-center')}>
                <ExternalLink size={16} /> {copy.reportOnline}
              </a>
              <a href="/AgriVision_AI_Implementation_Report.md" download="AgriVision_AI_Implementation_Report.md" className={cn(link, 'text-ivory/80 hover:text-ivory hover:bg-ivory/10 justify-center')}>
                <FileText size={16} /> {copy.reportSpec}
              </a>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function FinalCta({ copy, t, onScan }: { copy: HomeCopy; t: TranslationDictionary; onScan: () => void }) {
  return (
    <section className="relative bg-ivory text-ink py-20 lg:py-24">
      <Reveal className="over-3d max-w-3xl mx-auto px-5 sm:px-8 text-center">
        <h2 className="font-serif text-[34px] sm:text-[52px] leading-[1.04] tracking-[-0.015em] font-medium text-forest text-balance">{t.home.readyTitle}</h2>
        <p className="mt-4 text-[16.5px] text-ink-2">{t.home.readySubtitle}</p>
        <MagneticButton onClick={onScan} variant="dark" className="mt-9"><Camera size={18} /> {copy.scanLeaf}</MagneticButton>
        <p className="mt-8 text-[12.5px] text-ink-3">{copy.safety}</p>
      </Reveal>
    </section>
  );
}

/* ---------------------------------------------------------
   Page
--------------------------------------------------------- */
export function HomeExperience({
  setView, onPickCrop,
}: { setView: (v: View) => void; onPickCrop: (id: CropId) => void }) {
  const { t, locale } = useTranslation();
  const copy = getHomeCopy(locale, t);
  const detected = useRenderTier();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const tier: RenderTier = failed ? 'static' : detected;
  const cropsRef = useRef<HTMLElement>(null);

  useEffect(() => { if (tier === 'static') setReady(false); }, [tier]);

  const onReady = useCallback(() => setReady(true), []);
  const onFail = useCallback((reason?: string) => {
    if (reason) console.info(`AgriVision: showing still produce images (${reason}).`);
    setFailed(true);
  }, []);

  const scan = () => setView('scan');
  const how = () => cropsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <StillsVisible.Provider value={tier === 'static' || !ready}>
      <div className="home3d overflow-x-clip" data-render-tier={tier} data-3d-ready={ready ? 'true' : 'false'}>
        {tier !== 'static' && (
          <CanvasBoundary onFail={() => onFail('render-error')}>
            <Suspense fallback={null}>
              <ProduceCanvas tier={tier} onReady={onReady} onFail={onFail} />
            </Suspense>
          </CanvasBoundary>
        )}
        <Hero copy={copy} onScan={scan} onHow={how} />
        <CropShowcase copy={copy} t={t} onPickCrop={onPickCrop} sectionRef={cropsRef} />
        <ScannerStory copy={copy} t={t} onScan={scan} />
        <ChatStory copy={copy} onOpen={() => setView('agrichat')} />
        <DiaryStory copy={copy} onOpen={() => setView('diary')} />
        <OfflineStory copy={copy} onScan={scan} />
        <AboutProject copy={copy} />
        <FinalCta copy={copy} t={t} onScan={scan} />
      </div>
    </StillsVisible.Provider>
  );
}

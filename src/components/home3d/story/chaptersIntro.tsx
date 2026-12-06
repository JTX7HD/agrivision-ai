/**
 * Chapters 1–4: the world, the problem, capturing the leaf, and how the AI works.
 */
import { useRef } from 'react';
import { Camera, Check, ChevronDown, ScanLine, ShieldCheck, Sun, Contrast, Focus } from 'lucide-react';
import { cn } from '../../ui/styles';
import type { HomeCopy } from '../copy';
import { Anchor, Chapter, Eyebrow, Ghosts, IllustrationTag, MagneticButton, Phone } from './parts';
import { move } from './motion';
import { ramp } from './scroll';
import { SAMPLE_BOX, SAMPLE_H, SAMPLE_OUTLINE, SAMPLE_PHOTO, SAMPLE_W } from './sample';

const isDesktop = () => window.innerWidth >= 1024;
const setData = (el: HTMLElement | null, key: string, v: number) => {
  if (!el) return;
  el.dataset[key] = v.toFixed(3);
  if (key === 'spots') el.style.setProperty('--spots', v.toFixed(3));
};

/* Soft, out-of-focus leaves drifting behind the hero (CSS depth of field). */
function BokehLeaves() {
  const leaves = [
    { c: 'left-[8%] top-[14%] w-24 blur-[6px] opacity-30', d: '0s' },
    { c: 'left-[36%] top-[70%] w-16 blur-[3px] opacity-25', d: '-3s' },
    { c: 'right-[12%] top-[8%] w-32 blur-[10px] opacity-20', d: '-6s' },
    { c: 'right-[30%] bottom-[10%] w-20 blur-[5px] opacity-25', d: '-8s' },
    { c: 'left-[22%] top-[40%] w-10 blur-[1.5px] opacity-40', d: '-2s' },
  ];
  return (
    <div className="absolute inset-0" style={{ transform: 'translate3d(0, calc(var(--p, 0) * -8vh), 0)' }}>
      {leaves.map((l, i) => (
        <svg key={i} viewBox="0 0 40 64" className={cn('absolute drift text-[#6fa24a]', l.c)} style={{ animationDelay: l.d }}>
          <path d="M20 2 C34 16 38 36 22 62 C20 63 19 63 18 62 C2 36 6 16 20 2 Z" fill="currentColor" />
        </svg>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------
   1 · The world of AgriVision
--------------------------------------------------------- */
export function ChapterWorld({ copy, onScan }: { copy: HomeCopy; onScan: () => void }) {
  const tomato = useRef<HTMLDivElement>(null);
  const chilli = useRef<HTMLDivElement>(null);
  const potato = useRef<HTMLDivElement>(null);
  const maize = useRef<HTMLDivElement>(null);
  const leaf = useRef<HTMLDivElement>(null);

  const onProgress = (p: number) => {
    const k = ramp(p, 0.05, 0.9);
    const d = isDesktop();
    move(tomato.current, d ? -7 * k : 0, d ? -1 * k : -4 * k, 1 + 0.32 * k); // camera pushes toward the tomato
    move(chilli.current, 9 * k, -5 * k, 1 - 0.3 * k); // drifts to the edge
    move(potato.current, d ? -5 * k : -6 * k, 5 * k, 1 - 0.45 * k); // falls back
    move(maize.current, d ? 6 * k : 7 * k, d ? 3 * k : 4 * k, 1 - 0.4 * k); // slips away to the corner
    move(leaf.current, d ? -2 * k : 18 * k, d ? 14 * k : -2 * k, 1 + 1.1 * k); // the leaf comes forward
    setData(tomato.current, 'yaw', 0.7 * k);
    setData(leaf.current, 'yaw', -0.6 + 0.5 * k);
  };

  return (
    <Chapter
      id="story-world"
      label={copy.heroTitle}
      len={190}
      lenM={160}
      className="bg-forest text-ivory"
      onProgress={onProgress}
      bg={<div className="absolute inset-0 hero-glow grain"><BokehLeaves /></div>}
      visual={
        <>
          <Anchor anchorRef={tomato} kind="tomato" eager yaw={0}
            className="left-1/2 -translate-x-1/2 top-[50%] w-[70vw] h-[70vw] lg:left-[60%] lg:translate-x-0 lg:top-1/2 lg:-translate-y-1/2 lg:w-[min(36vw,60vh)] lg:h-[min(36vw,60vh)]" />
          <Anchor anchorRef={chilli} kind="chilli" yaw={0.6} fill={0.85}
            className="right-[3%] top-[44%] w-[28vw] h-[28vw] lg:right-[4%] lg:top-[14%] lg:w-[15vw] lg:h-[15vw]" />
          <Anchor anchorRef={potato} kind="potato" fill={0.85}
            className="left-[3%] bottom-[13%] w-[30vw] h-[30vw] lg:left-[48%] lg:bottom-[7%] lg:w-[14vw] lg:h-[14vw]" />
          <Anchor anchorRef={maize} kind="maize" yaw={0.4} fill={0.85}
            className="right-[4%] bottom-[14%] w-[26vw] h-[26vw] lg:right-[9%] lg:bottom-[12%] lg:w-[14vw] lg:h-[14vw]" />
          <Anchor anchorRef={leaf} kind="leaf" yaw={-0.6} pitch={0.2}
            className="left-[6%] top-[42%] w-[22vw] h-[22vw] lg:left-[54%] lg:top-[10%] lg:w-[10vw] lg:h-[10vw]" />
        </>
      }
    >
      <div className="stage-pad h-full max-w-7xl mx-auto relative">
        <div className="beat lg:absolute lg:left-12 lg:top-1/2 lg:-translate-y-1/2 max-w-[34rem]" data-at="0,0.5">
          <Eyebrow>{copy.eyebrow}</Eyebrow>
          <h1 className="mt-4 font-serif text-[40px] leading-[1.02] sm:text-[60px] lg:text-[78px] tracking-[-0.02em] font-medium text-balance">
            {copy.heroTitle}
          </h1>
          <p className="mt-4 text-[16px] sm:text-[19px] leading-relaxed text-ivory/75 max-w-md">{copy.heroSub}</p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <MagneticButton onClick={onScan} variant="light"><Camera size={18} /> {copy.scanLeaf}</MagneticButton>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[13px] text-ivory/60">
              <ChevronDown size={16} className="scroll-cue" /> {copy.scrollCue}
            </span>
          </div>
        </div>
        <p
          className="beat absolute inset-x-5 top-[84px] lg:inset-x-auto lg:left-12 lg:top-1/2 lg:-translate-y-1/2 max-w-[30rem] font-serif text-[28px] sm:text-[36px] lg:text-[46px] leading-[1.1] tracking-[-0.01em] text-ivory text-balance"
          data-at="0.55,1"
        >
          {copy.heroBridge}
        </p>
      </div>
    </Chapter>
  );
}

/* ---------------------------------------------------------
   2 · The problem
--------------------------------------------------------- */
export function ChapterProblem({ copy }: { copy: HomeCopy }) {
  const leaf = useRef<HTMLDivElement>(null);
  const onProgress = (p: number) => {
    const turn = ramp(p, 0, 0.6);
    setData(leaf.current, 'spots', ramp(p, 0.16, 0.5));
    setData(leaf.current, 'yaw', -0.5 + 1.1 * turn);
    setData(leaf.current, 'pitch', 0.25 - 0.3 * turn);
    move(leaf.current, 0, 0, 0.9 + 0.14 * ramp(p, 0, 0.45));
  };
  const leafBox = 'left-1/2 -translate-x-1/2 top-[44%] w-[78vw] h-[78vw] max-h-[44svh] max-w-[44svh] lg:left-[58%] lg:translate-x-0 lg:top-1/2 lg:-translate-y-1/2 lg:w-[min(38vw,68vh)] lg:h-[min(38vw,68vh)] lg:max-h-none lg:max-w-none';
  const chip = 'inline-flex items-center rounded-full border border-ivory/20 bg-forest-2/80 backdrop-blur px-3.5 py-1.5 text-[13px] sm:text-[14px] text-ivory/90';

  return (
    <Chapter
      id="story-problem"
      label={copy.problemTitle}
      len={230}
      lenM={185}
      className="bg-[#0c2318] text-ivory"
      onProgress={onProgress}
      bg={<div className="absolute inset-0 grain bg-[radial-gradient(60%_60%_at_62%_50%,rgb(185_224_122/0.10),transparent_70%)]" />}
      visual={
        <>
          <Anchor anchorRef={leaf} kind="leaf" fill={0.95} yaw={-0.5} pitch={0.25} className={leafBox} />
          {/* Scanning frame around the leaf */}
          <div className={cn('absolute beat-fade', leafBox)} data-at="0.72,1">
            {['left-0 top-0 border-l-2 border-t-2 rounded-tl-xl', 'right-0 top-0 border-r-2 border-t-2 rounded-tr-xl', 'left-0 bottom-0 border-l-2 border-b-2 rounded-bl-xl', 'right-0 bottom-0 border-r-2 border-b-2 rounded-br-xl'].map((c) => (
              <span key={c} className={cn('absolute w-10 h-10 border-lime/80', c)} />
            ))}
            <span className="absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-lime to-transparent sweep" />
          </div>
          <Ghosts except={['leaf']} at={{ tomato: 'left-[4%] top-[8%]', chilli: 'right-[2%] top-[30%]', potato: 'left-[10%] bottom-[4%]' }} />
        </>
      }
    >
      <div className="stage-pad h-full max-w-7xl mx-auto relative">
        <div className="beat lg:absolute lg:left-12 lg:top-1/2 lg:-translate-y-1/2 max-w-[30rem]" data-at="0.02,1">
          <h2 className="font-serif text-[32px] sm:text-[46px] lg:text-[60px] leading-[1.04] tracking-[-0.015em] font-medium text-balance">{copy.problemTitle}</h2>
          <p className="mt-3 sm:mt-4 text-[15.5px] sm:text-[18px] leading-relaxed text-ivory/70">{copy.problemBody}</p>
          <div className="mt-4 flex flex-wrap gap-2 lg:hidden">
            {copy.questions.map((q, i) => (
              <span key={q} className={cn('beat', chip)} data-at={`${0.45 + i * 0.06},1`}>{q}</span>
            ))}
          </div>
          <p className="beat mt-4 sm:mt-6 text-[13px] sm:text-[14px] text-ivory/55 max-w-sm" data-at="0.62,1">{copy.problemNote}</p>
        </div>
        {/* Desktop: questions float around the leaf */}
        <div className="hidden lg:block">
          {copy.questions.map((q, i) => (
            <span
              key={q}
              className={cn('beat absolute', chip, ['left-[52%] top-[24%]', 'right-[4%] top-[44%]', 'left-[56%] bottom-[16%]'][i])}
              data-at={`${0.45 + i * 0.06},1`}
            >
              {q}
            </span>
          ))}
        </div>
      </div>
    </Chapter>
  );
}

/* ---------------------------------------------------------
   3 · Capture the leaf
--------------------------------------------------------- */
export function ChapterCapture({ copy }: { copy: HomeCopy }) {
  const phone = useRef<HTMLDivElement>(null);
  const leaf = useRef<HTMLDivElement>(null);
  const ph = copy.phone;

  const onProgress = (p: number) => {
    const d = isDesktop();
    const turn = ramp(p, 0, 0.9);
    if (phone.current) {
      phone.current.style.transform = matchMedia('(prefers-reduced-motion: reduce)').matches
        ? ''
        : `perspective(1600px) rotateY(${(-26 + 26 * turn).toFixed(2)}deg) rotateX(${(8 - 8 * turn).toFixed(2)}deg)`;
    }
    // The leaf flies from the left into the viewfinder, then "becomes" the photo.
    const fly = ramp(p, 0.02, 0.46);
    move(leaf.current, (d ? -26 : -18) * (1 - fly), (d ? 2 : -18) * (1 - fly), Math.max(0.001, 1 - fly) * (d ? 1 : 0.9));
    setData(leaf.current, 'yaw', 0.3 - 0.3 * fly);
  };

  const qualityIcons = [Sun, Contrast, Focus];

  return (
    <Chapter
      id="story-capture"
      label={copy.captureTitle}
      len={240}
      lenM={190}
      className="bg-ivory text-ink"
      onProgress={onProgress}
      bg={<div className="absolute inset-0 bg-[radial-gradient(60%_70%_at_70%_50%,#fffaf0,transparent_70%)]" />}
      visual={
        <>
          <div className="absolute left-1/2 -translate-x-1/2 bottom-[100px] h-[50svh] lg:left-[58%] lg:translate-x-0 lg:bottom-auto lg:top-1/2 lg:-translate-y-1/2 lg:h-[min(78vh,720px)]">
            <Phone phoneRef={phone} className="h-full">
              <div className="absolute inset-0 pt-[11%] px-[6%] flex flex-col text-ink">
                <p className="font-serif text-[clamp(12px,8.5cqw,22px)] font-medium text-forest whitespace-nowrap">{ph.title}</p>
                <p className="mt-[3%] text-[clamp(6.5px,3.9cqw,11px)] font-semibold uppercase tracking-[0.1em] text-ink-3 whitespace-nowrap truncate">{ph.selectCrop}</p>
                <div className="mt-[2%] flex gap-[3%]">
                  {ph.crops.map((c, i) => (
                    <span key={c} className={cn('flex-1 min-w-0 truncate text-center rounded-full py-[2%] text-[clamp(7.5px,4.6cqw,12px)] font-semibold', i === 0 ? 'bg-forest text-ivory' : 'bg-white border border-line text-ink-2')}>{c}</span>
                  ))}
                </div>
                <p className="mt-[4%] text-[clamp(6.5px,3.9cqw,11px)] font-semibold uppercase tracking-[0.1em] text-ink-3 whitespace-nowrap truncate">{ph.capture}</p>
                <div className="relative mt-[2%] aspect-[4/5] rounded-[14px] overflow-hidden bg-[#1c2a20]">
                  {/* viewfinder */}
                  <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_50%_45%,#2f4a33,#141f17)]" />
                  {['left-[8%] top-[8%] border-l-2 border-t-2', 'right-[8%] top-[8%] border-r-2 border-t-2', 'left-[8%] bottom-[8%] border-l-2 border-b-2', 'right-[8%] bottom-[8%] border-r-2 border-b-2'].map((c) => (
                    <span key={c} className={cn('absolute w-[14%] aspect-square border-ivory/70 rounded-[3px]', c)} />
                  ))}
                  <img src={SAMPLE_PHOTO} alt="" className="beat-fade absolute inset-0 w-full h-full object-cover" data-at="0.48,1" />
                  <span className="beat-fade absolute inset-0 bg-white" data-at="0.46,0.52" />
                  <p className="beat-fade absolute inset-x-[8%] bottom-[12%] text-center text-[clamp(7px,4cqw,10px)] leading-snug text-ivory/80" data-at="0,0.47">{ph.framing}</p>
                </div>
                <div className="beat mt-[4%] flex flex-wrap gap-[2%]" data-at="0.62,1">
                  {ph.quality.map((q, i) => {
                    const Icon = qualityIcons[i];
                    return (
                      <span key={q} className="inline-flex items-center gap-1 rounded-full bg-brand/10 text-brand px-[4%] py-[1.5%] text-[clamp(6.5px,3.9cqw,10.5px)] font-semibold">
                        <Icon size={10} /> {q} <Check size={10} />
                      </span>
                    );
                  })}
                </div>
                <p className="beat mt-[2%] text-[clamp(6.5px,3.9cqw,10.5px)] text-ink-2 inline-flex items-center gap-1" data-at="0.66,1"><ShieldCheck size={10} className="text-brand" /> {ph.qualityOk}</p>
                <div className="relative mt-auto mb-[8%] h-[7%] rounded-[12px] overflow-hidden bg-forest/30 text-ivory text-[clamp(8px,5.2cqw,13px)] font-semibold">
                  <span className="beat-fade absolute inset-0 bg-forest" data-at="0.72,1" />
                  <span className="relative h-full flex items-center justify-center gap-1.5"><ScanLine size={12} /> {ph.check}</span>
                </div>
              </div>
            </Phone>
            <p className="absolute -top-8 max-lg:[@media(max-height:700px)]:top-auto max-lg:[@media(max-height:700px)]:-bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap"><IllustrationTag className="text-[9px] sm:text-[10.5px] tracking-[0.08em] sm:tracking-[0.12em]">{copy.illustration}</IllustrationTag></p>
          </div>
          <Anchor
            anchorRef={leaf}
            kind="leaf"
            spots={1}
            fill={0.95}
            yaw={0.3}
            className="left-1/2 -translate-x-1/2 top-[calc(66svh-100px)] w-[26svh] h-[26svh] lg:left-[calc(58vw+19vh)] lg:top-[44%] lg:-translate-y-1/2 lg:w-[34vh] lg:h-[34vh]"
          />
          <Ghosts except={['leaf']} at={{ tomato: 'left-[2%] top-[20%]', potato: 'left-[20%] bottom-[2%]' }} />
        </>
      }
    >
      <div className="stage-pad h-full max-w-7xl mx-auto relative">
        <div className="beat lg:absolute lg:left-12 lg:top-1/2 lg:-translate-y-1/2 max-w-[28rem]" data-at="0.02,0.84">
          <h2 className="font-serif text-[30px] sm:text-[44px] lg:text-[56px] leading-[1.04] tracking-[-0.015em] font-medium text-forest text-balance">{copy.captureTitle}</h2>
          <p className="mt-3 sm:mt-4 text-[15px] sm:text-[18px] leading-relaxed text-ink-2">{copy.captureBody}</p>
        </div>
        <p className="beat absolute inset-x-5 top-[84px] lg:inset-x-auto lg:left-12 lg:top-1/2 lg:-translate-y-1/2 max-w-[26rem] font-serif text-[30px] sm:text-[40px] lg:text-[52px] leading-[1.06] text-forest" data-at="0.85,1">
          {copy.captureBridge}
        </p>
      </div>
    </Chapter>
  );
}

/* ---------------------------------------------------------
   4 · How the AI actually works
--------------------------------------------------------- */
const STAGE_RANGES: [number, number][] = [[0.08, 0.25], [0.25, 0.42], [0.42, 0.58], [0.58, 0.74], [0.74, 0.9]];

export function ChapterPipeline({ copy }: { copy: HomeCopy }) {
  const at = (i: number) => STAGE_RANGES[i].join(',');
  const qualityIcons = [Sun, Contrast, Focus];
  const box = SAMPLE_BOX;

  return (
    <Chapter
      id="story-pipeline"
      label={copy.pipelineTitle}
      len={540}
      lenM={460}
      className="bg-[#07130c] text-ivory"
      bg={<div className="absolute inset-0 lab-grid grain bg-[radial-gradient(50%_60%_at_30%_50%,rgb(185_224_122/0.08),transparent_70%)]" />}
      visual={
        <>
          {/* The photo under analysis */}
          <div className="absolute left-1/2 -translate-x-1/2 top-[148px] h-[32svh] lg:left-[6vw] lg:translate-x-0 lg:top-1/2 lg:-translate-y-1/2 lg:h-[min(74vh,700px)] aspect-[400/532]">
            <div className="relative w-full h-full rounded-[20px] lg:rounded-[28px] overflow-hidden ring-1 ring-ivory/15 shadow-[0_40px_90px_-40px_rgb(0_0_0/0.9)]">
              <img src={SAMPLE_PHOTO} alt="" className="absolute inset-0 w-full h-full object-cover" />
              {/* A · quality sweep */}
              <div className="beat-fade absolute inset-0" data-at={at(0)}>
                <span className="absolute inset-x-0 top-0 h-[12%] bg-gradient-to-b from-lime/0 via-lime/25 to-lime/0 sweep" />
              </div>
              {/* C · dim everything but the outlined leaf; D/E · whole photo again */}
              <svg viewBox={`0 0 ${SAMPLE_W} ${SAMPLE_H}`} className="absolute inset-0 w-full h-full" preserveAspectRatio="xMidYMid slice">
                <defs>
                  <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="4" result="b" />
                    <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
                  </filter>
                </defs>
                <g className="beat-fade" data-at={at(2)}>
                  <path d={`M0 0H${SAMPLE_W}V${SAMPLE_H}H0Z ${SAMPLE_OUTLINE}`} fill="rgb(4 12 7 / 0.62)" fillRule="evenodd" />
                </g>
                <g className="beat-fade" data-at={at(2)} data-continuous>
                  <path d={SAMPLE_OUTLINE} pathLength={1} className="draw" fill="none" stroke="#c8f08a" strokeWidth="3" filter="url(#glow)" />
                </g>
                {/* B · detection box */}
                <g className="beat-fade" data-at={at(1)} data-continuous>
                  <rect
                    x={(box.x / 100) * SAMPLE_W} y={(box.y / 100) * SAMPLE_H} width={(box.w / 100) * SAMPLE_W} height={(box.h / 100) * SAMPLE_H}
                    rx="6" pathLength={1} className="draw" fill="rgb(200 240 138 / 0.06)" stroke="#c8f08a" strokeWidth="3"
                  />
                </g>
              </svg>
              <span
                className="beat-fade absolute rounded-md bg-lime text-forest text-[10px] sm:text-[11px] font-bold px-2 py-0.5"
                style={{ left: `${box.x}%`, top: `calc(${box.y}% - 1.4em)` }}
                data-at={at(1)}
              >
                {copy.leafTag}
              </span>
              {/* A · checks */}
              <div className="beat absolute left-3 right-3 bottom-3 flex flex-wrap gap-1.5" data-at={at(0)}>
                {copy.phone.quality.map((q, i) => {
                  const Icon = qualityIcons[i];
                  return (
                    <span key={q} className="inline-flex items-center gap-1.5 rounded-full bg-[#07130c]/80 backdrop-blur px-2.5 py-1 text-[10.5px] sm:text-[12px] font-semibold text-ivory">
                      <Icon size={12} className="text-lime" /> {q} <Check size={12} className="text-lime" />
                    </span>
                  );
                })}
              </div>
              {/* D · whole photo, resized for the model */}
              <div className="beat-fade absolute inset-0" data-at={at(3)}>
                <div className="absolute inset-0 lab-grid opacity-70" />
                <span className="absolute right-3 top-3 rounded-md bg-[#07130c]/80 px-2 py-0.5 font-mono text-[10px] sm:text-[11px] text-lime">224 × 224 · RGB</span>
              </div>
              <div className="absolute left-3 top-3 hidden lg:block">
                <IllustrationTag tone="light" className="bg-[#07130c]/70">{copy.illustration}</IllustrationTag>
              </div>
            </div>
            <p className="absolute top-full mt-2 left-1/2 -translate-x-1/2 whitespace-nowrap lg:hidden">
              <IllustrationTag tone="light" className="bg-[#07130c]/70 text-[9px]">{copy.illustration}</IllustrationTag>
            </p>

            {/* D · candidate comparison (illustration, no numbers) */}
            <div className="beat absolute right-[-6%] bottom-[5%] w-[72%] rounded-2xl bg-ivory text-ink p-3 sm:p-4 shadow-2xl hidden sm:block" data-at={at(3)}>
              {copy.candidates.map((c, i) => (
                <div key={c} className={cn(i > 0 && 'mt-2')}>
                  <p className="text-[11px] sm:text-[12px] font-semibold text-ink-2">{c}</p>
                  <div className="mt-1 h-2 rounded-full bg-line overflow-hidden">
                    <span className="block h-full rounded-full bg-brand" style={{ width: ['78%', '14%', '8%'][i], opacity: [1, 0.6, 0.35][i] }} />
                  </div>
                </div>
              ))}
              <p className="mt-2 text-[10px] uppercase tracking-[0.12em] text-ink-3">{copy.illustration}</p>
            </div>

            {/* E · the recorded result */}
            <div className="beat absolute -left-[28%] -right-[28%] bottom-[4%] lg:left-auto lg:right-[-8%] lg:bottom-[5%] lg:w-[80%] rounded-2xl bg-ivory text-ink p-3 sm:p-5 shadow-2xl" data-at={`${STAGE_RANGES[4][0]},1`}>
              <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] text-[#b4531f]">{copy.resultStatus}</p>
              <p className="mt-0.5 font-serif text-[17px] sm:text-[24px] font-medium text-forest leading-tight">{copy.resultName}</p>
              <p className="mt-1 text-[12px] sm:text-[14px] font-semibold text-ink-2">{copy.resultLevel}</p>
              <p className="mt-2 text-[10.5px] sm:text-[12px] leading-snug text-ink-2 hidden sm:block">{copy.disclaimer}</p>
              <p className="mt-2 text-[9.5px] sm:text-[10.5px] uppercase tracking-[0.1em] text-ink-3">{copy.recorded}</p>
            </div>
          </div>
          <Ghosts at={{ leaf: 'left-[20%] top-[40%]' }} />
        </>
      }
    >
      <div className="stage-pad h-full max-w-7xl mx-auto relative">
        {/* Desktop: title, rail and stage text flow in one column, so a wrapped rail pushes the
            text down instead of overlapping it. Mobile: the children keep their own positions. */}
        <div className="max-lg:contents lg:absolute lg:left-[48vw] lg:right-12 lg:top-[92px] lg:bottom-10 lg:flex lg:flex-col">
        {/* Title: big intro, then a quiet header */}
        <div>
          <Eyebrow className="hidden lg:inline-flex">{copy.pipelineEyebrow}</Eyebrow>
          <h2 className="beat lg:mt-3 font-serif text-[24px] sm:text-[30px] lg:text-[40px] leading-[1.08] tracking-[-0.01em] font-medium text-balance" data-at="0,0.9">
            {copy.pipelineTitle}
          </h2>
          {/* Stage rail */}
          <ol className="mt-4 hidden lg:flex flex-wrap gap-2">
            {copy.stages.map((s, i) => (
              <li key={s.tag} className="rail-item inline-flex items-center gap-2 rounded-full border border-ivory/15 p-1 xl:px-3 xl:py-1 text-[12px]" data-at={at(i)} title={s.tech}>
                <span className="w-5 h-5 rounded-full bg-lime/15 text-lime text-[11px] font-bold flex items-center justify-center">{s.tag}</span>
                {/* Narrower screens show letters only; the active stage's name is right below. */}
                <span className="hidden xl:inline">{s.tech}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* Stage text, stacked in one grid cell */}
        <div className="absolute inset-x-5 top-[calc(148px+32svh+36px)] lg:static lg:mt-[clamp(20px,5vh,56px)] grid">
          {copy.stages.map((s, i) => (
            <div key={s.tag} className="beat [grid-area:1/1]" data-at={at(i)}>
              <p className="inline-flex items-center gap-2 text-[11px] sm:text-[12px] font-semibold uppercase tracking-[0.16em] text-lime">
                <span className="w-5 h-5 rounded-full bg-lime/15 flex items-center justify-center">{s.tag}</span> {s.tech}
              </p>
              <h3 className="mt-2 font-serif text-[22px] sm:text-[30px] lg:text-[38px] lg:[@media(max-height:700px)]:text-[30px] leading-[1.08] font-medium">{s.body}</h3>
              <p className="mt-2 sm:mt-3 text-[13.5px] sm:text-[16px] leading-relaxed text-ivory/65 max-w-xl [@media(max-height:700px)]:hidden lg:[@media(max-height:700px)]:block">{s.detail}</p>
              {i === 4 && (
                <div className="mt-4 hidden sm:grid sm:grid-cols-2 gap-3 max-w-xl [@media(max-height:760px)]:!hidden">
                  <div className="rounded-2xl border border-ivory/15 p-3.5">
                    <p className="text-[13px] font-semibold text-lime">{copy.uncertaintyTitle}</p>
                    <p className="mt-1 text-[13px] leading-snug text-ivory/65">{copy.uncertaintyBody}</p>
                  </div>
                  <div className="rounded-2xl border border-ivory/15 p-3.5">
                    <p className="text-[13px] font-semibold text-lime">{copy.explainTitle}</p>
                    <p className="mt-1 text-[13px] leading-snug text-ivory/65">{copy.explainBody}</p>
                  </div>
                </div>
              )}
            </div>
          ))}
          <p className="beat [grid-area:1/1] font-serif text-[28px] sm:text-[40px] lg:text-[54px] leading-[1.06] tracking-[-0.015em] text-balance" data-at="0.9,1">
            {copy.climax}
          </p>
        </div>
        </div>
      </div>
    </Chapter>
  );
}

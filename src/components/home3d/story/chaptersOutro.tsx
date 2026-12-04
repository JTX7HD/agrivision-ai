/**
 * Chapters 5–9: from assessment to action, AgriChat, the Plant Diary, offline use, and the
 * closing scene — plus the project background (the former About page).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight, Bell, BookOpen, CalendarPlus, Camera, Check, Cloud, Cpu, Download, ExternalLink, FileText, Leaf,
  Images, MessageSquare, ShieldCheck, Signal, Sprout, WifiOff,
} from 'lucide-react';
import type { CropId } from '../../../models/types';
import { DISEASES_KNOWLEDGE_BASE } from '../../../data/diseasesData';
import { LeafMark } from '../../ui/primitives';
import { cn } from '../../ui/styles';
import type { HomeCopy } from '../copy';
import { Anchor, Chapter, Eyebrow, Ghosts, IllustrationTag, MagneticButton, Phone } from './parts';
import { move, reducedMotion } from './motion';
import { ramp } from './scroll';
import { RECORDED_RESULT, SAMPLE_PHOTO } from './sample';

const KB = DISEASES_KNOWLEDGE_BASE[RECORDED_RESULT.diseaseId];

/** Same citation text AgriChat shows for this guide entry (services/agrichat/knowledgeBase.ts). */
const KB_SOURCE = KB?.sources && KB.sources.length > 0
  ? KB.sources.map((s) => `${s.publisher}: ${s.title}`).join('; ')
  : 'AgriVision guide (source check pending)';

function ResultChip({ copy, className }: { copy: HomeCopy; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full bg-[#b4531f]/10 text-[#8f3f15] px-2.5 py-1 text-[11.5px] font-semibold', className)}>
      {copy.resultName} · {copy.resultLevel.split('·')[0].trim()}
    </span>
  );
}

/* ---------------------------------------------------------
   5 · From assessment to action
--------------------------------------------------------- */
export function ChapterAction({ copy, onScan }: { copy: HomeCopy; onScan: () => void }) {
  const card = useRef<HTMLDivElement>(null);
  const onProgress = (p: number) => {
    const k = ramp(p, 0, 0.18);
    move(card.current, window.innerWidth >= 1024 ? 10 * (1 - k) : 0, 0, 1.08 - 0.08 * k);
  };
  const groups: { title: string; items: string[]; at: number }[] = [
    { title: copy.careGroups.verify, items: KB?.commonSymptoms.slice(0, 2) ?? [], at: 0.12 },
    { title: copy.careGroups.manage, items: KB?.generalManagement.slice(0, 2) ?? [], at: 0.26 },
    { title: copy.careGroups.prevent, items: KB?.preventativeMeasures.slice(0, 2) ?? [], at: 0.4 },
    { title: copy.careGroups.expert, items: [copy.expertLine], at: 0.54 },
  ];

  return (
    <Chapter
      id="story-action"
      label={copy.actionTitle}
      len={220}
      lenM={185}
      className="bg-ivory text-ink"
      onProgress={onProgress}
      bg={<div className="absolute inset-0 bg-[radial-gradient(50%_60%_at_20%_60%,#fffaf0,transparent_70%)]" />}
      visual={
        <>
          {/* The assessment, now a product card */}
          <div
            ref={card}
            data-motion
            className="absolute left-5 right-5 top-[calc(76px+min(150px,24svh))] max-lg:[@media(max-height:700px)]:top-[146px] lg:left-12 lg:right-auto lg:top-[40%] lg:w-[min(30vw,420px)] rounded-[24px] bg-white border border-line shadow-[0_30px_70px_-35px_rgb(20_26_21/0.45)] p-3 lg:p-4 flex lg:block gap-3"
          >
            {/* The photo gives up height on short screens so the whole card (and its button) stays on screen. */}
            <div className="relative w-16 h-16 lg:w-full lg:h-[clamp(56px,calc(60svh-290px),240px)] shrink-0 rounded-xl lg:rounded-2xl overflow-hidden">
              <img src={SAMPLE_PHOTO} alt="" className="absolute inset-0 w-full h-full object-cover object-[50%_45%]" />
            </div>
            <div className="min-w-0 lg:mt-3">
              <p className="text-[10px] lg:text-[11px] font-semibold uppercase tracking-[0.12em] text-[#b4531f]">{copy.resultStatus}</p>
              <p className="font-serif text-[16px] lg:text-[22px] font-medium text-forest leading-tight">{copy.resultName}</p>
              <p className="text-[12px] lg:text-[13.5px] font-semibold text-ink-2">{copy.resultLevel}</p>
              <p className="mt-2 hidden lg:block text-[12px] leading-snug text-ink-2">{copy.disclaimer}</p>
              <span className="mt-3 hidden lg:inline-flex items-center gap-2 rounded-xl bg-forest text-ivory px-4 h-10 text-[13.5px] font-semibold" aria-hidden="true">
                <CalendarPlus size={15} /> {copy.carePlanBtn}
              </span>
              <p className="mt-1 lg:mt-2 text-[9.5px] lg:text-[10px] uppercase tracking-[0.1em] text-ink-3">{copy.recorded}</p>
            </div>
          </div>
          <Ghosts at={{ tomato: 'left-[30%] top-[6%]', leaf: 'left-[10%] top-[50%]' }} />
        </>
      }
    >
      <div className="stage-pad h-full max-w-7xl mx-auto relative">
        <div className="beat lg:absolute lg:left-12 lg:top-[92px] max-w-[30rem]" data-at="0.02,1">
          <h2 className="font-serif text-[26px] sm:text-[40px] lg:text-[48px] leading-[1.04] tracking-[-0.015em] font-medium text-forest text-balance">{copy.actionTitle}</h2>
          <p className="mt-2 sm:mt-3 text-[14.5px] sm:text-[17px] leading-relaxed text-ink-2 [@media(max-height:700px)]:hidden">{copy.actionBody}</p>
        </div>
        <div className="absolute inset-x-5 top-[calc(76px+min(150px,24svh)+136px)] max-lg:[@media(max-height:700px)]:top-[282px] lg:inset-x-auto lg:left-[44vw] lg:right-12 lg:top-[92px] lg:bottom-10 flex flex-col">
          <div className="grid grid-cols-2 gap-2 lg:gap-4">
            {groups.map((g, gi) => (
              <div key={g.title} className="beat rounded-2xl bg-white/80 border border-line p-3 lg:p-4" data-at={`${g.at},1`}>
                <p className="text-[11px] lg:text-[12px] font-semibold uppercase tracking-[0.12em] text-brand">{g.title}</p>
                <ul className="mt-1.5 space-y-1.5">
                  {g.items.map((it, ii) => (
                    <li key={it} className={cn('flex gap-2 text-[12.5px] lg:text-[14px] leading-snug text-ink-2', ii > 0 && 'hidden lg:flex', gi === 3 && 'text-ink')}>
                      <Check size={14} className="mt-0.5 shrink-0 text-brand" /> <span className="max-lg:[@media(max-height:700px)]:line-clamp-2">{it}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="beat mt-4 lg:mt-6 flex flex-col sm:flex-row sm:items-center gap-3" data-at="0.68,1">
            <MagneticButton onClick={onScan} variant="dark" size="md"><Camera size={17} /> {copy.carePlanCta}</MagneticButton>
            <p className="text-[11.5px] text-ink-3 max-w-xs hidden sm:block">{copy.kbNote}</p>
          </div>
        </div>
      </div>
    </Chapter>
  );
}

/* ---------------------------------------------------------
   6 · AgriChat
--------------------------------------------------------- */
export function ChapterChat({ copy, onOpen }: { copy: HomeCopy; onOpen: () => void }) {
  const chilli = useRef<HTMLDivElement>(null);
  const onProgress = (p: number) => {
    move(chilli.current, 0, -6 * ramp(p, 0, 1), 1);
    if (chilli.current) chilli.current.dataset.yaw = (0.8 + 1.4 * p).toFixed(3);
  };
  return (
    <Chapter
      id="story-chat"
      label={copy.chatTitle}
      len={220}
      lenM={190}
      className="bg-forest-2 text-ivory"
      onProgress={onProgress}
      bg={<div className="absolute inset-0 grain bg-[radial-gradient(50%_60%_at_80%_30%,rgb(185_224_122/0.12),transparent_70%)]" />}
      visual={
        <>
          <Anchor anchorRef={chilli} kind="chilli" yaw={0.8} fill={0.9}
            className="right-[3%] top-[70px] w-[26vw] h-[26vw] lg:right-[5%] lg:top-[18%] lg:w-[17vw] lg:h-[17vw]" />
          <Ghosts except={['chilli']} at={{ tomato: 'left-[2%] top-[60%]', potato: 'right-[30%] bottom-[2%]', leaf: 'left-[60%] top-[40%]' }} />
        </>
      }
    >
      <div className="stage-pad h-full max-w-7xl mx-auto relative">
        <div className="beat lg:absolute lg:left-12 lg:top-1/2 lg:-translate-y-1/2 max-w-[26rem] pr-[24vw] lg:pr-0" data-at="0.02,1">
          <Eyebrow>AgriChat</Eyebrow>
          <h2 className="mt-3 font-serif text-[26px] sm:text-[40px] lg:text-[52px] leading-[1.04] tracking-[-0.015em] font-medium text-balance">{copy.chatTitle}</h2>
          <p className="mt-2 sm:mt-4 text-[14.5px] sm:text-[17px] leading-relaxed text-ivory/70 [@media(max-height:740px)]:hidden lg:[@media(max-height:740px)]:block">{copy.chatBody}</p>
          <div className="beat mt-6 hidden lg:block" data-at="0.66,1">
            <MagneticButton onClick={onOpen} variant="light"><MessageSquare size={18} /> {copy.chatCta}</MagneticButton>
          </div>
        </div>

        {/* Mobile: the chat follows the intro text in normal flow, so it can never cover it. */}
        <div className="mt-5 lg:mt-0 lg:absolute lg:left-[40vw] lg:w-[min(36vw,520px)] lg:top-1/2 lg:-translate-y-1/2">
          <div className="beat rounded-[24px] bg-white text-ink border border-line shadow-[0_30px_80px_-35px_rgb(0_0_0/0.6)] p-3.5 sm:p-5" data-at="0.04,1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-forest text-lime flex items-center justify-center"><Leaf size={15} /></span>
                <span className="font-semibold text-[14px] text-forest">AgriChat</span>
              </div>
              <span className="text-[10px] uppercase tracking-[0.12em] text-ink-3">{copy.chatNote}</span>
            </div>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-forest/5 px-2.5 py-1 text-[10.5px] sm:text-[11px] text-forest/80"><BookOpen size={12} /> {copy.chatGuideBadge}</p>
            <div className="beat mt-3 flex items-center gap-2.5 rounded-xl border border-line p-2" data-at="0.1,1">
              <img src={SAMPLE_PHOTO} alt="" className="w-10 h-10 rounded-lg object-cover" />
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.1em] text-ink-3">{copy.chatScan}</p>
                <ResultChip copy={copy} className="mt-0.5 px-2 py-0.5 text-[11px]" />
              </div>
            </div>
            <p className="beat mt-3 ml-auto max-w-[88%] rounded-2xl rounded-br-md bg-forest text-ivory px-3.5 py-2.5 text-[13.5px] sm:text-[14.5px] leading-relaxed" data-at="0.18,1">{copy.chatQ}</p>
            <p className="beat mt-2.5 max-w-[92%] rounded-2xl rounded-bl-md bg-ivory px-3.5 py-2.5 text-[13.5px] sm:text-[14.5px] leading-relaxed text-ink" data-at="0.32,1">{copy.chatA}</p>
            <p className="beat mt-2 text-[11px] text-ink-3 flex items-start gap-1.5" data-at="0.42,1">
              <FileText size={12} className="mt-0.5 shrink-0" /> <span>{copy.chatSource}: {RECORDED_RESULT.name} · {KB_SOURCE}</span>
            </p>
          </div>
          <div className="beat mt-3 hidden sm:flex flex-wrap gap-2" data-at="0.5,1">
            {copy.chatTopics.map((tp) => (
              <span key={tp} className="rounded-full border border-ivory/20 px-3 py-1 text-[12.5px] text-ivory/85">{tp}</span>
            ))}
          </div>
          <p className="beat mt-3 text-[12px] sm:text-[12.5px] leading-snug text-ivory/60 max-w-lg hidden sm:block" data-at="0.58,1">{copy.chatModes}</p>
          <div className="beat mt-4 lg:hidden" data-at="0.6,1">
            <MagneticButton onClick={onOpen} variant="light" size="md"><MessageSquare size={17} /> {copy.chatCta}</MagneticButton>
          </div>
        </div>
      </div>
    </Chapter>
  );
}

/* ---------------------------------------------------------
   7 · The Plant Diary
--------------------------------------------------------- */
/** Where each diary layer becomes the front card (chapter progress). */
const DIARY_STEPS = [0.06, 0.38, 0.68];

export function ChapterDiary({ copy, onOpen }: { copy: HomeCopy; onOpen: () => void }) {
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const leaf = useRef<HTMLDivElement>(null);

  const onProgress = (p: number) => {
    const reduce = reducedMotion();
    const enter = DIARY_STEPS.map((a, i) => (i === 0 ? ramp(p, 0, a) : ramp(p, a - 0.08, a + 0.02)));
    cards.current.forEach((el, i) => {
      if (!el) return;
      // How many newer layers sit on top of this one (0 = front card).
      const depth = enter.slice(i + 1).reduce((s, v) => s + v, 0);
      el.style.opacity = reduce
        ? String(enter[i] > 0.5 && depth < 0.5 ? 1 : 0)
        : String(Math.max(0, enter[i] * (1 - 0.32 * depth)));
      move(el, 0, 7 * (1 - enter[i]) - 3.4 * depth, 1 - 0.07 * depth, `rotateX(${(depth * 7).toFixed(2)}deg)`);
    });
    // The 3D leaf turns a little with every step, like a plant you keep coming back to.
    if (leaf.current) {
      leaf.current.dataset.yaw = (-0.5 + Math.PI * 2 * ramp(p, 0.04, 0.9)).toFixed(3);
      leaf.current.dataset.pitch = (0.15 - 0.25 * ramp(p, 0.3, 0.8)).toFixed(3);
    }
  };

  const days = copy.diaryDays;
  const stepRange = (i: number) => `${i === 0 ? 0 : DIARY_STEPS[i] - 0.03},${i === 2 ? 1 : DIARY_STEPS[i + 1] - 0.03}`;
  const Icons = [Check, Bell, Images];

  const layer = (i: number, body: ReactNode) => (
    <div
      key={i}
      ref={(el) => { cards.current[i] = el; }}
      data-motion
      className="[grid-area:1/1] self-start origin-top rounded-[26px] bg-white border border-line p-4 sm:p-5 shadow-[0_30px_60px_-34px_rgb(20_26_21/0.55)]"
      style={{ zIndex: i + 1, opacity: i === 0 ? 1 : 0 }}
    >
      <div className="flex items-center gap-3">
        <span className="w-9 h-9 rounded-full bg-forest text-ivory font-serif text-[17px] flex items-center justify-center shrink-0">{i + 1}</span>
        <div className="min-w-0">
          <p className="font-serif text-[19px] sm:text-[22px] leading-tight text-forest">{days[i].title}</p>
          <p className="text-[13px] sm:text-[14px] leading-snug text-ink-2">{days[i].body}</p>
        </div>
      </div>
      <div className="mt-4">{body}</div>
    </div>
  );

  return (
    <Chapter
      id="story-diary"
      label={copy.diaryTitle}
      len={260}
      lenM={220}
      className="bg-ivory-2 text-ink"
      onProgress={onProgress}
      bg={<div className="absolute inset-0 bg-[radial-gradient(55%_60%_at_72%_55%,#fffaf0,transparent_70%)]" />}
      visual={
        <>
          <div className="absolute inset-x-5 bottom-[156px] lg:inset-x-auto lg:bottom-auto lg:left-[50vw] lg:w-[min(30rem,40vw)] lg:top-1/2 lg:-translate-y-1/2 [perspective:1400px]">
            <div className="grid">
              {layer(0, (
                <div className="flex items-center gap-3 rounded-2xl bg-ivory-2 p-2.5">
                  <img src={SAMPLE_PHOTO} alt="" className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0" />
                  <div className="min-w-0">
                    <ResultChip copy={copy} />
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] font-semibold text-brand"><Check size={13} /> {copy.diarySaved}</p>
                  </div>
                </div>
              ))}
              {layer(1, (
                <div className="flex items-center gap-4 rounded-2xl bg-ivory-2 p-3">
                  <span className="relative w-14 h-14 rounded-2xl bg-brand/10 text-brand flex items-center justify-center shrink-0">
                    <Bell size={26} className="diary-ring" />
                  </span>
                  <div className="flex gap-1.5">
                    {[0, 1, 2].map((d) => (
                      <span key={d} className={cn('w-10 h-11 rounded-lg flex flex-col items-center justify-center text-[11px] font-semibold', d === 2 ? 'bg-forest text-ivory' : 'bg-white border border-line text-ink-3')}>
                        {d === 2 ? <Camera size={14} /> : <span className="w-1.5 h-1.5 rounded-full bg-forest/25" />}
                      </span>
                    ))}
                  </div>
                  <span className="hidden sm:inline text-[13px] font-semibold text-forest">{copy.diaryRemind}</span>
                </div>
              ))}
              {layer(2, (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="aspect-[4/3] rounded-xl overflow-hidden"><img src={SAMPLE_PHOTO} alt="" className="w-full h-full object-cover" /></div>
                  <div className="aspect-[4/3] rounded-xl border-2 border-dashed border-forest/25 bg-ivory-2 flex flex-col items-center justify-center gap-1 text-forest/60">
                    <Camera size={18} />
                    <span className="text-[11.5px] px-2 text-center">{copy.diaryYourPhoto}</span>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-center lg:text-left"><IllustrationTag>{copy.diaryNote}</IllustrationTag></p>
          </div>
          <Anchor anchorRef={leaf} kind="leaf" spots={1} yaw={-0.5} pitch={0.15} fill={0.95}
            className="right-[8%] top-[29%] w-[34vw] h-[34vw] lg:right-[6vw] lg:top-[11%] lg:w-[28vh] lg:h-[28vh]" />
          <Ghosts except={['leaf']} at={{ tomato: 'left-[4%] bottom-[10%]', chilli: 'right-[4%] top-[10%]' }} />
        </>
      }
    >
      <div className="stage-pad h-full max-w-7xl mx-auto relative">
        <div className="lg:absolute lg:left-12 lg:top-1/2 lg:-translate-y-1/2 max-w-[24rem] pr-[26vw] lg:pr-0">
          <Eyebrow tone="dark">Plant Diary</Eyebrow>
          <h2 className="mt-3 font-serif text-[28px] sm:text-[40px] lg:text-[52px] leading-[1.04] tracking-[-0.015em] font-medium text-forest text-balance">{copy.diaryTitle}</h2>
          <p className="mt-2 sm:mt-3 text-[15px] sm:text-[17px] leading-relaxed text-ink-2">{copy.diaryBody}</p>
          {/* Which layer you're on */}
          <ol className="mt-4 sm:mt-6 flex lg:flex-col gap-2 lg:gap-3">
            {days.map((d, i) => {
              const Icon = Icons[i];
              return (
                <li key={d.day} className="diary-step flex items-center gap-2.5" data-at={stepRange(i)}>
                  <span className="w-8 h-8 rounded-full border border-forest/25 text-forest flex items-center justify-center shrink-0"><Icon size={15} /></span>
                  <span className="hidden lg:inline text-[15px] font-semibold text-forest">{d.title}</span>
                </li>
              );
            })}
          </ol>
          <div className="beat mt-6 hidden lg:block" data-at="0.72,1">
            <MagneticButton onClick={onOpen} variant="dark"><Sprout size={18} /> {copy.diaryCta}</MagneticButton>
          </div>
        </div>
        <div className="beat absolute inset-x-5 bottom-[100px] lg:hidden flex justify-center" data-at="0.72,1">
          <MagneticButton onClick={onOpen} variant="dark" size="md"><Sprout size={17} /> {copy.diaryCta}</MagneticButton>
        </div>
      </div>
    </Chapter>
  );
}

/* ---------------------------------------------------------
   8 · Farming beyond the network
--------------------------------------------------------- */
function Landscape() {
  return (
    <div className="absolute inset-0 bg-[linear-gradient(180deg,#0b1722_0%,#12291f_55%,#173525_100%)] grain">
      {Array.from({ length: 40 }, (_, i) => (
        <span key={i} className="absolute w-[2px] h-[2px] rounded-full bg-ivory/60" style={{ left: `${(i * 37) % 100}%`, top: `${(i * 23) % 45}%`, opacity: 0.25 + ((i * 13) % 10) / 20 }} />
      ))}
      <div className="absolute inset-x-0 bottom-0 h-[55%]" style={{ transform: 'translate3d(0, calc(var(--p, 0) * 3vh), 0)' }}>
        <svg viewBox="0 0 1440 400" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
          <path d="M0 220 C240 150 420 210 640 170 C860 130 1080 200 1440 150 V400 H0Z" fill="#1d3f2c" />
        </svg>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[40%]" style={{ transform: 'translate3d(0, calc(var(--p, 0) * 6vh), 0)' }}>
        <svg viewBox="0 0 1440 300" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
          <path d="M0 160 C200 110 460 180 720 140 C980 100 1200 170 1440 130 V300 H0Z" fill="#244d34" />
          {Array.from({ length: 18 }, (_, i) => (
            <path key={i} d={`M${60 + i * 78} 300 L${60 + i * 78 + 120} 150`} stroke="#2d5c3f" strokeWidth="2" opacity="0.5" />
          ))}
        </svg>
      </div>
    </div>
  );
}

export function ChapterOffline({ copy }: { copy: HomeCopy }) {
  const potato = useRef<HTMLDivElement>(null);
  const onProgress = (p: number) => {
    if (potato.current) potato.current.dataset.yaw = (p * 1.6).toFixed(3);
  };
  const ph = copy.phone;
  const phoneBox = 'absolute left-1/2 -translate-x-1/2 bottom-[96px] h-[42svh] lg:left-[60%] lg:translate-x-0 lg:bottom-auto lg:top-1/2 lg:-translate-y-1/2 lg:h-[min(74vh,690px)]';
  return (
    <Chapter
      id="story-offline"
      label={copy.offlineTitle}
      len={220}
      lenM={200}
      className="bg-[#12291f] text-ivory"
      onProgress={onProgress}
      bg={<Landscape />}
      visual={
        <>
          {/* Connection to the cloud fades as the signal goes */}
          <div className="absolute hidden lg:block left-[50%] top-[14%]" style={{ opacity: 'calc(1 - var(--p, 0) * 2.2)' }}>
            <Cloud size={44} className="text-ivory/70" />
            <svg className="absolute left-8 top-10 w-[12vw] h-[18vh]" viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d="M0 0 C40 20 60 60 100 100" stroke="#c8f08a" strokeWidth="1.5" strokeDasharray="4 4" fill="none" vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
          <div className={phoneBox}>
            <Phone className="h-full">
              <div className="absolute inset-0 pt-[17%] px-[6%] flex flex-col text-ink">
                <div className="absolute top-[3.2%] inset-x-[8%] flex items-center justify-between text-[clamp(7px,4cqw,11px)] font-semibold text-forest/80">
                  <span>9:41</span>
                  <span className="relative inline-flex items-center gap-1">
                    <span className="beat-fade inline-flex" data-at="0,0.34"><Signal size={12} /></span>
                    <span className="beat-fade absolute right-0 inline-flex items-center gap-1 whitespace-nowrap" data-at="0.34,1"><WifiOff size={12} /> <span className="@max-[190px]:hidden">{copy.noSignal}</span></span>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-serif text-[clamp(12px,8.5cqw,22px)] font-medium text-forest whitespace-nowrap">{ph.title}</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 text-brand px-2 py-0.5 text-[clamp(6.5px,3.6cqw,10px)] font-semibold whitespace-nowrap">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand" /> <span className="@max-[190px]:hidden">{ph.readyOffline}</span>
                  </span>
                </div>
                <div className="mt-[3%] flex gap-[3%]">
                  {ph.crops.map((c, i) => (
                    <span key={c} className={cn('flex-1 min-w-0 truncate text-center rounded-full py-[2%] text-[clamp(7.5px,4.6cqw,12px)] font-semibold', i === 1 ? 'bg-forest text-ivory' : 'bg-white border border-line text-ink-2')}>{c}</span>
                  ))}
                </div>
                <div className="relative mt-[5%] flex-1 rounded-[14px] bg-white/70 border border-line" />
                <div className="mt-[5%] mb-[8%] h-[7%] rounded-[12px] bg-forest text-ivory flex items-center justify-center gap-1.5 text-[clamp(8px,5.2cqw,13px)] font-semibold">
                  <ShieldCheck size={12} /> {ph.check}
                </div>
              </div>
            </Phone>
            <p className="absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap"><IllustrationTag tone="light" className="text-[9px] sm:text-[10.5px] tracking-[0.08em] sm:tracking-[0.12em]">{copy.illustration}</IllustrationTag></p>
          </div>
          <Anchor
            anchorRef={potato}
            kind="potato"
            fill={0.85}
            className="left-1/2 -translate-x-1/2 -translate-y-1/2 top-[calc(78svh-96px)] w-[17svh] h-[17svh] lg:left-[calc(60vw+min(74vh,690px)*0.242)] lg:top-[52%] lg:w-[min(26vh,240px)] lg:h-[min(26vh,240px)]"
          />
          <Ghosts except={['potato']} at={{ tomato: 'left-[30%] top-[4%]', chilli: 'right-[2%] top-[4%]', leaf: 'left-[50%] top-[2%]' }} />
        </>
      }
    >
      <div className="stage-pad h-full max-w-7xl mx-auto relative">
        <div className="lg:absolute lg:left-12 lg:top-1/2 lg:-translate-y-1/2 max-w-[30rem]">
          <div className="beat" data-at="0.02,1">
            <Eyebrow>Offline</Eyebrow>
            <h2 className="mt-3 font-serif text-[26px] sm:text-[40px] lg:text-[52px] leading-[1.04] tracking-[-0.015em] font-medium text-balance">{copy.offlineTitle}</h2>
            <p className="mt-2 sm:mt-4 text-[14.5px] sm:text-[17px] leading-relaxed text-ivory/70 [@media(max-height:760px)]:hidden lg:[@media(max-height:760px)]:block">{copy.offlineBody}</p>
          </div>
          {/* Desktop: steps build up. Phone: one step at a time. */}
          <ol className="mt-6 space-y-2.5 hidden lg:block">
            {copy.offlineSteps.map((s, i) => (
              <li key={s} className="beat flex gap-3 text-[15px] leading-snug text-ivory/85" data-at={`${0.12 + i * 0.1},1`}>
                <span className="w-6 h-6 shrink-0 rounded-full bg-lime/15 text-lime text-[12px] font-bold flex items-center justify-center">{i + 1}</span>
                {s}
              </li>
            ))}
            <li className="beat pt-2 text-[13px] text-ivory/55" data-at="0.66,1">{copy.offlineNeedsNet}</li>
          </ol>
          <div className="mt-4 grid lg:hidden">
            {[...copy.offlineSteps, copy.offlineNeedsNet].map((s, i) => (
              <p key={s} className="beat [grid-area:1/1] flex gap-3 text-[14px] leading-snug text-ivory/85" data-at={`${0.1 + i * 0.15},${i === 5 ? 1 : 0.25 + i * 0.15}`}>
                {i < 5 && <span className="w-6 h-6 shrink-0 rounded-full bg-lime/15 text-lime text-[12px] font-bold flex items-center justify-center">{i + 1}</span>}
                <span className={cn(i === 5 && 'text-ivory/60 text-[13px]')}>{s}</span>
              </p>
            ))}
          </div>
        </div>
      </div>
    </Chapter>
  );
}

/* ---------------------------------------------------------
   About the project (former About page)
--------------------------------------------------------- */
function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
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
    <div ref={ref} className={cn('beat', shown && 'on', className)} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

const REPORT_PDF = '/AgriVision_AI_Project_Report.pdf';

export function AboutProject({ copy }: { copy: HomeCopy }) {
  const link = 'inline-flex items-center gap-2 h-11 px-5 rounded-full text-[14px] font-semibold transition-colors justify-center';
  return (
    <section id="about" className="relative bg-ivory-2 text-ink py-20 lg:py-28">
      <Ghosts at={{ tomato: 'left-[4%] top-[8%]', chilli: 'right-[4%] top-[8%]', potato: 'right-[8%] bottom-[8%]', leaf: 'left-[50%] top-[10%]' }} />
      <div className="over-3d relative max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid lg:grid-cols-[1fr_1.15fr] gap-12 lg:gap-20">
          <div>
            <Reveal><Eyebrow tone="dark">{copy.aboutEyebrow}</Eyebrow></Reveal>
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
              <a href={REPORT_PDF} download="AgriVision_AI_Project_Report.pdf" className={cn(link, 'bg-ivory text-forest hover:bg-white')}>
                <Download size={16} /> {copy.reportPdf}
              </a>
              <a href="/project_report.html" target="_blank" rel="noopener noreferrer" className={cn(link, 'border border-ivory/30 text-ivory hover:bg-ivory/10')}>
                <ExternalLink size={16} /> {copy.reportOnline}
              </a>
              <a href="/AgriVision_AI_Implementation_Report.md" download="AgriVision_AI_Implementation_Report.md" className={cn(link, 'text-ivory/80 hover:text-ivory hover:bg-ivory/10')}>
                <FileText size={16} /> {copy.reportSpec}
              </a>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------
   9 · The complete AgriVision experience
--------------------------------------------------------- */
export function ChapterFinale({
  copy, onScan, onChat, onOffline, onPickCrop,
}: { copy: HomeCopy; onScan: () => void; onChat: () => void; onOffline: () => void; onPickCrop: (id: CropId) => void }) {
  const crops: CropId[] = ['tomato', 'potato', 'chilli'];
  return (
    <section id="story-finale" aria-label={copy.finaleTitle} className="relative overflow-x-clip bg-forest text-ivory min-h-[100svh] py-20 lg:py-24">
      <div className="absolute inset-0 hero-glow grain" aria-hidden="true" />
      {/* Botanical silhouette: the whole journey, softly lit */}
      <svg aria-hidden="true" viewBox="0 0 400 400" className="absolute left-1/2 top-[54%] lg:left-[70%] -translate-x-1/2 -translate-y-1/2 w-[120vw] lg:w-[54vw] max-w-[760px] opacity-[0.12] text-lime">
        <path d="M200 380 C200 300 200 220 200 40" stroke="currentColor" strokeWidth="3" fill="none" />
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const y = 320 - i * 48, s = i % 2 ? 1 : -1, r = 70 - i * 6;
          return <path key={i} d={`M200 ${y} C${200 + s * r * 0.4} ${y - 30} ${200 + s * r} ${y - 20} ${200 + s * r * 1.3} ${y - 50} C${200 + s * r} ${y - 5} ${200 + s * r * 0.5} ${y + 5} 200 ${y}`} fill="currentColor" />;
        })}
      </svg>
      <div className="relative max-w-7xl mx-auto px-5 sm:px-8 grid lg:grid-cols-[1fr_1fr] gap-10 lg:gap-12 items-center">
        <div className="over-3d order-1">
          <Reveal><LeafMark size={40} /></Reveal>
          <Reveal delay={60}>
            <h2 className="mt-5 font-serif text-[38px] sm:text-[56px] lg:text-[68px] leading-[1.02] tracking-[-0.02em] font-medium text-balance">{copy.finaleTitle}</h2>
          </Reveal>
          <Reveal delay={120}><p className="mt-4 text-[16px] sm:text-[18px] leading-relaxed text-ivory/70 max-w-lg">{copy.finaleBody}</p></Reveal>
          <Reveal delay={180}>
            <ol className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 max-w-lg">
              {copy.pillars.map((pl, i) => (
                <li key={pl.t} className="rounded-2xl border border-ivory/15 px-4 py-3 sm:p-4 max-sm:grid max-sm:grid-cols-[1.75rem_6.5rem_1fr] max-sm:items-baseline max-sm:gap-x-2">
                  <p className="text-[11px] text-lime font-semibold">0{i + 1}</p>
                  <p className="sm:mt-1 font-serif text-[18px] sm:text-[22px] font-medium">{pl.t}</p>
                  <p className="sm:mt-1 text-[12.5px] sm:text-[13px] leading-snug text-ivory/60">{pl.d}</p>
                </li>
              ))}
            </ol>
          </Reveal>
          <Reveal delay={240}>
            <div className="mt-8 flex flex-wrap gap-3">
              <MagneticButton onClick={onScan} variant="light"><Camera size={18} /> {copy.scanLeaf}</MagneticButton>
              <MagneticButton onClick={onChat} variant="outline-light"><MessageSquare size={18} /> {copy.exploreChat}</MagneticButton>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13.5px] text-ivory/70">
              <button type="button" onClick={onOffline} className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline hover:text-ivory">
                <WifiOff size={14} /> {copy.prepareOffline}
              </button>
              <span className="hidden sm:inline text-ivory/30">·</span>
              <span className="inline-flex flex-wrap items-center gap-2">
                {copy.pickCrop}
                {crops.map((c) => (
                  <button key={c} type="button" onClick={() => onPickCrop(c)} className="inline-flex items-center gap-1 rounded-full border border-ivory/20 px-2.5 py-1 hover:bg-ivory/10 hover:text-ivory">
                    {copy.cropNames[c as 'tomato' | 'potato' | 'chilli']} <ArrowRight size={12} />
                  </button>
                ))}
              </span>
            </div>
            <p className="mt-8 text-[12.5px] text-ivory/50 max-w-md">{copy.safety}</p>
          </Reveal>
        </div>

        {/* Produce settle around the phone */}
        <div className="relative order-2 h-[56svh] lg:h-[78vh]">
          <div className="absolute left-1/2 -translate-x-1/2 top-[6%] h-[80%]">
            <Phone className="h-full" dark>
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-ivory">
                <LeafMark size={46} />
                <p className="font-serif text-[clamp(16px,11cqw,26px)] font-medium">AgriVision AI</p>
                <p className="px-[8%] text-center text-[clamp(7px,4.2cqw,11px)] uppercase tracking-[0.16em] text-ivory/50 whitespace-nowrap">Scan · Understand · Monitor</p>
              </div>
            </Phone>
          </div>
          <Anchor kind="tomato" yaw={0.3} className="left-[0%] top-[18%] w-[34%] h-[34%] lg:left-[-4%] lg:w-[32%] lg:h-[32%]" />
          <Anchor kind="chilli" yaw={1.2} fill={0.85} className="right-[0%] top-[4%] w-[30%] h-[30%] lg:right-[-2%]" />
          <Anchor kind="potato" fill={0.85} className="right-[4%] bottom-[2%] w-[28%] h-[28%]" />
          <Anchor kind="leaf" ghost className="left-[40%] top-[40%] w-[10%] h-[10%]" />
        </div>
      </div>
    </section>
  );
}

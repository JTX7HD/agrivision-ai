/**
 * AgriVision story homepage: one living leaf carries a 13-chapter scroll story (dawn, monsoon, dusk).
 * Ported from design/agrivision-homepage.html.
 *
 * The 3D scene is a lazy chunk, so first paint never waits for three.js. If WebGL or the chunk is
 * unavailable the page still works: the sky gradient, hills and every chapter's text and buttons remain.
 * This is a UI-only page. It does not touch the scan pipeline; its buttons just open the scan screen.
 */
import { Suspense, useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import './home.css';
import { CHAPTERS } from './homeData';
import { homeStore } from './store';
import { chapterElements, storyIndex } from './story';
import { promptInstall, useInstallState } from '../../utils/installPrompt';
import { Footer, ChapterRail, Loader, Nav, PipelineHUD } from './Parts';
import {
  ChapterAnswer, ChapterCrops, ChapterCta, ChapterCure, ChapterFind, ChapterHarvest, ChapterHero,
  ChapterRain, ChapterRead, ChapterSnap, ChapterTrace, ChapterWhy, ChapterWorry,
} from './Chapters';
import Lenis from 'lenis';

type View = 'scan' | 'offline';
type SceneProps = { getIndex: () => number; onReady: () => void; onFail: () => void };

const SEEN_KEY = 'agrivision-story-seen';
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function HomeExperience({ setView }: { setView: (v: View) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const secsRef = useRef<HTMLElement[]>([]);
  const readyRef = useRef(false);
  const targetRef = useRef(8);
  const [ready, setReady] = useState(false);
  const [gl, setGl] = useState(false);
  const [Scene, setScene] = useState<ComponentType<SceneProps> | null>(null);
  const [hint, setHint] = useState('');
  const install = useInstallState();
  const seen = useRef(sessionStorage.getItem(SEEN_KEY) === '1').current;

  const getIndex = useCallback(() => storyIndex(secsRef.current), []);

  /* scroll to a chapter */
  const go = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (lenisRef.current) lenisRef.current.scrollTo(el, { duration: 1.8 });
    else el.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth' });
  }, []);

  /* raise the curtain, start the intro */
  const storyReady = useCallback(() => {
    if (readyRef.current) return;
    readyRef.current = true;
    sessionStorage.setItem(SEEN_KEY, '1');
    homeStore.introT0 = performance.now();
    document.documentElement.classList.remove('agh-lock');
    setReady(true);
    lenisRef.current?.start();
  }, []);

  /* page setup: lock scroll behind the loader, smooth scrolling, load the 3D chunk */
  useEffect(() => {
    homeStore.reset();
    readyRef.current = false;
    secsRef.current = chapterElements();
    document.documentElement.classList.add('agh-lock');
    window.scrollTo(0, 0);

    if (!reduceMotion()) {
      const l = new Lenis({ lerp: .085 });
      lenisRef.current = l;
      l.stop();
    }
    let raf = 0;
    const loop = (t: number) => {
      lenisRef.current?.raf(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    /* loader percentage eases toward its target */
    let shown = 0;
    let loaderRaf = 0;
    const tickL = () => {
      shown += (targetRef.current - shown) * .09;
      if (pctRef.current) pctRef.current.textContent = String(Math.round(shown));
      if (targetRef.current >= 100 && shown > 99.3) {
        if (pctRef.current) pctRef.current.textContent = '100';
        setTimeout(storyReady, 300);
        return;
      }
      loaderRaf = requestAnimationFrame(tickL);
    };
    if (seen) storyReady(); else tickL();
    const failsafe = setTimeout(storyReady, 9000);

    let cancelled = false;
    import('./LeafScene')
      .then((m) => {
        if (cancelled) return;
        targetRef.current = 35;
        setScene(() => m.default as ComponentType<SceneProps>);
      })
      .catch(() => { targetRef.current = 100; });

    return () => {
      cancelled = true;
      clearTimeout(failsafe);
      cancelAnimationFrame(raf);
      cancelAnimationFrame(loaderRaf);
      lenisRef.current?.destroy();
      lenisRef.current = null;
      document.documentElement.classList.remove('agh-lock');
    };
  }, [seen, storyReady]);

  /* scroll -> rail, progress bar, sky colours, hills, giant word, pipeline HUD */
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const secs = secsRef.current;
    const q = <T extends Element>(s: string) => el.querySelector<T>(s)!;
    const dots = Array.from(el.querySelectorAll<HTMLAnchorElement>('#rail a'));
    const bar = q<HTMLElement>('#bar'), sky = q<HTMLElement>('#sky');
    const h1 = q<SVGPathElement>('#h1'), h2 = q<SVGPathElement>('#h2');
    const big = q<HTMLElement>('#big'), hud = q<HTMLElement>('#hud');
    const hs = Array.from(hud.querySelectorAll('span'));
    const skies = CHAPTERS.map((c) => c.sky.split(' ').map(hex));
    let curW = -1;
    let bt: ReturnType<typeof setTimeout> | undefined;
    const rgb = (v: number[]) => v.map(Math.round).join(',');

    const ui = () => {
      const f = storyIndex(secs);
      const a = Math.round(f);
      dots.forEach((d, i) => d.classList.toggle('on', i === a));
      bar.style.width = `${(f / (secs.length - 1)) * 100}%`;
      const i = Math.min(secs.length - 2, Math.floor(f)), t = f - i;
      const s = [0, 1, 2].map((k) => mix(skies[i][k], skies[i + 1][k], t));
      homeStore.skyNow = s;
      sky.style.background = `radial-gradient(90% 55% at 50% 108%,rgba(${rgb(s[2])},.55) 0,rgba(${rgb(s[2])},0) 70%),linear-gradient(180deg,rgb(${rgb(s[0])}) 0%,rgb(${rgb(s[1])}) 100%)`;
      h1.style.transform = `translateX(${-f * .8}%)`;
      h2.style.transform = `translateX(${-f * 1.6}%)`;
      if (a !== curW) {
        curW = a;
        big.classList.remove('show');
        clearTimeout(bt);
        bt = setTimeout(() => {
          big.textContent = CHAPTERS[a].word;
          big.classList.add('show');
        }, 380);
      }
      const on = f > 4.55 && f < 8.45;
      hud.classList.toggle('show', on);
      const stp = Math.max(0, Math.min(3, a - 5));
      hs.forEach((h, k) => {
        h.classList.toggle('on', on && k === stp);
        h.classList.toggle('done', on && k < stp);
      });
    };
    addEventListener('scroll', ui, { passive: true });
    addEventListener('resize', ui);
    ui();
    return () => {
      removeEventListener('scroll', ui);
      removeEventListener('resize', ui);
      clearTimeout(bt);
    };
  }, []);

  /* custom cursor + magnetic buttons (mouse only, not with reduced motion) */
  useEffect(() => {
    const el = root.current;
    if (!el || !matchMedia('(pointer:fine)').matches || reduceMotion()) return;
    const cur = el.querySelector<HTMLElement>('#cur')!;
    let cx = -100, cy = -100, px = -100, py = -100, raf = 0;
    const move = (e: PointerEvent) => {
      cx = e.clientX;
      cy = e.clientY;
      cur.classList.add('on');
      cur.classList.toggle('hov', !!(e.target as Element).closest('a,button'));
    };
    const leave = () => cur.classList.remove('on');
    const loop = () => {
      px += (cx - px) * .18;
      py += (cy - py) * .18;
      cur.style.transform = `translate(${px}px,${py}px)`;
      raf = requestAnimationFrame(loop);
    };
    loop();
    addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerleave', leave);
    const mags = Array.from(el.querySelectorAll<HTMLElement>('.mag'));
    const offs = mags.map((b) => {
      const m = (e: PointerEvent) => {
        const r = b.getBoundingClientRect();
        b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .22}px,${(e.clientY - r.top - r.height / 2) * .35}px)`;
      };
      const l = () => { b.style.transform = ''; };
      b.addEventListener('pointermove', m);
      b.addEventListener('pointerleave', l);
      return () => { b.removeEventListener('pointermove', m); b.removeEventListener('pointerleave', l); };
    });
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', move);
      document.removeEventListener('pointerleave', leave);
      offs.forEach((o) => o());
    };
  }, []);

  const scan = () => setView('scan');

  /* "Install the app": the browser's install dialog when there is one, otherwise the right instructions */
  const installLabel = install.kind === 'installed' ? 'Open the app' : 'Install the app';
  const onInstall = async () => {
    setHint('');
    if (install.kind === 'installed') return scan();
    if (install.kind === 'available') {
      await promptInstall();
      return;
    }
    if (install.kind === 'ios') {
      setHint('On iPhone or iPad: tap the Share button, then “Add to Home Screen”.');
      return;
    }
    setView('offline'); // the offline screen explains how to install on this browser
  };

  return (
    <div ref={root} className={`agh${ready ? ' ready' : ''}${gl ? ' gl' : ''}${seen ? ' skip-loader' : ''}`}>
      <Loader pctRef={pctRef} />
      <div id="sky" />
      <svg id="hills" viewBox="0 0 1200 300" preserveAspectRatio="none" aria-hidden="true">
        <path id="h1" d="M0 170C150 120 260 150 400 130S650 70 820 110 1060 150 1200 120V300H0Z" fill="rgba(4,14,9,.45)" />
        <path id="h2" d="M0 230C120 200 240 215 380 205S620 170 780 190 1040 225 1200 200V300H0Z" fill="rgba(3,10,6,.75)" />
      </svg>
      {Scene && (
        <Suspense fallback={null}>
          <Scene
            getIndex={getIndex}
            onReady={() => { setGl(true); targetRef.current = 100; }}
            onFail={() => { targetRef.current = 100; }}
          />
        </Suspense>
      )}
      <p id="big" aria-hidden="true" />
      <div id="cur" aria-hidden="true" />
      <div id="bar" />
      <Nav go={go} onScan={scan} />
      <ChapterRail go={go} />
      <PipelineHUD />
      <div id="story">
        <ChapterHero ready={ready} go={go} onScan={scan} />
        <ChapterCrops />
        <ChapterRain />
        <ChapterWorry />
        <ChapterSnap />
        <ChapterFind />
        <ChapterTrace />
        <ChapterRead />
        <ChapterWhy />
        <ChapterAnswer />
        <ChapterCure />
        <ChapterHarvest />
        <ChapterCta onScan={scan} onInstall={onInstall} installLabel={installLabel} installHint={hint} />
      </div>
      <Footer go={go} />
    </div>
  );
}

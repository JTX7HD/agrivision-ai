/**
 * LeafSight homepage: one real scan, told by one leaf.
 *
 * The page is complete without WebGL (flat SVG leaf, lens and steps). When WebGL2 is there and the
 * visitor has not asked for less motion or less data, a lazily loaded 3D leaf takes over the same slots.
 * UI only: it never runs the models. Its buttons open the real screens.
 */
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import './home.css';
import { useTranslation } from '../../i18n/i18nContext';
import { DISEASES_KNOWLEDGE_BASE } from '../../data/diseasesData';
import { promptInstall, useInstallState } from '../../utils/installPrompt';
import type { CropId } from '../../models/types';
import { HOME_CROPS, LEAF_EDGE, SCAN } from './homeContent';
import type { LeafEngine } from './leafEngine';

type HomeTarget = 'scan' | 'offline' | 'diary' | 'agrichat';

interface HomeProps {
  setView: (view: HomeTarget) => void;
  onPickCrop: (crop: CropId) => void;
  onTryPhoto: (url: string, crop: CropId) => void;
}

const LENS = { x: 655, y: 545, r: 132 };
const WHOLE_LEAF_RADIUS = 1300;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function canUse3D(): boolean {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  if (reducedMotion() || saveData) return false;
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

/* ---------- hero leaf with the lens ---------- */
function HeroLeaf({ flat, onAll }: { flat: boolean; onAll: (on: boolean) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const hole = useRef<SVGCircleElement>(null);
  const rim = useRef<SVGCircleElement>(null);
  const now = useRef({ ...LENS });
  const goal = useRef({ ...LENS });
  const raf = useRef(0);
  const [whole, setWhole] = useState(false);

  const draw = () => {
    for (const c of [hole.current, rim.current]) {
      c?.setAttribute('cx', String(now.current.x));
      c?.setAttribute('cy', String(now.current.y));
      c?.setAttribute('r', String(Math.max(0, now.current.r)));
    }
  };

  const chase = () => {
    cancelAnimationFrame(raf.current);
    const jump = reducedMotion();
    const tick = () => {
      const n = now.current;
      const g = goal.current;
      n.x += (g.x - n.x) * (jump ? 1 : 0.16);
      n.y += (g.y - n.y) * (jump ? 1 : 0.16);
      n.r += (g.r - n.r) * (jump ? 1 : 0.1);
      draw();
      if (Math.abs(g.x - n.x) + Math.abs(g.y - n.y) + Math.abs(g.r - n.r) > 0.4) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };

  // Flat version: the lens slides in once, then waits on the worst spot.
  useEffect(() => {
    if (!flat) return;
    if (reducedMotion()) {
      draw();
      return;
    }
    const start = performance.now() + 500;
    const slide = (time: number) => {
      const t = Math.min(1, Math.max(0, (time - start) / 2200));
      const e = 1 - (1 - t) ** 4;
      now.current = { x: 190 + (LENS.x - 190) * e, y: 250 + (LENS.y - 250) * e * e, r: LENS.r * Math.min(1, e * 1.6) };
      draw();
      if (t < 1) raf.current = requestAnimationFrame(slide);
    };
    now.current.r = 0;
    draw();
    raf.current = requestAnimationFrame(slide);
    return () => cancelAnimationFrame(raf.current);
  }, [flat]);

  const follow = (e: PointerEvent) => {
    if (!flat || whole || !svg.current) return;
    const box = svg.current.getBoundingClientRect();
    goal.current = { x: ((e.clientX - box.left) / box.width) * 1000, y: ((e.clientY - box.top) / box.height) * 750, r: LENS.r };
    chase();
  };

  const toggle = () => {
    goal.current = whole ? { ...LENS } : { ...goal.current, r: WHOLE_LEAF_RADIUS };
    setWhole(!whole);
    onAll(!whole);
    if (flat) chase();
  };

  return (
    <div className="ls-leaf">
      <svg ref={svg} viewBox="0 0 1000 750" role="img" aria-label="A potato leaf with brown spots and yellow patches" onPointerMove={follow} onPointerDown={follow}>
        <defs>
          <clipPath id="ls-edge"><path d={LEAF_EDGE} /></clipPath>
          <clipPath id="ls-hole"><circle ref={hole} cx={LENS.x} cy={LENS.y} r="0" /></clipPath>
        </defs>
        <g clipPath="url(#ls-edge)">
          <image href={SCAN.photo} width="1000" height="750" />
          <g clipPath="url(#ls-hole)"><image href={SCAN.heat} width="1000" height="750" /></g>
          <circle ref={rim} className="ls-rim" cx={LENS.x} cy={LENS.y} r="0" />
        </g>
      </svg>
      <div className="ls-leafnote">
        <p>Move the lens to see what the AI looked at. Brighter spots counted more.</p>
        <button type="button" aria-pressed={whole} onClick={toggle}>{whole ? 'Back to the lens' : 'Show the whole leaf'}</button>
      </div>
    </div>
  );
}

/* ---------- the four steps ---------- */
const STEPS = [
  {
    title: 'It finds the leaf',
    text: 'Blurry or dark photos are sent back first. Then the app looks for a leaf and ignores photos that don’t have one.',
    tech: `YOLO11n found this leaf with ${SCAN.leafConfidence} confidence.`,
  },
  {
    title: 'It separates leaf from soil',
    text: 'The leaf is outlined so you can check that the app is looking at the right thing.',
    tech: 'The white line is the outline MobileSAM drew on this photo.',
  },
  {
    title: 'It names the disease',
    text: 'The photo is compared with every condition the app knows for that crop. If two are too close to call, it tells you so.',
    tech: 'MobileNetV3 reads the photo as 224 × 224 dots. Here those 50,176 dots are stacked by how sure it was.',
  },
  {
    title: 'It shows its reasons',
    text: 'The bright areas pushed the answer the most. If they sit on the damage, trust it more. If they sit on the soil, take another photo.',
    tech: 'Grad-CAM heatmap from the same scan.',
  },
];

function Walkthrough({ onTry }: { onTry: () => void }) {
  const [step, setStep] = useState(0);
  const items = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) setStep(items.current.indexOf(e.target as HTMLLIElement));
      }),
      { rootMargin: '-55% 0px -40% 0px' },
    );
    items.current.forEach((li) => li && observer.observe(li));
    return () => observer.disconnect();
  }, []);

  return (
    <section className="ls-walk" id="how">
      <h2>What happens to your photo</h2>
      <div className="ls-walkgrid">
        <div className="ls-stage" data-step={step}>
          <div className="s-anchor" />
          <svg viewBox="0 0 1000 750" role="img" aria-label={STEPS[step].title}>
            <image href={SCAN.photo} width="1000" height="750" />
            <image className="s-heat" href={SCAN.heat} width="1000" height="750" />
            <path className="s-mask" fillRule="evenodd" d={`M0 0H1000V750H0Z${SCAN.mask}`} />
            <path className="s-line" d={SCAN.mask} pathLength="1" />
            <path className="s-box" d="M14 130V14H130M870 14H986V130M986 594V708H870M130 708H14V594" />
          </svg>
          <dl className="s-bars" aria-hidden={step < 2}>
            {SCAN.classes.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}%</dd>
                <i style={{ '--v': value / 100 } as CSSProperties} />
              </div>
            ))}
          </dl>
        </div>
        <ol className="ls-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} ref={(li) => { items.current[i] = li; }} className={i === step ? 'on' : ''}>
              <div>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
                <p className="ls-tech">{s.tech}</p>
                {i === STEPS.length - 1 && <button type="button" className="ls-btn" onClick={onTry}>Scan this same leaf</button>}
              </div>
            </li>
          ))}
        </ol>
      </div>
      {/* Labels the 3D leaf carries around; the same facts are in the list above. */}
      <div className="ls-tags" aria-hidden="true">
        <p data-tag>Leaf, {SCAN.leafConfidence}</p>
        {SCAN.classes.map(([name, value]) => <p key={name} data-tag><b>{value}%</b>{name}</p>)}
        <p data-tag className="t-peak">This spot counted most</p>
      </div>
    </section>
  );
}

const LogoMark = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 15C6.4 7.5 14.6 4.5 21 6.75C19.1 14.25 11.6 18.75 3 15Z" />
    <path d="M3 15L1.6 16.4" />
    <circle cx="12" cy="11.25" r="3.2" />
  </svg>
);

/* ---------- page ---------- */
export function HomeExperience({ setView, onPickCrop, onTryPhoto }: HomeProps) {
  const { locale, setLocale, supportedLanguages } = useTranslation();
  const install = useInstallState();
  const [installHint, setInstallHint] = useState('');
  const [use3D, setUse3D] = useState(canUse3D);
  const [ready, setReady] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const engine = useRef<LeafEngine | null>(null);
  const advice = DISEASES_KNOWLEDGE_BASE['potato-early-blight'];
  const source = advice.sources?.[0];

  useEffect(() => {
    if (!use3D || !layer.current || !root.current) return;
    let cancelled = false;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    layer.current.appendChild(canvas);
    const page = root.current;
    import('./leafEngine')
      .then(({ createLeafEngine }) => (cancelled ? null : createLeafEngine(canvas, page)))
      .then((e) => {
        if (cancelled) {
          e?.dispose();
          return;
        }
        engine.current = e;
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setUse3D(false);
      });
    return () => {
      cancelled = true;
      engine.current?.dispose();
      engine.current = null;
      canvas.remove();
    };
  }, [use3D]);

  // The address bar holds the app's screen (#/scan), so section links scroll without touching it.
  const goTo = (id: string) => (e: MouseEvent) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
  };

  const onInstall = async () => {
    setInstallHint('');
    if (install.kind === 'installed') return setView('scan');
    if (install.kind === 'available') {
      await promptInstall();
      return;
    }
    if (install.kind === 'ios') {
      setInstallHint('On iPhone or iPad: tap the Share button, then “Add to Home Screen”.');
      return;
    }
    setView('offline');
  };

  return (
    <div ref={root} className={`ls${use3D ? ' is3d' : ''}${ready ? ' is-ready' : ''}`}>
      <div className="ls-gl" ref={layer} />

      <header className="ls-hero" id="top">
        <nav className="ls-nav" aria-label="Main">
          <a className="ls-logo" href="#top" onClick={goTo('top')}><LogoMark />LeafSight</a>
          <a className="ls-navlink" href="#how" onClick={goTo('how')}>How it works</a>
          <a className="ls-navlink" href="#crops" onClick={goTo('crops')}>Crops</a>
          <a className="ls-navlink" href="#advice" onClick={goTo('advice')}>Advice</a>
        </nav>
        <HeroLeaf flat={!use3D} onAll={(on) => engine.current?.showAll(on)} />
        <div className="ls-ask">
          <h1>What’s wrong with this leaf?</h1>
          <p>
            LeafSight looked at this photo and answered <strong>{SCAN.answer.toLowerCase()}, {SCAN.confidence} sure</strong>.
            {' '}Take a photo of your own leaf and it will tell you what it sees, and what to do about it.
          </p>
          <div className="ls-row">
            <button type="button" className="ls-btn" onClick={() => setView('scan')}>Scan a leaf</button>
            <a className="ls-text" href="#how" onClick={goTo('how')}>See how it works</a>
          </div>
        </div>
      </header>

      <Walkthrough onTry={() => onTryPhoto(SCAN.scanUrl, SCAN.crop)} />

      <section className="ls-crops" id="crops">
        <h2>Five crops it knows</h2>
        <p className="ls-lead">Each photo below was scanned by LeafSight, and this is what it answered. Choose a crop to scan your own.</p>
        <ul>
          {HOME_CROPS.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => onPickCrop(c.id)}>
                <span className="ls-cname">{c.name}<span lang="ml">{c.ml}</span></span>
                <span className="ls-cknows"><b>Recognises</b>{c.knows}</span>
                <span className="ls-cfound"><i>This leaf</i><b>{c.found}</b>{c.sure} sure</span>
                <img src={c.photo} alt={`${c.name} leaf with ${c.found.toLowerCase()}`} width="240" height="240" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="ls-advice" id="advice">
        <h2>Then it tells you what to do</h2>
        <p className="ls-lead">This is the advice that comes with the potato leaf above.</p>
        <div className="ls-cols">
          <div>
            <h3>Do this now</h3>
            <ul>{advice.generalManagement.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
          <div>
            <h3>Look for</h3>
            <ul>{advice.commonSymptoms.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        </div>
        {source && (
          <p className="ls-src">Checked against <a href={source.url} target="_blank" rel="noreferrer">{source.publisher}</a>.</p>
        )}
      </section>

      <section className="ls-lang" id="languages">
        <h2>Use it in your language</h2>
        <p className="ls-lead">Tap a language to switch the app’s menus and buttons.</p>
        <ul>
          {supportedLanguages.map((l) => (
            <li key={l.code}>
              <button type="button" lang={l.code} dir={l.dir} title={l.name} aria-label={l.name} aria-pressed={locale === l.code} onClick={() => setLocale(l.code)}>
                {l.nativeName}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="ls-more">
        <h2>After the scan</h2>
        <dl>
          <div>
            <dt><button type="button" onClick={() => setView('offline')}>Work without signal</button></dt>
            <dd>Download a crop once and scan it in the field with no internet.</dd>
          </div>
          <div>
            <dt><button type="button" onClick={() => setView('diary')}>Keep a plant diary</button></dt>
            <dd>Follow a plant from the first spot, with reminders to check it again.</dd>
          </div>
          <div>
            <dt><button type="button" onClick={() => setView('agrichat')}>Ask AgriChat</button></dt>
            <dd>Ask follow-up questions about the result in plain words.</dd>
          </div>
        </dl>
        <p className="ls-honest">
          LeafSight is a second opinion, not a final diagnosis. It can be wrong, more often on messy field photos than on clear ones.
          Check with your agriculture officer before you spray.
        </p>
      </section>

      <section className="ls-end">
        <svg className="ls-endleaf" viewBox="0 0 1000 750" aria-hidden="true">
          <clipPath id="ls-edge2"><path d={LEAF_EDGE} /></clipPath>
          <image href={SCAN.heat} width="1000" height="750" clipPath="url(#ls-edge2)" />
        </svg>
        <h2>Got a leaf that worries you?</h2>
        <div className="ls-row">
          <button type="button" className="ls-btn" onClick={() => setView('scan')}>Scan a leaf</button>
          <button type="button" className="ls-text" onClick={onInstall}>{install.kind === 'installed' ? 'Open the app' : 'Install the app'}</button>
        </div>
        {installHint && <p role="status">{installHint}</p>}
        <footer>
          <p>Final-year project, Department of Computer Science and Engineering, Amal Jyothi College of Engineering, 2026.</p>
          <p>Leaf photos: Tanzania farm photos (Zenodo 8286529), Tanzania banana photos (Harvard Dataverse LQUWXW), PlantDoc, Project-AgML, and the Chilli Leaf Disease Classification Dataset (Mendeley).</p>
        </footer>
      </section>
    </div>
  );
}

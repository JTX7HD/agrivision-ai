import { useState } from 'react';
import { CROPS, FEATURES, PLANS, PLAN_TABS, SAMPLE, CHAPTERS, type PlanKey } from './homeData';
import { homeStore } from './store';
import { CountUp, Reveal, Split } from './ui';
import { useFront } from './useFront';

const Chapter = ({ id, right = false, className = '', children }: { id: string; right?: boolean; className?: string; children: React.ReactNode }) => (
  <section className={`ch ${right ? 'r' : ''} ${className}`.trim()} id={id} data-name={CHAPTERS.find((c) => c.id === id)?.name}>
    {children}
  </section>
);

type Go = (id: string) => void;

export function ChapterHero({ ready, go, onScan }: { ready: boolean; go: Go; onScan: () => void }) {
  return (
    <Chapter id="hero" className="hero">
      <Reveal hold released={ready}>
        <p className="lab">A story from a Kerala field</p>
        <Split as="h1" text="Every leaf tells a story. AgriVision reads it." />
        <p className="lead">Snap a photo of a sick leaf. Our AI finds it, traces the damage, names the disease, shows you why — and tells you exactly what to do next.</p>
        <div className="row">
          <button type="button" className="btn p mag" onClick={onScan}>Scan your first leaf</button>
          <a className="btn g mag" href="#crops" onClick={(e) => { e.preventDefault(); go('crops'); }}>Begin the story</a>
        </div>
        <div className="cue"><i />Scroll to begin</div>
      </Reveal>
    </Chapter>
  );
}

const subscribeFront = (l: () => void) => {
  homeStore.listeners.add(l);
  return () => { homeStore.listeners.delete(l); };
};
const getFront = () => homeStore.front;

export function ChapterCrops() {
  const [pick, setPick] = useState(-1);
  const front = useFront(subscribeFront, getFront);
  return (
    <Chapter id="crops">
      <Reveal>
        <p className="lab">Chapter one · The field</p>
        <Split text="Five crops. One village. Thousands of leaves to watch." />
        <p className="lead">From banana groves to chilli beds, AgriVision knows the crops Kerala grows. Tap one to bring its leaf forward.</p>
        <div className="crops">
          {CROPS.map((c, i) => (
            <button
              key={c.n}
              type="button"
              aria-pressed={pick === i}
              className={front === i ? 'front' : undefined}
              onClick={() => {
                const next = pick === i ? -1 : i;
                homeStore.cropPick = next;
                setPick(next);
              }}
            >
              <strong>{c.n}</strong><span className="ml">{c.m}</span><small>{c.d}</small>
            </button>
          ))}
        </div>
        <p style={{ fontSize: 13, color: 'var(--muted)', margin: '14px 0 0' }}>Common problems listed for each crop.</p>
      </Reveal>
    </Chapter>
  );
}

export function ChapterRain() {
  return (
    <Chapter id="rain" right>
      <Reveal>
        <p className="lab">Chapter two · The rain</p>
        <Split text="Then the monsoon settles in." />
        <p className="lead">Warm, wet weeks are perfect for fungi. Spores land, ride the raindrops from leaf to leaf, and the first spots appear quietly under the canopy.</p>
      </Reveal>
    </Chapter>
  );
}

export function ChapterWorry() {
  return (
    <Chapter id="worry">
      <Reveal>
        <p className="lab">Chapter three · The worry</p>
        <Split text="A farmer walks the rows — and stops." />
        <p className="lead">Brown rings that weren't there yesterday. Ask a neighbour, wait days for an expert, or guess — and a wrong guess can cost the season.</p>
        <div className="bub"><p>Is it a fungus, or the soil?</p><p>Should I spray today?</p><p>Which spray — and how much?</p></div>
      </Reveal>
    </Chapter>
  );
}

export function ChapterSnap() {
  const steps: Array<[string, string]> = [
    ['Pick your crop', 'Choosing first narrows the search and sharpens the answer.'],
    ['Point and shoot', 'The app checks blur and light, and asks for a retake if needed.'],
    ['Four AI steps begin', "Find, trace, read, explain. Here's what happens next."],
  ];
  return (
    <Chapter id="snap" right>
      <Reveal>
        <p className="lab">Chapter four · The snap</p>
        <Split text="One photo. That's all it takes." />
        <ol className="steps">
          {steps.map(([h, p], i) => (
            <li key={h}><b>{i + 1}</b><div><h3>{h}</h3><p>{p}</p></div></li>
          ))}
        </ol>
      </Reveal>
    </Chapter>
  );
}

export function ChapterFind() {
  return (
    <Chapter id="find">
      <Reveal>
        <p className="lab">Chapter five · Find the leaf</p>
        <Split text="First, it finds the leaf." />
        <p className="lead">A YOLO11 detector scans the photo and draws a box around every leaf — ignoring soil, fingers, sky and shadows.</p>
        {/* TODO(real data): sample confidence, not a live model output */}
        <span className="tag">Detected <b>leaf</b> · {SAMPLE.detectConfidence} confidence (sample)</span>
      </Reveal>
    </Chapter>
  );
}

export function ChapterTrace() {
  return (
    <Chapter id="trace" right>
      <Reveal>
        <p className="lab">Chapter six · Trace the damage</p>
        <Split text="Then it traces every spot." />
        <p className="lead">SAM segmentation cuts the leaf away from the background and outlines each lesion pixel by pixel, so the model studies only what matters.</p>
        {/* TODO(real data): sample lesion count */}
        <span className="tag"><b>{SAMPLE.lesionCount}</b> lesions outlined (sample)</span>
      </Reveal>
    </Chapter>
  );
}

export function ChapterRead() {
  return (
    <Chapter id="read">
      <Reveal>
        <p className="lab">Chapter seven · Read the pattern</p>
        <Split text="The leaf becomes data." />
        <p className="lead">A lightweight MobileNetV3 classifier turns colour, texture and shape into numbers, layer by layer, and matches them against every disease it has learned.</p>
      </Reveal>
    </Chapter>
  );
}

export function ChapterWhy() {
  return (
    <Chapter id="why" right>
      <Reveal>
        <p className="lab">Chapter eight · Show its reasoning</p>
        <Split text="And it shows you why." />
        <p className="lead">LIME lights up the exact patches that drove the decision. Warm means “this is what I saw.” No black box — farmers and experts can check the AI's work.</p>
        <div className="heat" aria-hidden="true" />
        <div className="heatl"><span>Ignored</span><span>Decisive</span></div>
      </Reveal>
    </Chapter>
  );
}

export function ChapterAnswer() {
  return (
    <Chapter id="answer">
      <Reveal>
        <p className="lab">Chapter nine · The answer</p>
        <Split text="Seconds later, the leaf has a name." />
        {/* TODO(real data): this whole result card is a sample, not a real diagnosis */}
        <div className="res">
          <div className="top"><span>{SAMPLE.crop}</span><span>Sample result</span></div>
          <h3>{SAMPLE.disease}</h3>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, fontSize: 15, marginTop: 10 }}>
            <span>Confidence</span><span><CountUp to={SAMPLE.confidencePct} />%</span>
          </div>
          <div className="meter"><div style={{ ['--w' as string]: `${SAMPLE.confidencePct}%` }} /></div>
          {SAMPLE.alternatives.map(([name, pct]) => (
            <div className="alt" key={name}><span>{name}</span><span>{pct}</span></div>
          ))}
        </div>
        <p style={{ fontSize: 14, color: 'var(--muted)', margin: '14px 0 0' }}>Not sure? It says so, and asks for a clearer photo.</p>
      </Reveal>
    </Chapter>
  );
}

const tick = (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--acc)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

export function ChapterCure() {
  const [plan, setPlan] = useState<PlanKey>('organic');
  return (
    <Chapter id="cure" right>
      <Reveal>
        <p className="lab">Chapter ten · The cure</p>
        <Split text="Then it tells you what to do — and the leaf heals." />
        <p className="lead">Organic first, chemical when needed, and how to stop it coming back. In English or <span className="ml">മലയാളം</span>.</p>
        <div className="tabs" role="tablist" aria-label="Treatment type">
          {PLAN_TABS.map((tab, i) => (
            <button
              key={tab.key}
              role="tab"
              id={`t-${tab.key}`}
              type="button"
              aria-selected={plan === tab.key}
              aria-controls="plan"
              tabIndex={plan === tab.key ? 0 : -1}
              onClick={() => setPlan(tab.key)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                const n = PLAN_TABS[(i + (e.key === 'ArrowRight' ? 1 : PLAN_TABS.length - 1)) % PLAN_TABS.length];
                setPlan(n.key);
                document.getElementById(`t-${n.key}`)?.focus();
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {/* TODO(real data): sample treatment steps; the real advice comes from the disease library */}
        <ul id="plan" role="tabpanel" aria-labelledby={`t-${plan}`} key={plan}>
          {PLANS[plan].map((s) => <li key={s}>{tick}<span>{s}</span></li>)}
        </ul>
        <p className="note">Always follow the product label and your local agricultural officer's advice.</p>
      </Reveal>
    </Chapter>
  );
}

export function ChapterHarvest() {
  return (
    <Chapter id="harvest">
      <Reveal className="head">
        <p className="lab">Chapter eleven · The harvest</p>
        <Split text="Weeks later, every field is green again." />
        <p className="lead" style={{ marginInline: 'auto' }}>Tomato, potato, maize, banana and chilli — and AgriVision keeps watch over all of them.</p>
      </Reveal>
      <div className="grid">
        {FEATURES.map(([title, text, path]) => (
          <Reveal key={title}>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="var(--acc)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
            <h3>{title}</h3>
            <p>{text}</p>
          </Reveal>
        ))}
      </div>
    </Chapter>
  );
}

export function ChapterCta({ onScan, onInstall, installLabel, installHint }: { onScan: () => void; onInstall: () => void; installLabel: string; installHint: string }) {
  return (
    <Chapter id="cta">
      <Reveal>
        <p className="lab">Epilogue</p>
        <Split text="Dusk falls. Tomorrow, your field tells its story." />
        <p className="lead" style={{ marginInline: 'auto' }}>Point your camera at a leaf and let AgriVision read the next chapter.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn p mag" onClick={onScan}>Scan a leaf now</button>
          <button type="button" className="btn g mag" onClick={onInstall}>{installLabel}</button>
        </div>
        {installHint && <p className="install-hint" role="status">{installHint}</p>}
      </Reveal>
    </Chapter>
  );
}

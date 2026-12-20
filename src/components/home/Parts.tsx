import { CHAPTERS } from './homeData';
import { LEAF_ICON } from './ui';

type Go = (id: string) => void;

const link = (go: Go, id: string) => ({
  href: `#${id}`,
  onClick: (e: React.MouseEvent) => {
    e.preventDefault();
    go(id);
  },
});

export function Loader({ pctRef }: { pctRef: React.RefObject<HTMLSpanElement | null> }) {
  return (
    <div id="loader" role="status" aria-live="polite">
      <svg width="84" height="96" viewBox="0 0 100 112" aria-hidden="true">
        <path d="M50 6C84 32 94 64 50 106C6 64 16 32 50 6Z" />
        <path d="M50 16V104M50 40L34 28M50 40L66 28M50 62L30 48M50 62L70 48M50 84L36 72M50 84L64 72" />
      </svg>
      <p><span ref={pctRef}>0</span>%</p>
      <small>Growing the field…</small>
    </div>
  );
}

export function Nav({ go, onScan }: { go: Go; onScan: () => void }) {
  return (
    <nav className="top" aria-label="Main">
      <a className="logo" {...link(go, 'hero')}>{LEAF_ICON(26)}AgriVision AI</a>
      <div className="links">
        <a {...link(go, 'crops')}>Crops</a>
        <a {...link(go, 'find')}>How the AI works</a>
        <a {...link(go, 'cure')}>Treatments</a>
        <a
          className="btn p"
          href="#/scan"
          onClick={(e) => {
            e.preventDefault();
            onScan();
          }}
        >
          Scan a leaf
        </a>
      </div>
    </nav>
  );
}

export function ChapterRail({ go }: { go: Go }) {
  return (
    <ul id="rail" aria-label="Chapters">
      {CHAPTERS.map((c) => (
        <li key={c.id}>
          <a {...link(go, c.id)}>
            <span>{c.name}</span>
            <i />
          </a>
        </li>
      ))}
    </ul>
  );
}

export function PipelineHUD() {
  return (
    <div id="hud" aria-hidden="true">
      <span>YOLO11<small>Detect</small></span><i />
      <span>SAM<small>Segment</small></span><i />
      <span>MobileNetV3<small>Classify</small></span><i />
      <span>LIME<small>Explain</small></span>
    </div>
  );
}

export function Footer({ go }: { go: Go }) {
  return (
    <footer>
      <div className="inner">
        <a className="logo" style={{ color: 'var(--ink)' }} {...link(go, 'hero')}>{LEAF_ICON(24)}AgriVision AI</a>
        <nav aria-label="Footer">
          <a {...link(go, 'crops')}>Crops</a>
          <a {...link(go, 'find')}>How the AI works</a>
          <a {...link(go, 'cure')}>Treatments</a>
          <a {...link(go, 'harvest')}>Features</a>
        </nav>
      </div>
      <div className="stack">
        <span>YOLO11 · SAM · MobileNetV3 · LIME · Progressive Web App</span>
        <span>Final-year project, Dept. of CSE, Amal Jyothi College of Engineering · © 2026</span>
      </div>
    </footer>
  );
}

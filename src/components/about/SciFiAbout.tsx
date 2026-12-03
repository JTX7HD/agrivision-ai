import React, { useEffect, useRef } from "react";
import "./scifi.css";
import { Camera, Crosshair, Layers, Cpu, Sparkles, Download, ExternalLink, FileText } from "lucide-react";

/* ---------------------------------------------------------
   Sci-fi About page.
   Everything visual is driven by one scroll loop that writes CSS variables:
     --p   page progress through this section (0..1)  -> hero rings, HUD meter
     --g   per-plant growth (0..1)                     -> stems draw, leaves unfold
     --lp  pipeline progress (0..1)                    -> timeline fill, steps light up
   Plants also sway and drift at different depths (parallax).
   With "reduce motion" turned on, plants are shown fully grown and still.
   All figures shown are real app facts (crop and condition counts come from CROPS_DATA).
--------------------------------------------------------- */

export interface SciFiCrop {
  id: string;
  icon: string;
  label: string;
  scientificName: string;
  supported: boolean;
  count: number;
}

interface SciFiAboutProps {
  title: string;
  desc: string;
  howScanWorks: string;
  methodology: string;
  researchBasis: string;
  researchDesc: string;
  crops: SciFiCrop[];
  reportPdf: string;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/* ---------- Procedural plant ---------- */

interface PlantSpec {
  side: "left" | "right";
  x: string; // CSS offset from that side
  h: string; // CSS height
  depth: number; // parallax strength
  phase: number; // sway phase
  bend: number; // stem curvature
  leaves: number;
  start: number; // growth already present at top of page
  speed: number; // growth per unit of scroll progress
  tone: "lime" | "cyan";
  className?: string;
  opacity?: number;
}

const PLANTS: PlantSpec[] = [
  { side: "left", x: "-1.5rem", h: "82svh", depth: 0.5, phase: 0, bend: 38, leaves: 9, start: 0.35, speed: 1.6, tone: "lime" },
  { side: "left", x: "5.5rem", h: "48svh", depth: 1.1, phase: 1.9, bend: -26, leaves: 6, start: 0.1, speed: 2.2, tone: "cyan", className: "hidden md:block" },
  { side: "right", x: "-2rem", h: "90svh", depth: 0.7, phase: 0.8, bend: -42, leaves: 10, start: 0.3, speed: 1.4, tone: "lime" },
  { side: "right", x: "6rem", h: "54svh", depth: 1.3, phase: 2.6, bend: 30, leaves: 7, start: 0.05, speed: 2.4, tone: "cyan", className: "hidden md:block" },
  { side: "left", x: "38%", h: "70svh", depth: 0.25, phase: 3.4, bend: 18, leaves: 8, start: 0.2, speed: 1.2, tone: "lime", className: "hidden lg:block", opacity: 0.16 },
];

function bezier(t: number, p0: number, p1: number, p2: number) {
  return (1 - t) * (1 - t) * p0 + 2 * (1 - t) * t * p1 + t * t * p2;
}

function Plant({ spec, index }: { spec: PlantSpec; index: number }) {
  const W = 200;
  const H = 600;
  const p0 = { x: W / 2, y: H };
  const p1 = { x: W / 2 + spec.bend, y: H * 0.5 };
  const p2 = { x: W / 2 - spec.bend * 0.4, y: 30 };
  const stem = `M${p0.x} ${p0.y} Q${p1.x} ${p1.y} ${p2.x} ${p2.y}`;
  const colour = spec.tone === "lime" ? "var(--sf-lime)" : "var(--sf-cyan)";

  const leaves = Array.from({ length: spec.leaves }, (_, i) => {
    const t = 0.14 + (i / spec.leaves) * 0.8;
    const x = bezier(t, p0.x, p1.x, p2.x);
    const y = bezier(t, p0.y, p1.y, p2.y);
    const left = i % 2 === 0;
    const size = 1.15 - t * 0.7;
    const angle = left ? -152 + t * 40 : -28 - t * 40;
    return { t, x, y, angle, size, left, i };
  });

  return (
    <div
      data-plant={index}
      className={`sf-plant ${spec.className ?? ""}`}
      style={{ [spec.side]: spec.x, height: spec.h, aspectRatio: `${W} / ${H}`, color: colour, ...(spec.opacity !== undefined ? { opacity: spec.opacity } : {}) } as React.CSSProperties}
      aria-hidden
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full overflow-visible">
        <path d={stem} pathLength={1} className="sf-stem" />
        <path d={stem} pathLength={1} className="sf-stem sf-stem-glow" />
        {leaves.map((l) => (
          <g key={l.i} transform={`translate(${l.x} ${l.y}) rotate(${l.angle})`}>
            <g className="sf-leaf" style={{ "--at": (l.t * 0.85).toFixed(3), "--fl": `${(l.i % 3) * 0.6}s` } as React.CSSProperties}>
              <g transform={`scale(${l.size})`}>
                <path d="M0 0 C14 -16 46 -20 72 0 C46 20 14 16 0 0 Z" className="sf-leaf-body" />
                <path d="M2 0 L66 0" className="sf-leaf-vein" />
                <path d="M20 0 L30 -9 M36 0 L46 -10 M20 0 L30 9 M36 0 L46 10" className="sf-leaf-vein" />
              </g>
            </g>
          </g>
        ))}
        <circle cx={p2.x} cy={p2.y} r="3.5" className="sf-bud" />
      </svg>
    </div>
  );
}

/* ---------- Scroll engine ---------- */

function useSciFiScroll(rootRef: React.RefObject<HTMLDivElement | null>, pipeRef: React.RefObject<HTMLOListElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const plants = Array.from(root.querySelectorAll<HTMLElement>("[data-plant]"));
    const spores = Array.from(root.querySelectorAll<HTMLElement>("[data-spore]"));
    const meterLabel = root.querySelector<HTMLElement>(".sf-meter-label");
    let frame = 0;

    const update = () => {
      frame = 0;
      const rect = root.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = clamp01(-rect.top / Math.max(1, rect.height - vh));
      root.style.setProperty("--p", p.toFixed(4));
      if (meterLabel) meterLabel.textContent = `${String(Math.round(p * 100)).padStart(3, "0")}%`;

      plants.forEach((el) => {
        const s = PLANTS[Number(el.dataset.plant)];
        const g = reduce ? 1 : clamp01(s.start + p * s.speed);
        const sway = reduce ? 0 : Math.sin(p * Math.PI * 5 + s.phase) * 5 * s.depth;
        const lift = reduce ? 0 : -p * 140 * s.depth;
        el.style.setProperty("--g", g.toFixed(4));
        el.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0) rotate(${sway.toFixed(2)}deg)`;
      });

      spores.forEach((el, i) => {
        const depth = 0.4 + (i % 5) * 0.3;
        const y = reduce ? 0 : -((p * 900 * depth) % 1200);
        el.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      });

      const pipe = pipeRef.current;
      if (pipe) {
        const r = pipe.getBoundingClientRect();
        const lp = reduce ? 1 : clamp01((vh * 0.75 - r.top) / Math.max(1, r.height));
        pipe.style.setProperty("--lp", lp.toFixed(4));
        pipe.querySelectorAll<HTMLElement>("[data-step]").forEach((step, i, all) => {
          step.toggleAttribute("data-lit", lp >= i / all.length + 0.02);
        });
      }
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    // Reveal blocks once as they enter the screen.
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add("is-in")),
      { threshold: 0.15 }
    );
    root.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));

    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      io.disconnect();
    };
  }, [rootRef, pipeRef]);
}

/* ---------- Small pieces ---------- */

function Kicker({ n, label }: { n: string; label: string }) {
  return (
    <p className="sf-mono text-[11px] tracking-[0.28em] uppercase text-[var(--sf-cyan)] flex items-center gap-3">
      <span className="text-[var(--sf-lime)]">// {n}</span>
      <span className="h-px w-10 bg-gradient-to-r from-[var(--sf-cyan)] to-transparent" />
      {label}
    </p>
  );
}

function HudPanel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`sf-panel ${className}`}>
      <span className="sf-corner sf-corner-tl" />
      <span className="sf-corner sf-corner-tr" />
      <span className="sf-corner sf-corner-bl" />
      <span className="sf-corner sf-corner-br" />
      {children}
    </div>
  );
}

function SpecimenScanner() {
  return (
    <div className="relative w-full max-w-[380px] aspect-square mx-auto" aria-hidden>
      <div className="sf-ring sf-ring-outer" />
      <div className="sf-ring sf-ring-mid" />
      <div className="sf-ring sf-ring-inner" />
      <svg viewBox="0 0 200 200" className="absolute inset-[16%] w-[68%] h-[68%] sf-specimen">
        <defs>
          <linearGradient id="sf-leaf-fill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="var(--sf-lime)" stopOpacity="0.35" />
            <stop offset="1" stopColor="var(--sf-cyan)" stopOpacity="0.08" />
          </linearGradient>
        </defs>
        <path d="M100 186 C100 150 100 120 100 30" className="sf-spec-line" />
        <path d="M100 30 C150 50 176 100 150 150 C132 176 112 182 100 186 C88 182 68 176 50 150 C24 100 50 50 100 30 Z" className="sf-spec-body" />
        {[60, 85, 110, 135].map((y, i) => (
          <g key={y}>
            <path d={`M100 ${y + 10} Q${126 + i * 2} ${y - 4} ${146 - i * 4} ${y - 14}`} className="sf-spec-vein" />
            <path d={`M100 ${y + 10} Q${74 - i * 2} ${y - 4} ${54 + i * 4} ${y - 14}`} className="sf-spec-vein" />
          </g>
        ))}
        <circle cx="128" cy="96" r="9" className="sf-spec-hit" />
        <circle cx="72" cy="128" r="6" className="sf-spec-hit sf-spec-hit-2" />
      </svg>
      <div className="sf-scanbeam" />
      <Crosshair className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[var(--sf-cyan)] opacity-60" size={26} strokeWidth={1.2} />
      <span className="sf-mono sf-tag left-0 top-6">LEAF DETECTED</span>
      <span className="sf-mono sf-tag right-0 bottom-10">INPUT 224 × 224</span>
    </div>
  );
}

/* ---------- Page ---------- */

export function SciFiAbout(props: SciFiAboutProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pipeRef = useRef<HTMLOListElement>(null);
  useSciFiScroll(rootRef, pipeRef);

  const online = props.crops.filter((c) => c.supported);
  const conditions = online.reduce((sum, c) => sum + c.count, 0);

  const steps = [
    { icon: Camera, name: "Your photo", tech: "QUALITY GATE", d: "The photo is checked for blur and lighting before anything else runs." },
    { icon: Crosshair, name: "Find the leaf", tech: "YOLO11", d: "A leaf detector confirms there is a leaf in the frame." },
    { icon: Layers, name: "Separate leaf", tech: "MOBILESAM · ON REQUEST", d: "Cuts the leaf from its background when you open the technical view." },
    { icon: Cpu, name: "Check for disease", tech: "CROP CLASSIFIER", d: "A model trained for your crop runs on your phone and scores each condition." },
    { icon: Sparkles, name: "Guidance", tech: "RESULT + CONFIDENCE", d: "You get the likely condition, how sure the AI is, and what to do next." },
  ];

  const stack = [
    { t: "YOLO11", d: "Locates the leaf within the photo." },
    { t: "MobileSAM", d: "Separates the leaf from its background." },
    { t: "MobileNetV3 · YOLO-cls", d: "Crop classifiers that identify the likely condition, on-device." },
    { t: "LIME", d: "Highlights which parts of the leaf influenced the result." },
  ];

  return (
    <div ref={rootRef} className="sf-root relative isolate overflow-clip">
      {/* Living background: sticky layer that stays on screen while you scroll this page */}
      <div className="sticky top-0 h-[100svh] -mb-[100svh] pointer-events-none z-0" aria-hidden>
        <div className="sf-grid absolute inset-0" />
        <div className="sf-glow absolute inset-0" />
        {Array.from({ length: 22 }, (_, i) => (
          <span
            key={i}
            data-spore
            className="sf-spore"
            style={{ left: `${(i * 37) % 100}%`, top: `${40 + ((i * 53) % 90)}%`, animationDelay: `${(i % 7) * 0.7}s` }}
          />
        ))}
        {PLANTS.map((s, i) => <Plant key={i} spec={s} index={i} />)}
        <div className="sf-meter hidden lg:flex">
          <span className="sf-mono">SCAN</span>
          <span className="sf-meter-track"><span className="sf-meter-fill" /></span>
          <span className="sf-mono sf-meter-label" />
        </div>
        <div className="sf-scanlines absolute inset-0" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto px-5 sm:px-8">
        {/* HERO */}
        <section className="min-h-[92svh] grid lg:grid-cols-[1.15fr_1fr] items-center gap-10 pt-14 pb-16">
          <div data-reveal className="sf-reveal">
            <p className="sf-mono text-[11px] tracking-[0.32em] uppercase text-[var(--sf-cyan)]">
              <span className="sf-blink mr-2 inline-block w-1.5 h-1.5 rounded-full bg-[var(--sf-lime)] align-middle" />
              AgriVision // Field intelligence system
            </p>
            <h1 className="mt-5 text-4xl sm:text-6xl font-extrabold leading-[1.02] tracking-tight text-white">
              {props.title.split(" ").slice(0, -1).join(" ")}{" "}
              <span className="sf-gradient-text">{props.title.split(" ").slice(-1)}</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-white/65 max-w-xl leading-relaxed">{props.desc}</p>

            <dl className="mt-9 grid grid-cols-2 gap-px bg-white/10 border border-white/10 rounded-2xl overflow-hidden max-w-xl">
              {[
                { k: "Crops online", v: String(online.length).padStart(2, "0") },
                { k: "Conditions", v: String(conditions) },
                { k: "Inference", v: "On-device" },
                { k: "Network", v: "Optional" },
              ].map((s) => (
                <div key={s.k} className="bg-[#06130c]/80 backdrop-blur px-4 py-3">
                  <dt className="sf-mono text-[10px] tracking-[0.2em] uppercase text-white/40">{s.k}</dt>
                  <dd className="mt-1 font-display text-lg font-bold text-[var(--sf-lime)]">{s.v}</dd>
                </div>
              ))}
            </dl>
            <p className="sf-mono mt-3 text-[10px] tracking-[0.18em] uppercase text-white/35">
              Network optional after each crop's first scan · scroll to explore ↓
            </p>
          </div>
          <div data-reveal className="sf-reveal sf-delay-1">
            <SpecimenScanner />
          </div>
        </section>

        {/* PIPELINE */}
        <section className="py-16 sm:py-24">
          <div data-reveal className="sf-reveal">
            <Kicker n="01" label="Scan sequence" />
            <h2 className="mt-4 text-3xl sm:text-4xl font-extrabold text-white">{props.howScanWorks}</h2>
          </div>
          <ol ref={pipeRef} className="sf-pipe relative mt-12 pl-12 sm:pl-16 space-y-6">
            <span className="sf-pipe-track" aria-hidden />
            <span className="sf-pipe-fill" aria-hidden />
            {steps.map((s, i) => (
              <li key={s.name} data-step className="sf-step relative">
                <span className="sf-node" aria-hidden>
                  <s.icon size={15} strokeWidth={1.8} />
                </span>
                <HudPanel className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className="sf-mono text-[11px] text-white/35">{String(i + 1).padStart(2, "0")}</span>
                    <h3 className="text-lg font-bold text-white">{s.name}</h3>
                    <span className="sf-mono text-[10px] tracking-[0.22em] text-[var(--sf-cyan)]">{s.tech}</span>
                  </div>
                  <p className="mt-2 text-sm text-white/60 leading-relaxed">{s.d}</p>
                </HudPanel>
              </li>
            ))}
          </ol>
        </section>

        {/* CROPS */}
        <section className="py-16 sm:py-24">
          <div data-reveal className="sf-reveal">
            <Kicker n="02" label="Crop matrix" />
            <h2 className="mt-4 text-3xl sm:text-4xl font-extrabold text-white">Crop coverage</h2>
            <p className="mt-2 text-white/55">Supported today and on the roadmap.</p>
          </div>
          <div className="mt-10 grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {props.crops.map((c, i) => (
              <div key={c.id} data-reveal className="sf-reveal" style={{ transitionDelay: `${i * 70}ms` }}>
                <HudPanel className={`sf-crop p-4 sm:p-5 h-full ${c.supported ? "" : "sf-crop-off"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-3xl sf-crop-icon">{c.icon}</span>
                    <span className={`sf-mono text-[9px] sm:text-[10px] tracking-[0.2em] px-2 py-1 rounded-full border ${c.supported ? "text-[var(--sf-lime)] border-[var(--sf-lime)]/40 bg-[var(--sf-lime)]/10" : "text-white/40 border-white/15"}`}>
                      {c.supported ? "ONLINE" : "QUEUED"}
                    </span>
                  </div>
                  <p className="mt-5 font-bold text-white">{c.label}</p>
                  <p className="text-xs italic text-white/40">{c.scientificName}</p>
                  <p className="sf-mono mt-3 text-[10px] tracking-[0.18em] uppercase text-white/45">
                    {c.supported ? `${c.count} conditions` : "Coming soon"}
                  </p>
                </HudPanel>
              </div>
            ))}
          </div>
        </section>

        {/* MODEL STACK */}
        <section className="py-16 sm:py-24">
          <div data-reveal className="sf-reveal">
            <Kicker n="03" label="Model stack" />
            <h2 className="mt-4 text-3xl sm:text-4xl font-extrabold text-white">{props.methodology}</h2>
          </div>
          <div className="mt-10 grid sm:grid-cols-2 gap-3 sm:gap-4">
            {stack.map((m, i) => (
              <div key={m.t} data-reveal className="sf-reveal" style={{ transitionDelay: `${i * 80}ms` }}>
                <HudPanel className="p-5 h-full">
                  <p className="sf-mono text-[13px] font-semibold text-[var(--sf-lime)]">
                    <span className="text-white/30">&gt;_ </span>{m.t}
                  </p>
                  <p className="mt-2 text-sm text-white/60">{m.d}</p>
                </HudPanel>
              </div>
            ))}
          </div>
          <div data-reveal className="sf-reveal mt-4">
            <HudPanel className="p-5 sm:p-6 sf-panel-cyan">
              <p className="sf-mono text-[10px] tracking-[0.24em] uppercase text-[var(--sf-cyan)]">{props.researchBasis}</p>
              <p className="mt-2 text-sm text-white/65 leading-relaxed">{props.researchDesc}</p>
            </HudPanel>
          </div>
        </section>

        {/* DOCUMENTATION */}
        <section className="pt-16 sm:pt-24 pb-24">
          <div data-reveal className="sf-reveal">
            <Kicker n="04" label="Documentation" />
          </div>
          <div data-reveal className="sf-reveal mt-8">
            <HudPanel className="p-6 sm:p-8">
              <div className="flex items-start gap-4">
                <span className="w-11 h-11 rounded-2xl border border-[var(--sf-lime)]/40 bg-[var(--sf-lime)]/10 text-[var(--sf-lime)] flex items-center justify-center shrink-0">
                  <FileText size={20} />
                </span>
                <div className="min-w-0">
                  <h2 className="text-xl font-bold text-white">Project report & technical specification</h2>
                  <p className="text-sm text-white/60 mt-1 leading-relaxed">
                    The complete 56-page B.Tech capstone report (APJ Abdul Kalam Technological University) covering requirements,
                    architecture, MobileNetV3 / YOLO models, image-quality gating and LIME explainability.
                  </p>
                  <div className="flex flex-wrap gap-2 mt-5">
                    <a href={props.reportPdf} download="AgriVision_AI_Project_Report.pdf" className="sf-btn sf-btn-primary">
                      <Download size={14} /> Report PDF · 3.8 MB
                    </a>
                    <a href="/project_report.html" target="_blank" rel="noopener noreferrer" className="sf-btn">
                      <ExternalLink size={14} /> Read online
                    </a>
                    <a href="/AgriVision_AI_Implementation_Report.md" download="AgriVision_AI_Implementation_Report.md" className="sf-btn sf-btn-ghost">
                      <FileText size={14} /> Technical spec (.md)
                    </a>
                  </div>
                </div>
              </div>
            </HudPanel>
          </div>
        </section>
      </div>
    </div>
  );
}

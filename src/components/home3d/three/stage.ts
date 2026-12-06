/**
 * ProduceStage: one fixed, transparent, non-interactive WebGL canvas that draws the
 * tomato, chilli and potato on top of the home page.
 *
 * Where each object sits is decided by the page, not by hard-coded keyframes: sections
 * place empty "anchor" elements (`[data-produce-anchor="tomato"]`). Every frame the stage
 * finds, for each object, the two anchors bracketing the middle of the viewport and eases
 * between them. As the user scrolls, the produce travels from the hero into the crop cards,
 * the scanner frame, the phone mock-up, and so on — normal scrolling, never hijacked.
 * Springs give the movement weight; idle float, pointer parallax and hover spin sit on top.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  QUALITY, createLeaf, createProduce, disposeObject, releaseShadowTexture, shadowBlob, type ProduceKind,
} from './produce';
import { createHeroLeaf, type HeroLeaf } from './heroLeaf';

/** The three produce plus the storytelling leaf. */
export type StageKind = ProduceKind | 'leaf';

export type StageTier = 'high' | 'mid';

export interface StageOptions {
  canvas: HTMLCanvasElement;
  tier: StageTier;
  onReady?: () => void;
  /** Called when the GPU context is lost or the device can't keep up; caller should switch to static images. */
  onFail?: (reason: string) => void;
}

interface Anchor {
  el: HTMLElement;
  ghost: boolean;
}

/** Per-anchor values are read live every frame, so chapters can animate them while pinned. */
const num = (v: string | undefined, d: number) => {
  const n = v === undefined ? NaN : parseFloat(v);
  return Number.isFinite(n) ? n : d;
};

interface Body {
  kind: StageKind;
  leaf?: HeroLeaf;
  pitch: number;
  root: THREE.Group; // positioned/scaled by the stage
  spinner: THREE.Group; // rotated by the stage
  shadow: THREE.Mesh;
  radius: number; // bounding radius at scale 1
  anchors: Anchor[];
  // springs
  pos: THREE.Vector2;
  vel: THREE.Vector2;
  scale: number;
  scaleVel: number;
  tilt: THREE.Vector2;
  yaw: number;
  yawTarget: number;
  spinVel: number;
  hovered: boolean;
  hoverAmt: number;
  // personality
  phase: number;
  floatAmp: number;
  floatSpeed: number;
  baseSpin: number;
  depth: number;
}

/** Shared studio look: soft room reflections, warm key, cool-green rim, earthy fill. */
export function addStudioLighting(renderer: THREE.WebGLRenderer, scene: THREE.Scene): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, 0.04);
  scene.environment = target.texture;
  scene.environmentIntensity = 0.55;
  room.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  });
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xfff1dc, 2.1);
  key.position.set(-4, 6, 6);
  const rim = new THREE.DirectionalLight(0xd8f0c8, 1.6);
  rim.position.set(5, 2, -4);
  const fill = new THREE.HemisphereLight(0xf4efe3, 0x16301f, 0.5);
  scene.add(key, rim, fill);
  return target;
}

/** Centre and 'visual radius' (largest half-extent) — what an anchor box should frame. */
export function visualBounds(obj: THREE.Object3D): { center: THREE.Vector3; radius: number } {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  return { center: box.getCenter(new THREE.Vector3()), radius: Math.max(size.x, size.y, size.z) / 2 };
}

/** Leave a little room for perspective and spin so objects never clip their slot. */
export const FRAME_FILL = 0.9;

const KINDS: StageKind[] = ['tomato', 'chilli', 'potato', 'maize', 'leaf'];

const PERSONALITY: Record<StageKind, Pick<Body, 'phase' | 'floatAmp' | 'floatSpeed' | 'baseSpin' | 'depth'>> = {
  tomato: { phase: 0.0, floatAmp: 0.05, floatSpeed: 0.55, baseSpin: 0.16, depth: 1.0 },
  chilli: { phase: 2.1, floatAmp: 0.065, floatSpeed: 0.42, baseSpin: 0.24, depth: 1.4 },
  potato: { phase: 4.0, floatAmp: 0.045, floatSpeed: 0.63, baseSpin: -0.11, depth: 0.7 },
  maize: { phase: 5.3, floatAmp: 0.055, floatSpeed: 0.48, baseSpin: 0.19, depth: 1.2 },
  leaf: { phase: 1.3, floatAmp: 0.035, floatSpeed: 0.5, baseSpin: 0, depth: 1.1 },
};

const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

export class ProduceStage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private bodies: Body[] = [];
  private leaves: { mesh: THREE.Mesh; phase: number; host: Body; offset: THREE.Vector3 }[] = [];
  private raf = 0;
  private running = false;
  private disposed = false;
  private last = 0;
  private time = 0;
  private vw = 1;
  private vh = 1;
  private worldPerPx = 0.01;
  private pointer = new THREE.Vector2(0, 0); // -1..1, eased
  private pointerTarget = new THREE.Vector2(0, 0);
  private pointerPx = new THREE.Vector2(-9999, -9999);
  private pointerFine: boolean;
  private idleFrames = 0;
  private slowFrames = 0;
  private sampledFrames = 0;
  private readyFired = false;
  private cleanup: (() => void)[] = [];

  private opts: StageOptions;

  constructor(opts: StageOptions) {
    this.opts = opts;
    const { canvas, tier } = opts;
    this.pointerFine = window.matchMedia('(pointer: fine)').matches;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true, // MSAA at a capped DPR looks far better than a higher DPR without it
      powerPreference: tier === 'high' ? 'high-performance' : 'low-power',
      premultipliedAlpha: true,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.95;

    this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
    this.camera.position.set(0, 0, 12);

    this.envTarget = addStudioLighting(this.renderer, this.scene);

    const q = QUALITY[tier];
    for (const kind of KINDS) {
      let leaf: HeroLeaf | undefined;
      let spinner: THREE.Group;
      if (kind === 'leaf') {
        leaf = createHeroLeaf(tier);
        spinner = new THREE.Group();
        spinner.add(leaf.group);
      } else {
        spinner = createProduce(kind, q);
      }
      const root = new THREE.Group();
      root.add(spinner);
      const { center, radius } = visualBounds(spinner);
      spinner.position.sub(center); // rotate around the visual centre
      const shadow = shadowBlob();
      // camera-facing soft ellipse
      this.scene.add(root, shadow);
      this.bodies.push({
        kind, leaf, pitch: 0, root, spinner, shadow, radius, anchors: [],
        pos: new THREE.Vector2(), vel: new THREE.Vector2(), scale: 0, scaleVel: 0,
        tilt: new THREE.Vector2(), yaw: 0, yawTarget: 0, spinVel: 0, hovered: false, hoverAmt: 0,
        ...PERSONALITY[kind],
      });
    }

    if (q.leaves) {
      const hosts: [ProduceKind, number, THREE.Vector3][] = [
        ['tomato', 3, new THREE.Vector3(-1.25, 0.95, -0.6)],
        ['chilli', 5, new THREE.Vector3(0.95, -0.85, -0.5)],
        ['potato', 8, new THREE.Vector3(1.2, 0.8, -0.8)],
      ];
      for (const [kind, seed, offset] of hosts) {
        const mesh = createLeaf(seed);
        this.scene.add(mesh);
        this.leaves.push({ mesh, phase: seed, host: this.bodies.find((b) => b.kind === kind)!, offset });
      }
    }

    this.refreshAnchors();
    this.resize();
    this.snapToTargets();
    this.bind();
  }

  /* ------------------------- lifecycle ------------------------- */

  private bind() {
    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      window.addEventListener(type, fn, opts);
      this.cleanup.push(() => window.removeEventListener(type, fn, opts));
    };
    on('resize', () => { this.resize(); this.wake(); }, { passive: true });
    on('scroll', () => this.wake(), { passive: true });
    on('pointermove', (e) => {
      this.pointerPx.set(e.clientX, e.clientY);
      if (e.pointerType === 'mouse') {
        this.pointerTarget.set((e.clientX / this.vw) * 2 - 1, -((e.clientY / this.vh) * 2 - 1));
      }
      this.wake();
    }, { passive: true });
    on('pointerdown', (e) => {
      // Tap / click on a fruit gives it a playful spin. Never preventDefault: scrolling must keep working.
      const hit = this.hitTest(e.clientX, e.clientY);
      if (hit) { hit.spinVel += e.pointerType === 'touch' ? 5 : 3.2; this.wake(); }
    }, { passive: true });
    on('pointerleave' as keyof WindowEventMap, () => this.pointerPx.set(-9999, -9999), { passive: true });

    const onVis = () => (document.hidden ? this.stop() : this.start());
    document.addEventListener('visibilitychange', onVis);
    this.cleanup.push(() => document.removeEventListener('visibilitychange', onVis));

    const canvas = this.opts.canvas;
    const onLost = (e: Event) => { e.preventDefault(); this.stop(); this.opts.onFail?.('context-lost'); };
    canvas.addEventListener('webglcontextlost', onLost);
    this.cleanup.push(() => canvas.removeEventListener('webglcontextlost', onLost));

    // Anchors can appear/disappear (language change re-renders text, responsive layouts).
    const mo = new MutationObserver(() => { this.refreshAnchors(); this.wake(); });
    mo.observe(document.body, { childList: true, subtree: true });
    this.cleanup.push(() => mo.disconnect());
  }

  start() {
    if (this.running || this.disposed || document.hidden) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Resume rendering after an idle pause (scroll, pointer, resize). */
  private wake() {
    this.idleFrames = 0;
    if (!this.running) this.start();
  }

  dispose() {
    this.disposed = true;
    this.stop();
    this.cleanup.forEach((fn) => fn());
    this.cleanup = [];
    for (const b of this.bodies) { disposeObject(b.root); disposeObject(b.shadow); }
    for (const l of this.leaves) disposeObject(l.mesh);
    releaseShadowTexture();
    this.envTarget?.dispose();
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /* ------------------------- layout ------------------------- */

  refreshAnchors() {
    const all = Array.from(document.querySelectorAll<HTMLElement>('[data-produce-anchor]'));
    for (const b of this.bodies) {
      b.anchors = all
        .filter((el) => el.dataset.produceAnchor === b.kind)
        .map((el) => ({ el, ghost: el.dataset.ghost === 'true' }));
    }
  }

  private resize() {
    this.vw = window.innerWidth;
    this.vh = window.innerHeight;
    const dprCap = this.opts.tier === 'high' ? 1.75 : 1.25;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.setSize(this.vw, this.vh, false);
    this.camera.aspect = this.vw / this.vh;
    this.camera.updateProjectionMatrix();
    const dist = this.camera.position.z;
    this.worldPerPx = (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * dist) / this.vh;
  }

  /** Where should this body be right now, in screen px, and how big (px diameter)? */
  private target(b: Body): { cx: number; cy: number; size: number; yaw: number; pitch: number; spots: number } | null {
    const rects: { cx: number; cy: number; size: number; yaw: number; pitch: number; spots: number }[] = [];
    for (const a of b.anchors) {
      const r = a.el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue; // hidden at this breakpoint
      const d = a.el.dataset;
      const fill = num(d.fill, 0.9);
      rects.push({
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
        size: a.ghost ? 0 : Math.min(r.width, r.height) * fill,
        yaw: num(d.yaw, 0),
        pitch: num(d.pitch, 0),
        spots: num(d.spots, 0),
      });
    }
    if (rects.length === 0) return null;
    const line = this.vh * 0.5;
    if (line <= rects[0].cy) return rects[0];
    for (let i = 0; i < rects.length - 1; i++) {
      const A = rects[i], B = rects[i + 1];
      if (line >= A.cy && line <= B.cy) {
        const span = B.cy - A.cy;
        const t = span < 1 ? 1 : (line - A.cy) / span;
        // Stay with the current section for a while, then travel decisively to the next one.
        const e = smooth(0.38, 0.66, t);
        // Shrink a little mid-flight so travelling produce crosses content quickly and lightly.
        const dip = A.size > 0 && B.size > 0 ? 1 - 0.6 * Math.sin(Math.PI * e) : 1;
        const lerp = THREE.MathUtils.lerp;
        return {
          cx: lerp(A.cx, B.cx, e),
          cy: lerp(A.cy, B.cy, e),
          size: lerp(A.size, B.size, e) * dip,
          yaw: lerp(A.yaw, B.yaw, e),
          pitch: lerp(A.pitch, B.pitch, e),
          spots: lerp(A.spots, B.spots, e),
        };
      }
    }
    return rects[rects.length - 1];
  }

  private toWorld(x: number, y: number) {
    return new THREE.Vector2((x - this.vw / 2) * this.worldPerPx, -(y - this.vh / 2) * this.worldPerPx);
  }

  private snapToTargets() {
    for (const b of this.bodies) {
      const t = this.target(b);
      if (!t) continue;
      b.pos.copy(this.toWorld(t.cx, t.cy));
      b.scale = (t.size * this.worldPerPx) / (2 * b.radius) * FRAME_FILL;
      b.yawTarget = t.yaw;
      b.pitch = t.pitch;
      b.leaf?.setSpots(t.spots);
    }
  }

  private hitTest(x: number, y: number): Body | null {
    let best: Body | null = null;
    let bestD = Infinity;
    for (const b of this.bodies) {
      if (b.scale < 0.02) continue;
      const cx = b.pos.x / this.worldPerPx + this.vw / 2;
      const cy = -b.pos.y / this.worldPerPx + this.vh / 2;
      const rPx = (b.radius * b.scale) / this.worldPerPx;
      const d = Math.hypot(x - cx, y - cy);
      if (d < rPx * 0.85 && d < bestD) { best = b; bestD = d; }
    }
    return best;
  }

  /* ------------------------- frame ------------------------- */

  private frame(dt: number) {
    this.time += dt;
    const t = this.time;

    // Eased pointer for parallax (desktop mouse only).
    this.pointer.lerp(this.pointerTarget, 1 - Math.exp(-dt * 4));
    const hovered = this.pointerFine ? this.hitTest(this.pointerPx.x, this.pointerPx.y) : null;

    let anyVisible = false;
    let anyMoving = false;

    for (const b of this.bodies) {
      const tg = this.target(b);
      const goal = tg ? this.toWorld(tg.cx, tg.cy) : b.pos.clone();
      const goalScale = tg ? (tg.size * this.worldPerPx) / (2 * b.radius) * FRAME_FILL : 0;

      // Critically-damped-ish springs: weighty but never sloppy enough to drift over text.
      const k = 70, c = 2 * Math.sqrt(k) * 0.92;
      b.vel.x += ((goal.x - b.pos.x) * k - b.vel.x * c) * dt;
      b.vel.y += ((goal.y - b.pos.y) * k - b.vel.y * c) * dt;
      b.pos.addScaledVector(b.vel, dt);
      const ks = 60, cs = 2 * Math.sqrt(ks) * 0.95;
      b.scaleVel += ((goalScale - b.scale) * ks - b.scaleVel * cs) * dt;
      b.scale = Math.max(0, b.scale + b.scaleVel * dt);

      // Hover: lift a little and give a controlled half-turn on entry.
      const isHover = hovered === b;
      if (isHover && !b.hovered) b.spinVel += 2.6;
      b.hovered = isHover;
      b.hoverAmt += ((isHover ? 1 : 0) - b.hoverAmt) * (1 - Math.exp(-dt * 8));

      // Independent idle float (each object has its own frequencies, never in sync).
      const s = b.scale;
      const fx = Math.sin(t * b.floatSpeed * 0.7 + b.phase * 1.7) * b.floatAmp * 0.6;
      const fy = Math.sin(t * b.floatSpeed + b.phase) * b.floatAmp + Math.sin(t * b.floatSpeed * 2.3 + b.phase) * b.floatAmp * 0.25;

      // Pointer parallax + gentle repulsion when the cursor comes close.
      const par = this.pointerFine ? 0.12 * b.depth : 0;
      let rx = 0, ry = 0;
      if (this.pointerFine && this.pointerPx.x > -9000 && s > 0.02) {
        const cx = b.pos.x / this.worldPerPx + this.vw / 2;
        const cy = -b.pos.y / this.worldPerPx + this.vh / 2;
        const dx = cx - this.pointerPx.x, dy = cy - this.pointerPx.y;
        const d = Math.hypot(dx, dy);
        const rPx = (b.radius * s) / this.worldPerPx;
        const near = Math.max(0, 1 - d / (rPx * 2.2));
        if (d > 1) { rx = (dx / d) * near * 0.06; ry = -(dy / d) * near * 0.06; }
      }
      const scaleNow = s * (1 + 0.06 * b.hoverAmt);
      b.root.position.set(
        b.pos.x + (fx + this.pointer.x * par + rx) * s * 2,
        b.pos.y + (fy + this.pointer.y * par * 0.7 + ry + 0.03 * b.hoverAmt) * s * 2,
        0,
      );
      b.root.scale.setScalar(Math.max(scaleNow, 1e-4));
      // Below ~16px an object reads as a stray dot over text, so hide it instead.
      b.root.visible = (2 * b.radius * scaleNow) / this.worldPerPx > 16;

      // Rotation: slow natural spin + decaying impulse, tilt towards the pointer.
      b.spinVel *= Math.exp(-dt * 1.6);
      b.yaw += (b.baseSpin + b.spinVel) * dt;
      if (tg) {
        b.yawTarget = tg.yaw;
        b.pitch += (tg.pitch - b.pitch) * (1 - Math.exp(-dt * 4));
        b.leaf?.setSpots(tg.spots);
      }
      // The leaf is posed by the story: after a playful spin it settles back to its pose.
      if (b.leaf && Math.abs(b.spinVel) < 0.4) {
        const turns = Math.round(b.yaw / (Math.PI * 2)) * Math.PI * 2;
        b.yaw += (turns - b.yaw) * (1 - Math.exp(-dt * 2));
      }
      const wobble = Math.sin(t * 0.5 + b.phase) * 0.1;
      const tiltX = -this.pointer.y * 0.22 * b.depth;
      const tiltY = this.pointer.x * 0.3 * b.depth;
      b.tilt.x += (tiltX - b.tilt.x) * (1 - Math.exp(-dt * 3));
      b.tilt.y += (tiltY - b.tilt.y) * (1 - Math.exp(-dt * 3));
      b.spinner.rotation.set(
        b.tilt.x + b.pitch + wobble * (b.leaf ? 0.25 : 0.5),
        b.yaw + b.yawTarget + b.tilt.y,
        wobble * (b.kind === 'chilli' ? 1.4 : b.leaf ? 0.35 : 0.6),
      );

      // Contact shadow follows below, softer and smaller as the object rises.
      const lift = fy * s * 2;
      b.shadow.position.set(b.root.position.x, b.pos.y - b.radius * scaleNow * (b.kind === 'potato' ? 0.62 : 0.92), -0.6);
      const shW = b.radius * scaleNow * (b.kind === 'chilli' ? 1.1 : 1.5) * (1 - lift * 0.6);
      b.shadow.scale.set(shW, shW * 0.16, 1);
      (b.shadow.material as THREE.MeshBasicMaterial).opacity = 0.34 * Math.min(1, scaleNow * 4) * (1 - Math.min(0.5, lift * 2));
      b.shadow.visible = b.root.visible && !b.leaf;

      if (b.root.visible) {
        const cy = -b.pos.y / this.worldPerPx + this.vh / 2;
        const rPx = (b.radius * scaleNow) / this.worldPerPx;
        if (cy + rPx > -40 && cy - rPx < this.vh + 40) anyVisible = true;
      }
      if (b.vel.lengthSq() > 1e-6 || Math.abs(b.scaleVel) > 1e-4 || Math.abs(b.spinVel) > 0.01) anyMoving = true;
    }

    for (const l of this.leaves) {
      const h = l.host;
      const s = h.scale * 0.32;
      l.mesh.visible = h.root.visible && s > 0.02;
      l.mesh.position.set(
        h.root.position.x + l.offset.x * h.radius * h.scale + Math.sin(t * 0.4 + l.phase) * 0.08 * h.scale,
        h.root.position.y + l.offset.y * h.radius * h.scale + Math.sin(t * 0.55 + l.phase * 2) * 0.1 * h.scale,
        l.offset.z,
      );
      l.mesh.scale.setScalar(Math.max(s, 1e-4));
      l.mesh.rotation.set(0.6 + Math.sin(t * 0.3 + l.phase) * 0.3, t * 0.25 + l.phase, 0.4 + Math.sin(t * 0.45 + l.phase) * 0.25);
    }

    if (!anyVisible && !anyMoving) {
      // Nothing on screen: stop drawing entirely until the user scrolls back.
      if (++this.idleFrames > 3) { this.renderer.clear(); this.stop(); }
      return;
    }

    this.renderer.render(this.scene, this.camera);

    if (!this.readyFired) {
      this.readyFired = true;
      this.opts.onReady?.();
    }

    // Adaptive guard: if this device can't hold ~25fps for most of ~90 frames, fall back to still images.
    // Skip the first frames (shader compilation), then decide quickly so a struggling phone
    // isn't left janky for long.
    if (anyVisible && this.sampledFrames < 110) {
      this.sampledFrames++;
      if (this.sampledFrames > 20 && dt > 0.04) this.slowFrames++;
      if (this.sampledFrames === 110 && this.slowFrames > 54) {
        this.stop();
        this.opts.onFail?.('slow-device');
      }
    }
  }
}

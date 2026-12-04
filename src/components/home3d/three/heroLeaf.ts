/**
 * The storytelling tomato leaflet: a curled, serrated leaf drawn from canvas textures
 * (colour, veins as a bump map) with a second "symptoms" layer — yellowing and brown,
 * ringed lesions — whose strength the page can dial from 0 to 1 while scrolling.
 *
 * Everything is generated in code (no downloaded assets) and seeded, so the 3D leaf
 * and its still fallback images always match.
 */
import * as THREE from 'three';
import { rng } from './noise';

export interface HeroLeaf {
  group: THREE.Group;
  setSpots: (amount: number) => void;
}

const W = 0.62; // leaf width (world units at scale 1)
const L = 1.5; // leaf length

/** Half-width of the leaflet at s ∈ [0,1] along its length, with lobes and small teeth. */
function halfWidth(s: number, teeth: number[]): number {
  const body = Math.pow(Math.sin(Math.PI * Math.pow(s, 0.66)), 0.8) * (1 - Math.pow(s, 3) * 0.45);
  const lobe = 1 + 0.09 * Math.sin(s * Math.PI * 5.2 + 0.6);
  const tooth = teeth[Math.min(teeth.length - 1, Math.floor(s * teeth.length))];
  const frac = (s * teeth.length) % 1;
  const serr = 1 - tooth * Math.pow(frac, 1.6);
  return body * lobe * serr * 0.5;
}

function leafOutline(seed: number): { left: [number, number][]; right: [number, number][] } {
  const rand = rng(seed);
  const teeth = Array.from({ length: 19 }, () => 0.03 + rand() * 0.04);
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  const N = 160;
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const hw = halfWidth(s, teeth);
    const skew = 0.04 * Math.sin(s * Math.PI); // slight asymmetry
    left.push([0.5 - hw - skew * 0.5, s]);
    right.push([0.5 + hw * 0.96 - skew * 0.5, s]);
  }
  return { left, right };
}

function drawTextures(size: number, seed: number) {
  const w = size;
  const h = Math.round(size * (L / W) * 0.5) * 2;
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const colour = mk();
  const bump = mk();
  const spots = mk();
  const { left, right } = leafOutline(seed);
  // canvas y grows downward; leaf base (s=0) at the bottom.
  const P = (x: number, s: number) => [x * w, h - s * h * 0.97 - h * 0.015] as const;

  const silhouette = (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    left.forEach(([x, s], i) => (i ? ctx.lineTo(...P(x, s)) : ctx.moveTo(...P(x, s))));
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(...P(right[i][0], right[i][1]));
    ctx.closePath();
  };

  const rand = rng(seed * 7 + 1);
  const midX = (s: number) => 0.5 - 0.04 * Math.sin(s * Math.PI) * 0.5 + 0.01 * Math.sin(s * 9);

  /* ---------- colour ---------- */
  {
    const ctx = colour.getContext('2d')!;
    silhouette(ctx);
    ctx.save();
    ctx.clip();
    const g = ctx.createLinearGradient(0, h, 0, 0);
    g.addColorStop(0, '#2c6420');
    g.addColorStop(0.55, '#367527');
    g.addColorStop(1, '#2f6a22');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // lighter centre, darker margins
    const r = ctx.createRadialGradient(w / 2, h * 0.5, w * 0.05, w / 2, h * 0.5, w * 0.75);
    r.addColorStop(0, 'rgba(120,175,70,0.14)');
    r.addColorStop(1, 'rgba(8,34,10,0.34)');
    ctx.fillStyle = r;
    ctx.fillRect(0, 0, w, h);
    // mottling
    for (let i = 0; i < 900; i++) {
      const x = rand() * w, y = rand() * h, rr = 1 + rand() * w * 0.012;
      ctx.fillStyle = rand() < 0.5 ? 'rgba(20,60,15,0.08)' : 'rgba(170,210,110,0.07)';
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    // veins (lighter)
    const vein = (alpha: number, width: number) => {
      ctx.strokeStyle = `rgba(170,210,120,${alpha})`;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
    };
    vein(0.55, w * 0.016);
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const s = i / 40;
      const [x, y] = P(midX(s), s * 0.98);
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.stroke();
    for (let k = 0; k < 9; k++) {
      const s0 = 0.08 + k * 0.095;
      for (const side of [-1, 1]) {
        vein(0.26, w * 0.006);
        ctx.beginPath();
        const [x0, y0] = P(midX(s0), s0);
        ctx.moveTo(x0, y0);
        const reach = 0.36 * Math.sin(Math.PI * Math.min(0.98, s0 + 0.08));
        const [x1, y1] = P(midX(s0) + side * reach * 0.55, s0 + 0.07);
        const [x2, y2] = P(midX(s0) + side * reach, s0 + 0.16);
        ctx.quadraticCurveTo(x1, y1, x2, y2);
        ctx.stroke();
        // tertiary net
        vein(0.16, w * 0.003);
        for (let j = 0; j < 4; j++) {
          const t = 0.25 + j * 0.2;
          const bx = x0 + (x2 - x0) * t, by = y0 + (y2 - y0) * t;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + side * w * 0.04 * (0.5 + rand()), by - h * 0.03 * (0.5 + rand()));
          ctx.stroke();
        }
      }
    }
    ctx.restore();
    // darker rim
    silhouette(ctx);
    ctx.strokeStyle = 'rgba(25,60,18,0.55)';
    ctx.lineWidth = w * 0.006;
    ctx.stroke();
  }

  /* ---------- bump (veins raised) ---------- */
  {
    const ctx = bump.getContext('2d')!;
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d0d0d0';
    ctx.lineCap = 'round';
    ctx.lineWidth = w * 0.02;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const s = i / 40;
      const [x, y] = P(midX(s), s * 0.98);
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.lineWidth = w * 0.009;
    for (let k = 0; k < 9; k++) {
      const s0 = 0.08 + k * 0.095;
      for (const side of [-1, 1]) {
        const reach = 0.36 * Math.sin(Math.PI * Math.min(0.98, s0 + 0.08));
        ctx.beginPath();
        ctx.moveTo(...P(midX(s0), s0));
        const [x1, y1] = P(midX(s0) + side * reach * 0.55, s0 + 0.07);
        const [x2, y2] = P(midX(s0) + side * reach, s0 + 0.16);
        ctx.quadraticCurveTo(x1, y1, x2, y2);
        ctx.stroke();
      }
    }
    // blistered texture between veins
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = `rgba(${rand() < 0.5 ? '90,90,90' : '150,150,150'},0.25)`;
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * h, w * (0.008 + rand() * 0.02), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* ---------- symptoms: yellowing towards the tip + ringed brown lesions ---------- */
  {
    const ctx = spots.getContext('2d')!;
    silhouette(ctx);
    ctx.save();
    ctx.clip();
    const yl = ctx.createLinearGradient(0, h * 0.62, 0, 0);
    yl.addColorStop(0, 'rgba(214,196,70,0)');
    yl.addColorStop(0.55, 'rgba(214,196,70,0.38)');
    yl.addColorStop(1, 'rgba(206,182,60,0.62)');
    ctx.fillStyle = yl;
    ctx.fillRect(0, 0, w, h);
    const lesions: [number, number, number][] = [
      [0.42, 0.66, 0.085], [0.6, 0.78, 0.06], [0.36, 0.45, 0.05], [0.63, 0.52, 0.04],
      [0.5, 0.86, 0.045], [0.3, 0.72, 0.035], [0.68, 0.34, 0.03], [0.45, 0.3, 0.028],
    ];
    for (const [lx, ls, lr] of lesions) {
      const [cx, cy] = P(lx, ls);
      const R = lr * w * 1.25;
      const halo = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 2.1);
      halo.addColorStop(0, 'rgba(222,200,72,0.85)');
      halo.addColorStop(1, 'rgba(222,200,72,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 2.1, 0, Math.PI * 2);
      ctx.fill();
      // irregular lesion body
      const ph1 = rand() * 6.28, ph2 = rand() * 6.28, ph3 = rand() * 6.28;
      ctx.beginPath();
      const n = 40;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = R * (0.86 + 0.12 * Math.sin(a * 2 + ph1) + 0.08 * Math.sin(a * 5 + ph2) + 0.05 * Math.sin(a * 9 + ph3));
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 1.1;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath();
      const body = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      body.addColorStop(0, 'rgba(70,48,28,0.97)');
      body.addColorStop(0.7, 'rgba(104,74,40,0.95)');
      body.addColorStop(1, 'rgba(120,92,48,0.9)');
      ctx.fillStyle = body;
      ctx.fill();
      // concentric rings
      ctx.strokeStyle = 'rgba(40,26,14,0.35)';
      ctx.lineWidth = Math.max(1, R * 0.05);
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath();
        ctx.ellipse(cx + (rand() - 0.5) * R * 0.1, cy, R * 0.24 * k, R * 0.27 * k, ph1, 0, Math.PI * 2);
        ctx.stroke();
      }
      // small satellite specks
      for (let k = 0; k < 4; k++) {
        const a = rand() * 6.28, d = R * (1.2 + rand() * 0.8);
        ctx.fillStyle = 'rgba(90,62,34,0.7)';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, R * (0.08 + rand() * 0.1), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  return { colour, bump, spots };
}

function leafGeometry(segW: number, segL: number, seed: number): THREE.BufferGeometry {
  const rand = rng(seed + 3);
  const g = new THREE.PlaneGeometry(W, L, segW, segL);
  const p = g.attributes.position as THREE.BufferAttribute;
  const phase = rand() * 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const u = x / (W / 2); // -1..1 across
    const v = (y + L / 2) / L; // 0..1 along
    const cup = -0.11 * u * u * Math.sin(Math.PI * Math.min(1, v * 1.05)); // margins curl back
    const arch = 0.2 * Math.pow(v - 0.35, 2) - 0.03; // gentle bend along the length
    const tipDroop = v > 0.8 ? -0.1 * Math.pow((v - 0.8) / 0.2, 2) : 0;
    const wave = 0.018 * Math.sin(v * 13 + u * 2.5 + phase) * Math.abs(u);
    p.setZ(i, cup + arch + tipDroop + wave);
  }
  g.computeVertexNormals();
  return g;
}

export function createHeroLeaf(tier: 'high' | 'mid', seed = 21): HeroLeaf {
  const size = tier === 'high' ? 640 : 400;
  const { colour, bump, spots } = drawTextures(size, seed);
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const geo = leafGeometry(tier === 'high' ? 36 : 22, tier === 'high' ? 60 : 36, seed);

  const base = new THREE.MeshPhysicalMaterial({
    map: tex(colour, true),
    bumpMap: tex(bump, false),
    bumpScale: 1.6,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.52,
    clearcoat: 0.25,
    clearcoatRoughness: 0.45,
    sheen: 0.4,
    sheenColor: new THREE.Color('#b9e39a'),
    sheenRoughness: 0.6,
  });
  const symptoms = new THREE.MeshStandardMaterial({
    map: tex(spots, true),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const leaf = new THREE.Mesh(geo, base);
  const overlay = new THREE.Mesh(geo, symptoms);
  overlay.visible = false;

  // short petiole at the base
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -L / 2 + 0.02, -0.02),
    new THREE.Vector3(0.015, -L / 2 - 0.12, -0.03),
    new THREE.Vector3(0.05, -L / 2 - 0.26, -0.08),
  ]);
  const stem = new THREE.Mesh(
    new THREE.TubeGeometry(stemCurve, 12, 0.016, 8, false),
    new THREE.MeshStandardMaterial({ color: '#4a7d2f', roughness: 0.6 }),
  );

  const group = new THREE.Group();
  group.add(leaf, overlay, stem);
  // Slight 3/4 presentation so the curl reads at rest.
  group.rotation.set(-0.25, 0, 0.18);
  group.name = 'hero-leaf';

  return {
    group,
    setSpots(amount: number) {
      const a = THREE.MathUtils.clamp(amount, 0, 1);
      symptoms.opacity = a;
      overlay.visible = a > 0.01;
    },
  };
}

/**
 * Procedural 3D produce for the AgriVision home page.
 *
 * Everything here is generated in code (no downloaded GLB assets): shapes come from
 * deformed spheres / tubes, natural imperfections from seeded noise, colour variation
 * from per-vertex colours, and the glossy or matte skins from physically based materials.
 * That keeps the 3D chunk small and lets us scale detail per device tier.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm3, rng } from './noise';

export type ProduceKind = 'tomato' | 'chilli' | 'potato' | 'maize';

export interface Quality {
  tomatoSegments: number;
  chilliTubular: number;
  chilliRadial: number;
  potatoDetail: number;
  /** Kernel rows are fixed; this is how many mesh cells describe one kernel. */
  maizeCells: number;
  leaves: boolean;
}

export const QUALITY: Record<'high' | 'mid', Quality> = {
  high: { tomatoSegments: 112, chilliTubular: 160, chilliRadial: 40, potatoDetail: 46, maizeCells: 6, leaves: true },
  mid: { tomatoSegments: 64, chilliTubular: 90, chilliRadial: 24, potatoDetail: 26, maizeCells: 4, leaves: false },
};

const col = (hex: string) => new THREE.Color(hex);

/* ---------------------------------------------------------
   Ribbon helper: a tapered, double-sided strip along a curve
   with a raised mid-rib. Used for sepals and floating leaves.
--------------------------------------------------------- */
function ribbonGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  width: (s: number) => number,
  segments: number,
  up = new THREE.Vector3(0, 1, 0),
  ridge = 0.25,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const shade: number[] = [];
  const indices: number[] = [];
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const lift = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const s = i / segments;
    const p = curve.getPointAt(s);
    curve.getTangentAt(s, tangent);
    side.crossVectors(tangent, up);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    lift.crossVectors(side, tangent).normalize();
    const w = width(s);
    // left edge, mid-rib (slightly raised), right edge
    positions.push(p.x - side.x * w, p.y - side.y * w, p.z - side.z * w);
    positions.push(p.x + lift.x * w * ridge, p.y + lift.y * w * ridge, p.z + lift.z * w * ridge);
    positions.push(p.x + side.x * w, p.y + side.y * w, p.z + side.z * w);
    shade.push(1, 0.82, 1);
    if (i < segments) {
      const a = i * 3;
      const b = (i + 1) * 3;
      indices.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('shade', new THREE.Float32BufferAttribute(shade, 1));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function tintGeometry(g: THREE.BufferGeometry, base: THREE.Color, rib: THREE.Color) {
  const shade = g.getAttribute('shade') as THREE.BufferAttribute;
  const colors = new Float32Array(shade.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < shade.count; i++) {
    c.copy(rib).lerp(base, (shade.getX(i) - 0.82) / 0.18);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Tube along a curve whose radius varies with arc length and angle. */
function shapedTube(
  curve: THREE.Curve<THREE.Vector3>,
  tubular: number,
  radial: number,
  radius: (u: number, angle: number) => number,
): THREE.BufferGeometry {
  const base = 1;
  const g = new THREE.TubeGeometry(curve, tubular, base, radial, false);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const centre = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) {
    const u = i / tubular;
    curve.getPointAt(u, centre);
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(centre);
      const angle = (j / radial) * Math.PI * 2;
      v.multiplyScalar(radius(u, angle) / base).add(centre);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

/* ---------------------------------------------------------
   TOMATO
--------------------------------------------------------- */
// Height of the deformed tomato body (ignoring small lobes) at a given polar angle.
function tomatoShape(theta: number): { r: number; y: number } {
  const y0 = Math.cos(theta);
  let y = y0 * 0.8;
  if (y > 0) y *= 1 - 0.1 * y0;
  y -= 0.21 * Math.exp(-((theta / 0.42) ** 2)); // stem well
  y += 0.05 * Math.exp(-(((Math.PI - theta) / 0.35) ** 2)); // blossom end
  return { r: Math.sin(theta), y };
}

function createTomato(q: Quality): THREE.Group {
  const group = new THREE.Group();
  group.name = 'tomato';

  const seg = q.tomatoSegments;
  const body = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75));
  const pos = body.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const red = col('#b8140a');
  const deep = col('#7c0a05');
  const shoulder = col('#d2421a');
  const c = new THREE.Color();
  const p = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const theta = Math.acos(THREE.MathUtils.clamp(p.y, -1, 1));
    const phi = Math.atan2(p.z, p.x);
    const shape = tomatoShape(theta);
    const lobe = 0.055 * Math.cos(5 * phi + 0.35 * Math.sin(3 * phi)) * Math.pow(Math.sin(theta), 1.6) * (0.55 + 0.45 * Math.max(0, p.y));
    const n = fbm3(p.x * 2.2, p.y * 2.2, p.z * 2.2, 3, 7);
    const rr = 1 + lobe + 0.018 * n;
    const len = Math.hypot(p.x, p.z) || 1;
    const radial = shape.r * rr;
    pos.setXYZ(i, (p.x / len) * radial, shape.y * (1 + 0.5 * lobe), (p.z / len) * radial);

    // Colour: rich red, a warmer orange blush on the shoulders, deeper red underneath.
    const blush = Math.exp(-((theta / 0.75) ** 2)) * 0.55;
    const under = THREE.MathUtils.smoothstep(theta, 1.9, Math.PI) * 0.45;
    c.copy(red).lerp(shoulder, blush).lerp(deep, under);
    const v = 1 + 0.07 * fbm3(p.x * 6, p.y * 6, p.z * 6, 3, 3);
    colors.set([c.r * v, c.g * v, c.b * v], i * 3);
  }
  body.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  body.computeVertexNormals();

  const skin = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.42,
    clearcoat: 0.55,
    clearcoatRoughness: 0.12,
  });
  const bodyMesh = new THREE.Mesh(body, skin);
  group.add(bodyMesh);

  // Calyx: six curling sepals lying on the shoulders.
  const green = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
  const topY = tomatoShape(0.001).y;
  const surfaceY = (radius: number) => tomatoShape(Math.asin(THREE.MathUtils.clamp(radius, 0, 0.999))).y;
  const rand = rng(11);
  const sepals = 6;
  for (let k = 0; k < sepals; k++) {
    const a = (k / sepals) * Math.PI * 2 + rand() * 0.35;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const len = 0.36 + rand() * 0.12;
    const curl = 0.08 + rand() * 0.12;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 6; s++) {
      const t = s / 6;
      const rad = 0.04 + len * t;
      const y = Math.max(surfaceY(rad), topY) + 0.035 + curl * t ** 3 + 0.05 * Math.sin(Math.PI * t) * 0.4;
      const swirl = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.25 * t * (k % 2 ? 1 : -1));
      pts.push(new THREE.Vector3(swirl.x * rad, y, swirl.z * rad));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = ribbonGeometry(curve, (s) => 0.085 * Math.sin(Math.PI * Math.min(1, s * 0.9 + 0.12)) * (1 - 0.5 * s) + 0.004, 18);
    tintGeometry(g, col('#3f7a2b'), col('#2c5a1d'));
    group.add(new THREE.Mesh(g, green));
  }

  // Stem: short, slightly bent, tapered.
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, topY - 0.02, 0),
    new THREE.Vector3(0.015, topY + 0.14, 0.01),
    new THREE.Vector3(0.06, topY + 0.27, 0.02),
    new THREE.Vector3(0.13, topY + 0.33, 0.01),
  ]);
  const stem = shapedTube(stemCurve, 24, 10, (u) => 0.05 * (1 - 0.35 * u) + 0.012 * Math.exp(-u * 12));
  const sc = new Float32Array((stem.getAttribute('position') as THREE.BufferAttribute).count * 3);
  const stemCol = col('#4d7a2e');
  for (let i = 0; i < sc.length; i += 3) sc.set([stemCol.r, stemCol.g, stemCol.b], i);
  stem.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  group.add(new THREE.Mesh(stem, green));

  // Show the calyx: tilt the fruit slightly towards the camera.
  group.rotation.x = 0.32;
  return group;
}

/* ---------------------------------------------------------
   CHILLI
--------------------------------------------------------- */
function createChilli(q: Quality): THREE.Group {
  const group = new THREE.Group();
  group.name = 'chilli';

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.05, 1.08, 0),
    new THREE.Vector3(0.1, 0.78, 0.03),
    new THREE.Vector3(0.2, 0.3, 0.06),
    new THREE.Vector3(0.14, -0.22, 0.04),
    new THREE.Vector3(-0.08, -0.66, -0.02),
    new THREE.Vector3(-0.42, -0.93, -0.05),
    new THREE.Vector3(-0.78, -0.92, 0.0),
  ], false, 'centripetal');

  const body = shapedTube(curve, q.chilliTubular, q.chilliRadial, (u, ang) => {
    const shoulder = THREE.MathUtils.smoothstep(u, 0, 0.07);
    const taper = Math.pow(Math.max(0, 1 - u), 0.85);
    const grooves = 1 + 0.055 * Math.cos(3 * ang + u * 2.4) * (1 - u * 0.6);
    const wrinkle = 1 + 0.025 * fbm3(u * 14, Math.cos(ang) * 1.5, Math.sin(ang) * 1.5, 3, 5);
    return 0.205 * (0.72 + 0.28 * shoulder) * taper * grooves * wrinkle + 0.004;
  });
  const pos = body.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const red = col('#b8140c');
  const dark = col('#7a0905');
  const c = new THREE.Color();
  const tubular = q.chilliTubular;
  const radial = q.chilliRadial;
  for (let i = 0; i <= tubular; i++) {
    const u = i / tubular;
    for (let j = 0; j <= radial; j++) {
      const idx = i * (radial + 1) + j;
      const ang = (j / radial) * Math.PI * 2;
      const groove = 0.5 - 0.5 * Math.cos(3 * ang + u * 2.4);
      c.copy(red).lerp(dark, 0.25 * groove + 0.35 * THREE.MathUtils.smoothstep(u, 0.75, 1));
      colors.set([c.r, c.g, c.b], idx * 3);
    }
  }
  body.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const skin = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.07,
  });
  group.add(new THREE.Mesh(body, skin));

  // Calyx cap and curved stem, aligned with the start of the pod.
  const green = new THREE.MeshStandardMaterial({ color: col('#4a7a2a'), roughness: 0.55 });
  const start = curve.getPointAt(0);
  const dir = curve.getTangentAt(0).negate();
  const capGeo = new THREE.SphereGeometry(0.175, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const cp = capGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i);
    const a = Math.atan2(z, x);
    const lob = 1 + 0.08 * Math.cos(5 * a);
    cp.setXYZ(i, x * lob, y * 0.55 - 0.02, z * lob);
  }
  capGeo.computeVertexNormals();
  const cap = new THREE.Mesh(capGeo, green);
  cap.position.copy(start).addScaledVector(dir, 0.01);
  cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  group.add(cap);

  const s0 = start.clone().addScaledVector(dir, 0.05);
  const stemCurve = new THREE.QuadraticBezierCurve3(
    s0,
    s0.clone().addScaledVector(dir, 0.3),
    s0.clone().addScaledVector(dir, 0.38).add(new THREE.Vector3(-0.2, 0.08, 0)),
  );
  group.add(new THREE.Mesh(shapedTube(stemCurve, 24, 10, (u) => 0.05 * (1 - 0.3 * u)), green));

  // Centre the pod around its own bounds.
  group.children.forEach((m) => m.position.add(new THREE.Vector3(0.18, -0.06, 0)));
  return group;
}

/* ---------------------------------------------------------
   POTATO
--------------------------------------------------------- */
function createPotato(q: Quality): THREE.Group {
  const group = new THREE.Group();
  group.name = 'potato';

  let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, q.potatoDetail);
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  geo = mergeVertices(geo);

  const rand = rng(29);
  const eyes: THREE.Vector3[] = [];
  for (let i = 0; i < 11; i++) {
    eyes.push(new THREE.Vector3(rand() * 2 - 1, (rand() * 2 - 1) * 0.8, rand() * 2 - 1).normalize());
  }

  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const skinA = col('#9c7346');
  const skinB = col('#74532f');
  const light = col('#b48f62');
  const eyeCol = col('#4a311b');
  const speck = col('#5a3e22');
  const c = new THREE.Color();
  const p = new THREE.Vector3();
  const detailBoost = q.potatoDetail > 30 ? 1 : 0.5;

  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).normalize();
    let r = 1 + 0.1 * fbm3(p.x * 1.2 + 3, p.y * 1.2, p.z * 1.2, 4, 41) + 0.02 * fbm3(p.x * 5, p.y * 5, p.z * 5, 3, 9);
    r += 0.006 * detailBoost * fbm3(p.x * 22, p.y * 22, p.z * 22, 2, 13);
    let eyeAmt = 0;
    for (const e of eyes) {
      const d = p.distanceTo(e);
      r -= 0.05 * Math.exp(-((d / 0.075) ** 2));
      r += 0.012 * Math.exp(-(((d - 0.11) / 0.04) ** 2));
      eyeAmt = Math.max(eyeAmt, Math.exp(-((d / 0.06) ** 2)));
    }
    pos.setXYZ(i, p.x * r * 1.36, p.y * r * 0.8, p.z * r * 0.96);

    const mottling = 0.5 + 0.5 * fbm3(p.x * 2.6, p.y * 2.6, p.z * 2.6, 4, 77);
    c.copy(skinA).lerp(skinB, mottling * 0.8);
    const patch = THREE.MathUtils.smoothstep(fbm3(p.x * 3.5, p.y * 3.5, p.z * 3.5, 3, 101), 0.15, 0.5);
    c.lerp(light, patch * 0.45);
    const sp = fbm3(p.x * 19, p.y * 19, p.z * 19, 2, 55);
    if (sp > 0.45) c.lerp(speck, Math.min(0.7, (sp - 0.45) * 2.5));
    c.lerp(eyeCol, eyeAmt * 0.85);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  group.add(new THREE.Mesh(geo, skin));
  group.rotation.set(0.1, 0.4, -0.08);
  return group;
}

/* ---------------------------------------------------------
   MAIZE (corn cob with peeled husk)
--------------------------------------------------------- */
function createMaize(q: Quality): THREE.Group {
  const group = new THREE.Group();
  group.name = 'maize';

  // Kernel rows around the cob and kernels along it. Each kernel is a soft bump on a tapered body.
  const rows = 18;
  const cols = 30;
  const nPhi = rows * q.maizeCells;
  const nU = cols * q.maizeCells;
  const length = 2.1;
  const radiusAt = (u: number) =>
    0.44 * (0.8 + 0.2 * THREE.MathUtils.smoothstep(u, 0, 0.22)) * (1 - 0.2 * u * u) * Math.sqrt(Math.max(0, 1 - Math.pow(u, 8)));

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const gold = [col('#efb20a'), col('#f6c21c'), col('#e39d06'), col('#fbd54f')];
  const pale = col('#f4e39a');
  const rich = col('#c98a03');
  const cell = new THREE.Color();
  const hash = (a: number, b: number) => {
    const x = Math.sin(a * 127.1 + b * 311.7 + 17.3) * 43758.5453;
    return x - Math.floor(x);
  };

  for (let i = 0; i <= nU; i++) {
    const u = i / nU;
    for (let j = 0; j <= nPhi; j++) {
      const phi = (j / nPhi) * Math.PI * 2;
      // Kernels in neighbouring rows sit half a step apart.
      const rowIdx = Math.floor((j / nPhi) * rows + 1e-6) % rows;
      const uu = u * cols + (rowIdx % 2 ? 0.5 : 0);
      const fu = 0.5 + 0.5 * Math.cos(uu * Math.PI * 2);
      const fp = 0.5 + 0.5 * Math.cos(phi * rows);
      const bump = Math.pow(fu, 0.65) * Math.pow(fp, 0.65);
      const kernel = Math.min(1, THREE.MathUtils.smoothstep(u, 0.0, 0.05) + 0.2);
      const taper = 1 - 0.55 * THREE.MathUtils.smoothstep(u, 0.86, 1);
      const r = radiusAt(u) * (0.94 + 0.095 * bump * kernel * taper);
      const y = (u - 0.5) * length;
      positions.push(Math.cos(phi) * r, y, Math.sin(phi) * r);

      // Colour per kernel: mostly gold, a few paler or richer ones, paler towards the tip.
      const ci = Math.floor(uu);
      const rnd = hash(rowIdx, ci);
      cell.copy(gold[Math.floor(rnd * gold.length) % gold.length]);
      if (rnd > 0.93) cell.lerp(pale, 0.7);
      else if (rnd < 0.06) cell.lerp(rich, 0.7);
      cell.lerp(pale, THREE.MathUtils.smoothstep(u, 0.8, 1) * 0.55);
      const shade = 0.62 + 0.38 * bump; // darker in the gaps between kernels
      colors.push(cell.r * shade, cell.g * shade, cell.b * shade);
      if (i < nU && j < nPhi) {
        const a = i * (nPhi + 1) + j;
        const b = a + nPhi + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  body.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  body.setIndex(indices);
  body.computeVertexNormals();
  const kernelMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.45, clearcoatRoughness: 0.25, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(body, kernelMat));

  const baseY = -0.5 * length;
  const tipY = 0.5 * length;
  const green = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });

  // Stalk stub the cob grows from.
  const stalk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.16, 0.34, 20, 1),
    new THREE.MeshStandardMaterial({ color: col('#6b8f36'), roughness: 0.7 }),
  );
  stalk.position.y = baseY - 0.12;
  group.add(stalk);

  // Husk: leaves wrapped around the base and peeled back from the kernels.
  const rand = rng(23);
  const husks = 6;
  for (let k = 0; k < husks; k++) {
    const a = (k / husks) * Math.PI * 2 + rand() * 0.3;
    const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const reach = 0.5 + rand() * 0.45; // how far up the cob this husk lies before it peels away
    const out = 0.25 + rand() * 0.3;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s <= 6; s++) {
      const t = s / 6;
      const along = Math.min(t / 0.62, 1);
      const peel = Math.max(0, (t - 0.62) / 0.38);
      const y = baseY + 0.02 + along * length * reach * 0.85 + peel * 0.25;
      const rad = 0.26 + 0.2 * Math.min(1, t * 1.6) * 0.5 + (peel ** 1.6) * out + 0.06 * Math.sin(Math.PI * t);
      pts.push(new THREE.Vector3(dir.x * rad, y, dir.z * rad));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = ribbonGeometry(curve, (s) => 0.2 * Math.sin(Math.PI * Math.min(1, s * 0.92 + 0.08)) ** 0.7 * (1 - 0.15 * s) + 0.01, 24, dir.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), 0.12);
    tintGeometry(g, col(k % 2 ? '#9bbb4a' : '#86a93c'), col('#58792b'));
    group.add(new THREE.Mesh(g, green));
  }

  // Silk: a fine tuft at the tip.
  const silkMat = new THREE.MeshStandardMaterial({ color: col('#b88a4a'), roughness: 0.8 });
  for (let k = 0; k < 14; k++) {
    const a = rand() * Math.PI * 2;
    const spread = 0.05 + rand() * 0.16;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, tipY - 0.04, 0),
      new THREE.Vector3(Math.cos(a) * spread * 0.4, tipY + 0.1, Math.sin(a) * spread * 0.4),
      new THREE.Vector3(Math.cos(a) * spread, tipY + 0.2 + rand() * 0.15, Math.sin(a) * spread),
      new THREE.Vector3(Math.cos(a) * spread * 1.6, tipY + 0.22 + rand() * 0.18, Math.sin(a) * spread * 1.6),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.007, 4, false), silkMat));
  }

  // Lean the cob so the husk and kernels both show.
  group.rotation.set(0.12, 1.15, -0.42);
  return group;
}

/* ---------------------------------------------------------
   Decorative leaf
--------------------------------------------------------- */
export function createLeaf(seed: number): THREE.Mesh {
  const rand = rng(seed);
  const bend = 0.15 + rand() * 0.2;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.5, 0),
    new THREE.Vector3(0.04, -0.15, bend * 0.6),
    new THREE.Vector3(0.0, 0.2, bend),
    new THREE.Vector3(-0.05, 0.5, bend * 0.4),
  ]);
  const g = ribbonGeometry(curve, (s) => 0.2 * Math.sin(Math.PI * s) ** 0.8 + 0.002, 20, new THREE.Vector3(0, 0, 1), 0.18);
  tintGeometry(g, col('#4f8a35'), col('#2f6322'));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'leaf';
  return mesh;
}

/* ---------------------------------------------------------
   Soft contact shadow (a blurred dark ellipse below each object)
--------------------------------------------------------- */
let shadowTexture: THREE.CanvasTexture | null = null;
export function shadowBlob(): THREE.Mesh {
  if (!shadowTexture) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const ctx = cv.getContext('2d')!;
    const grd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(0,0,0,0.55)');
    grd.addColorStop(0.45, 'rgba(0,0,0,0.25)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 128, 128);
    shadowTexture = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, opacity: 0.5 }),
  );
  m.name = 'shadow';
  m.renderOrder = -1;
  return m;
}
export function releaseShadowTexture() {
  shadowTexture?.dispose();
  shadowTexture = null;
}

export function createProduce(kind: ProduceKind, q: Quality): THREE.Group {
  const g = kind === 'tomato' ? createTomato(q) : kind === 'chilli' ? createChilli(q) : kind === 'maize' ? createMaize(q) : createPotato(q);
  // Wrap so the stage can spin/tilt the outer group without losing the authored pose.
  const outer = new THREE.Group();
  outer.add(g);
  return outer;
}

export function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        (m as THREE.MeshStandardMaterial).map?.dispose();
        m.dispose();
      });
    }
  });
}

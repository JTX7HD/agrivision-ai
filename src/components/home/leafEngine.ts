/**
 * The 3D leaf on the homepage. One canvas sits behind the page and follows the scroll:
 * leaf in the wind -> flat on its photo -> lifted off the soil -> 224 x 224 dots stacked by class
 * -> Grad-CAM as a glowing landscape -> back in the closing section.
 *
 * Loaded lazily by HomeExperience. If anything here throws, the page falls back to flat SVG.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CustomBlending, DoubleSide, Group,
  InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, MeshBasicMaterial, NoColorSpace, OneFactor,
  PerspectiveCamera, PlaneGeometry, Points, Raycaster, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace,
  SrcAlphaFactor, TextureLoader, TubeGeometry, Vector2, Vector3, WebGLRenderer, ZeroFactor,
  type IUniform, type Object3D, type ShaderMaterialParameters, type Texture,
} from 'three';
import { LEAF_3D, SCAN } from './homeContent';
import {
  dotFrag, dotVert, dropFrag, dropVert, leafFrag, leafVert, moteFrag, moteVert,
  photoFrag, photoVert, softFrag, softVert, stemFrag, stemVert,
} from './leafShaders';

export interface LeafEngine {
  /** Open the lens to the whole leaf, or go back to the small lens. */
  showAll: (on: boolean) => void;
  dispose: () => void;
}

/** The classifier's input size: the photo becomes 224 x 224 dots. */
const GRID = 224;
const DOTS = GRID * GRID;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Photo pixels (1000 x 750) to leaf space. */
const at = (x: number, y: number) => new Vector2(x / 1000 - 0.5, (375 - y) / 1000);

/** Leaf pose per step: rotation x, y, z and size. The last one is the closing section. */
const POSES = {
  wide: [[-0.34, -0.3, 0.13, 0.99], [-0.1, 0.3, 0.02, 0.92], [-0.62, 0.3, 0.1, 0.88], [0.16, -0.52, 0, 1.12], [-0.94, -0.06, 0.3, 1.12], [-0.42, -0.42, 0.42, 0.96]],
  tall: [[-0.26, -0.24, 0.1, 0.98], [-0.08, 0.22, 0.02, 0.92], [-0.6, 0.22, 0.08, 0.88], [0.18, -0.62, 0, 1.06], [-0.92, -0.04, 0.26, 0.98], [-0.36, -0.3, 0.3, 0.96]],
};
/** Spots the lens visits when nobody is pointing at the leaf. */
const LENS_STOPS = [at(645, 560), at(513, 250), at(840, 240), at(180, 285)];
/** Blurred leaves drifting behind: x, y, depth, size, turn, tint, opacity. */
const BACK_LEAVES: [number, number, number, number, number, string, number][] = [
  [-0.4, 0.34, -900, 0.5, 2.5, '#1c6a40', 0.5],
  [0.02, -0.46, -1300, 0.62, 0.55, '#185c39', 0.55],
  [0.5, -0.5, -700, 0.46, -0.75, '#237747', 0.6],
  [0.2, 0.48, -1500, 0.72, 3.6, '#17583a', 0.6],
  [-0.56, -0.42, -500, 0.36, -0.5, '#1f6f44', 0.5],
];

/** Height of the bent leaf, matching surf() in the shader (without the wind). */
function surfaceHeight(x: number, y: number, bend: number) {
  const d = y - (0.12 - 0.092 * x);
  const ad = Math.sqrt(d * d + 4e-4) - 0.02;
  const t = Math.max(0, 0.28 - x);
  return bend * (ad * 0.4 - ad * ad * 0.62 - t * t * 0.55 + smooth(0.06, 0.36, ad) * Math.sin(x * 12 + (d > 0 ? 1.9 : 0)) * 0.022);
}

/** Seeded random numbers, so the drops and dots look the same on every visit. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

export async function createLeafEngine(canvas: HTMLCanvasElement, root: HTMLElement): Promise<LeafEngine> {
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  let dpr = Math.min(window.devicePixelRatio || 1, small ? 2 : 1.75);
  renderer.setPixelRatio(dpr);

  const loader = new TextureLoader();
  const load = (url: string, isColour: boolean): Promise<Texture> =>
    loader.loadAsync(url).then((t) => {
      t.colorSpace = isColour ? SRGBColorSpace : NoColorSpace;
      t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      return t;
    });
  let textures: Texture[];
  try {
    textures = await Promise.all([
      load(small ? LEAF_3D.colorSmall : LEAF_3D.color, true),
      load(LEAF_3D.relief, false),
      load(LEAF_3D.data, false),
      load(LEAF_3D.soft, true),
    ]);
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  const [colourMap, reliefMap, dataMap, softMap] = textures;

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 10, 2e4);
  const leafGroup = new Group();
  scene.add(leafGroup);

  /* ---------- shared uniforms ---------- */
  const shared = {
    uTime: { value: 0 }, uBend: { value: 1 }, uHill: { value: 0 }, uAI: { value: 0 },
    uLens: { value: at(200, 270) }, uLensR: { value: 0 }, uData: { value: dataMap }, uMap: { value: colourMap },
    uScan: { value: -1 }, uScanOn: { value: 0 },
  };
  const uLift = { value: 0 };
  const alpha = { leaf: { value: 1 }, photo: { value: 0 }, stem: { value: 1 }, drops: { value: 1 }, dots: { value: 0 } };
  const uFloor = { value: 0 };

  const material = (vertexShader: string, fragmentShader: string, uniforms: Record<string, IUniform>, extra: ShaderMaterialParameters = {}) =>
    new ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, ...extra });
  const add = <T extends Object3D>(object: T, order: number, parent: Object3D = leafGroup): T => {
    object.renderOrder = order;
    object.frustumCulled = false;
    parent.add(object);
    return object;
  };

  /* ---------- leaf, its photo, its stem ---------- */
  const leafUniforms = { ...shared, uLift, uRelief: { value: reliefMap }, uClip: { value: 0 }, uUnlit: { value: 0 }, uAlpha: alpha.leaf };
  const leaf = add(new Mesh(
    new PlaneGeometry(1, 0.86, small ? 150 : 230, small ? 130 : 198).translate(0, 0.055, 0),
    material(leafVert, leafFrag, leafUniforms, { side: DoubleSide }),
  ), 3);

  const photoUniforms = { ...shared, uLift, uAlpha: alpha.photo, uDim: { value: 0 }, uLine: { value: 0 } };
  const photo = add(new Mesh(new PlaneGeometry(1, 0.75), material(photoVert, photoFrag, photoUniforms, { depthWrite: false })), 1);

  const stemCurve = new CatmullRomCurve3(
    [[0.455, 0.078, -0.008], [0.505, 0.078, -0.006], [0.62, 0.108, -0.014], [0.86, 0.24, -0.07], [1.25, 0.52, -0.2]]
      .map(([x, y, z]) => new Vector3(x, y, z)),
  );
  const stem = add(new Mesh(new TubeGeometry(stemCurve, 60, 0.0085, 12), material(stemVert, stemFrag, { uAlpha: alpha.stem })), 2);
  {
    // Thin where it meets the leaf, thicker towards the plant.
    const pos = stem.geometry.getAttribute('position');
    const centre = new Vector3();
    const p = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      const u = Math.floor(i / 13) / 60;
      stemCurve.getPointAt(u, centre);
      p.fromBufferAttribute(pos, i).sub(centre).multiplyScalar(lerp(0.5, 1.25, smooth(0, 0.35, u))).add(centre);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
  }

  /* ---------- water drops, kept inside the leaf edge ---------- */
  const probe = document.createElement('canvas');
  probe.width = 200;
  probe.height = 172;
  const probeCtx = probe.getContext('2d', { willReadFrequently: true })!;
  probeCtx.drawImage(dataMap.image as CanvasImageSource, 0, 0, 200, 172);
  const probePixels = probeCtx.getImageData(0, 0, 200, 172).data;
  const insideLeaf = (x: number, y: number) => {
    const px = Math.floor((x + 0.5) * 200);
    const py = Math.floor(((0.485 - y) / 0.86) * 172);
    return px >= 0 && px < 200 && py >= 0 && py < 172 && probePixels[(py * 200 + px) * 4] > 250;
  };
  const random = seeded(11);
  const dropData: number[] = [];
  const placed: [number, number, number][] = [];
  for (let i = 0; placed.length < (small ? 60 : 95) && i < 4000; i++) {
    const x = lerp(-0.36, 0.42, random());
    const half = 0.3 * Math.sqrt(Math.max(0, 1 - ((x - 0.06) / 0.5) ** 2));
    const y = 0.12 - 0.092 * x + lerp(-1, 1, random()) * half;
    const r = lerp(0.0032, 0.0165, random() ** 3.2);
    const fits = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => insideLeaf(x + dx * (r + 0.006), y + dy * (r + 0.006)));
    if (!fits || placed.some(([a, b, c]) => Math.hypot(a - x, b - y) < (c + r) * 1.25)) continue;
    placed.push([x, y, r]);
    dropData.push(x, y, r, random());
  }
  dropData.push(0.02, 0.02, 0.0125, 2.12, 0.22, 0, 0.011, 2.47, -0.14, 0.03, 0.0095, 2.8); // these three slide down
  const dome = new SphereGeometry(1, small ? 16 : 24, small ? 8 : 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2);
  const dropGeometry = new InstancedBufferGeometry();
  dropGeometry.index = dome.index;
  dropGeometry.setAttribute('position', dome.getAttribute('position'));
  dropGeometry.setAttribute('aDrop', new InstancedBufferAttribute(new Float32Array(dropData), 4));
  dropGeometry.instanceCount = dropData.length / 4;
  const dropUniforms = { ...shared, uLift, uDrops: { value: 0 }, uAlpha: alpha.drops };
  const drops = add(new Mesh(dropGeometry, material(dropVert, dropFrag, dropUniforms)), 4);

  /* ---------- corner marks of the leaf box ---------- */
  const box = new Group();
  const boxMaterial = new MeshBasicMaterial({ color: '#F5D327', transparent: true });
  const [x0, y0, x1, y1] = LEAF_3D.box;
  for (const [x, y, sx, sy] of [[x0, y0, 1, -1], [x1, y0, -1, -1], [x0, y1, 1, 1], [x1, y1, -1, 1]]) {
    const p = at(x, y);
    const length = 0.13;
    const thick = 0.009;
    const h = new Mesh(new BoxGeometry(length, thick, thick), boxMaterial);
    const v = new Mesh(new BoxGeometry(thick, length, thick), boxMaterial);
    h.position.set(p.x + (sx * length) / 2, p.y, 0);
    v.position.set(p.x, p.y + (sy * length) / 2, 0);
    box.add(h, v);
  }
  box.traverse((o) => { o.renderOrder = 6; });
  leafGroup.add(box);

  /* ---------- the photo as dots, stacked by how sure the model was ---------- */
  const scores = SCAN.classes.map((c) => c[1]);
  const total = scores.reduce((a, b) => a + b, 0);
  const counts = scores.map((s) => Math.round((s / total) * DOTS));
  counts[0] = DOTS - counts[1] - counts[2];
  const stackX = [-0.27, 0.06, 0.33];
  const cell = 0.75 / GRID;
  const stackCell = cell * 1.52;
  const sampler = document.createElement('canvas');
  sampler.width = sampler.height = GRID;
  const samplerCtx = sampler.getContext('2d', { willReadFrequently: true })!;
  const image = colourMap.image as HTMLImageElement;
  const k = image.width / 1000;
  samplerCtx.drawImage(image, 125 * k, 110 * k, 750 * k, 750 * k, 0, 0, GRID, GRID);
  const pixels = samplerCtx.getImageData(0, 0, GRID, GRID).data;
  const from = new Float32Array(DOTS * 3);
  const to = new Float32Array(DOTS * 3);
  const colours = new Float32Array(DOTS * 3);
  const randoms = new Float32Array(DOTS);
  const faces = new Float32Array(DOTS);
  const byBrightness: [number, number][] = [];
  const colour = new Color();
  for (let i = 0; i < DOTS; i++) {
    const col = i % GRID;
    const row = Math.floor(i / GRID);
    from.set([(col + 0.5) * cell - 0.375, 0.375 - (row + 0.5) * cell, 0], i * 3);
    colour.setRGB(pixels[i * 4] / 255, pixels[i * 4 + 1] / 255, pixels[i * 4 + 2] / 255, SRGBColorSpace);
    colours.set([colour.r, colour.g, colour.b], i * 3);
    randoms[i] = random();
    byBrightness.push([pixels[i * 4] * 0.5 + pixels[i * 4 + 1] + randoms[i] * 34, i]);
  }
  byBrightness.sort((a, b) => a[0] - b[0]);
  // Spread the small stacks over the whole brightness range, so every stack has the leaf's colours.
  let turn = 0;
  const stacks: number[][] = [[], [], []];
  for (let i = 0; i < DOTS; i++) {
    const want1 = Math.floor((i * counts[1]) / DOTS);
    const want2 = Math.floor((i * counts[2]) / DOTS);
    const to1 = stacks[1].length < want1 + 1 && turn++ % 2 === 0 && stacks[1].length < counts[1];
    const to2 = !to1 && stacks[2].length < want2 + 1 && stacks[2].length < counts[2];
    stacks[to1 ? 1 : to2 ? 2 : 0].push(byBrightness[i][1]);
  }
  stacks.forEach((stack, s) => stack.forEach((dot, n) => {
    const layer = Math.floor(n / 529); // 23 x 23 dots per layer
    const inLayer = n % 529;
    const col = inLayer % 23;
    const row = Math.floor(inLayer / 23);
    to.set([stackX[s] + (col - 11) * stackCell, -0.31 + layer * stackCell, (row - 11) * stackCell], dot * 3);
    faces[dot] = n + 529 >= stack.length ? 1.45 : row === 22 ? 1.12 : 0.52;
  }));
  const dotGeometry = new BufferGeometry();
  dotGeometry.setAttribute('position', new BufferAttribute(from, 3));
  dotGeometry.setAttribute('aTo', new BufferAttribute(to, 3));
  dotGeometry.setAttribute('aCol', new BufferAttribute(colours, 3));
  dotGeometry.setAttribute('aFace', new BufferAttribute(faces, 1));
  dotGeometry.setAttribute('aRand', new BufferAttribute(randoms, 1));
  const dotUniforms = { uT: { value: 0 }, uPx: { value: 1 }, uTime: shared.uTime, uAlpha: alpha.dots };
  const dots = add(new Points(dotGeometry, material(dotVert, dotFrag, dotUniforms)), 7);

  /* ---------- background leaves and dust ---------- */
  const back = new Group();
  scene.add(back);
  const backGeometry = new PlaneGeometry(1, 0.86);
  const backLeaves = BACK_LEAVES.map(([, , z, , turnZ, tint, opacity]) => {
    const m = new Mesh(backGeometry, material(softVert, softFrag, {
      uSoft: { value: softMap }, uTint: { value: new Color(tint) }, uAlpha: { value: opacity }, uFloor,
    }, { depthWrite: false, depthTest: false, side: DoubleSide }));
    m.rotation.z = turnZ;
    m.position.z = z;
    return add(m, 0, back);
  });
  const moteCount = small ? 70 : 150;
  const moteGeometry = new BufferGeometry();
  moteGeometry.setAttribute('position', new BufferAttribute(new Float32Array(moteCount * 3), 3));
  moteGeometry.setAttribute('aM', new BufferAttribute(new Float32Array(moteCount * 4).map(() => random()), 4));
  const moteUniforms = { uTime: shared.uTime, uDpr: { value: dpr }, uView: { value: new Vector2(1, 1) }, uAlpha: { value: 0.5 }, uFloor };
  const motes = add(new Points(moteGeometry, material(moteVert, moteFrag, moteUniforms, {
    depthWrite: false, blending: CustomBlending,
    blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
  })), 8, scene);

  /* ---------- page elements the leaf follows ---------- */
  const find = (selector: string) => {
    const el = root.querySelector<HTMLElement>(selector);
    if (!el) throw new Error(`3D leaf: ${selector} is missing`);
    return el;
  };
  const el = {
    hero: find('.ls-leaf'), stage: find('.s-anchor'), walk: find('.ls-walk'), end: find('.ls-endleaf'), ask: find('.ls-ask'),
    note: find('.ls-leafnote'), title: find('.ls-walk h2'), endBox: find('.ls-end'),
  };
  const steps = [...root.querySelectorAll<HTMLElement>('.ls-steps li')];
  const tags = [...root.querySelectorAll<HTMLElement>('[data-tag]')];
  const tagAnchors = [
    new Vector3(at(x0, y0).x + 0.02, at(x0, y0).y + 0.06, 0.05),
    ...stackX.map((x) => new Vector3(x, -0.36, 0.07)),
    new Vector3(LENS_STOPS[0].x, LENS_STOPS[0].y, 0.3),
  ];

  /* ---------- pointer and size ---------- */
  const pointer = { x: 0, y: 0, cx: -1, cy: -1, seen: -1e9 };
  const drift = { x: 0, y: 0 };
  const onPointer = (e: PointerEvent) => {
    pointer.cx = e.clientX;
    pointer.cy = e.clientY;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    pointer.seen = performance.now();
  };
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('pointerdown', onPointer, { passive: true });

  let width = 0;
  let height = 0;
  const halfFov = (camera.fov * Math.PI) / 360;
  /** One scene unit is one CSS pixel at z = 0, so the leaf can be placed from getBoundingClientRect(). */
  const resize = () => {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.position.z = height / 2 / Math.tan(halfFov);
    camera.updateProjectionMatrix();
    moteUniforms.uView.value.set(width, height);
    moteUniforms.uDpr.value = dpr;
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);

  const raycaster = new Raycaster();
  const inverse = new Matrix4();
  const projected = new Vector3();
  /** Where the pointer touches the bent leaf, or null when it is off the leaf. */
  const pointerOnLeaf = () => {
    raycaster.setFromCamera(new Vector2((pointer.cx / width) * 2 - 1, 1 - (pointer.cy / height) * 2), camera);
    raycaster.ray.applyMatrix4(inverse.copy(leafGroup.matrixWorld).invert());
    const { origin, direction } = raycaster.ray;
    let x = 0;
    let y = 0;
    let z = 0;
    for (let i = 0; i < 6; i++) {
      const t = (z - origin.z) / direction.z;
      x = origin.x + direction.x * t;
      y = origin.y + direction.y * t;
      z = surfaceHeight(clamp(x, -0.5, 0.5), clamp(y, -0.4, 0.5), shared.uBend.value);
    }
    const half = 0.33 * Math.sqrt(Math.max(0, 1 - ((x - 0.06) / 0.56) ** 2));
    return Math.abs(y - (0.12 - 0.092 * x)) < half + 0.06 ? new Vector2(x, y) : null;
  };

  /* ---------- frame loop ---------- */
  let showWhole = false;
  let first = true;
  let progress = 0; // 0 hero, 1-4 the steps, 5 closing section
  let raf = 0;
  let last = 0;
  let startedAt = -1;
  let slow = 0;
  let frames = 0;
  let stop = 0;
  let nextStopAt = 0;

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000 || 0.016);
    last = now;
    if (document.hidden || !width || !height) return;

    const middle = height * 0.5;
    const walkRect = el.walk.getBoundingClientRect();
    const closing = el.endBox.getBoundingClientRect().top < height * 0.96;
    if (!closing && walkRect.bottom < -20) {
      // The flat sections in between cover the canvas: stop drawing.
      if (canvas.style.visibility !== 'hidden') canvas.style.visibility = 'hidden';
      progress = 4;
      return;
    }
    canvas.style.visibility = 'visible';

    let target = 5;
    if (!closing) {
      const r = steps[0].getBoundingClientRect();
      if (r.top > middle) target = clamp(window.scrollY / (r.top + window.scrollY - middle)) * 0.5;
      else {
        target = steps.length;
        for (let i = 0; i < steps.length; i++) {
          const s = steps[i].getBoundingClientRect();
          if (s.bottom > middle) {
            target = i + 0.5 + clamp((middle - s.top) / s.height);
            break;
          }
        }
        target = Math.min(target, steps.length);
      }
    }
    if (first || closing || progress === 5) progress = target;
    else progress += (target - progress) * (1 - Math.exp(-dt * 7));
    first = false;
    if (closing) progress = 5;

    steps.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      const t = (middle - r.top) / r.height;
      s.style.setProperty('--o', String(smooth(-0.04, 0.1, t) * (i === steps.length - 1 ? 1 : 1 - smooth(0.86, 0.98, t))));
    });
    const wide = width > 860;
    el.ask.style.opacity = String(wide ? smooth(0.22, 0.48, el.ask.getBoundingClientRect().bottom / height) : 1);
    el.note.style.opacity = String(wide ? smooth(0.22, 0.5, el.note.getBoundingClientRect().bottom / height) : 1);
    el.title.style.opacity = String(smooth(0.42, 0.62, el.title.getBoundingClientRect().bottom / height));

    const step = Math.min(4, Math.floor(progress));
    const hold = step === 0 ? 0.2 : 0.26;
    const t = progress >= 5 ? 0 : clamp((progress - step - hold) / (1 - hold - (step === 3 ? 0 : 0.2)));
    const ease = t * t * t * (t * (t * 6 - 15) + 10);
    const time = now / 1000;
    if (startedAt < 0) startedAt = time;
    const age = time - startedAt;
    shared.uTime.value = time % 1000;

    /* what is on screen at this point of the story */
    let bend = 1, lift = 0, unlit = 0, clip = 0, ai = 0, hills = 0, wet = 0, lens = 0, stemA = 1, leafA = 1, photoA = 0;
    let dim = 0, line = 0, boxA = 0, stacked = 0, dotsA = 0, swing = 0;
    if (progress >= 5) {
      wet = 1;
      lens = 1;
    } else if (step === 0) {
      lens = 1 - smooth(0, 0.22, t);
      wet = 1 - smooth(0.05, 0.35, t);
      stemA = 1 - smooth(0.1, 0.38, t);
      bend = 1 - smooth(0.35, 0.95, t);
      clip = smooth(0.55, 0.92, t);
      photoA = smooth(0.62, 1, t);
      unlit = smooth(0.6, 1, t);
      boxA = smooth(0.82, 1, t);
      swing = Math.sin(Math.PI * ease) * 0.75;
    } else if (step === 1) {
      boxA = 1 - smooth(0, 0.2, t);
      photoA = 1;
      lift = ease * 0.3;
      bend = smooth(0.15, 0.9, t) * 0.8;
      unlit = 1 - smooth(0.08, 0.5, t);
      clip = 1 - smooth(0.12, 0.6, t);
      dim = smooth(0.05, 0.6, t);
      line = smooth(0.45, 0.95, t);
      stemA = 0;
    } else if (step === 2) {
      const up = 1 - smooth(0, 0.34, t);
      stemA = 0;
      photoA = t < 0.38 ? 1 : 0;
      leafA = photoA;
      lift = up * 0.3;
      bend = up * 0.8;
      unlit = 1 - smooth(0, 0.7, up);
      clip = 1 - smooth(0.2, 0.7, up);
      dim = up;
      line = smooth(0.5, 1, up);
      dotsA = t < 0.38 ? 0 : 1;
      stacked = clamp((t - 0.38) / 0.62);
    } else {
      stemA = 0;
      stacked = 1 - clamp(t / 0.5);
      dotsA = t < 0.5 ? 1 : 0;
      leafA = 1 - dotsA;
      photoA = leafA * (1 - smooth(0.52, 0.72, t));
      unlit = 1 - smooth(0.55, 0.8, t);
      clip = unlit;
      ai = smooth(0.55, 0.82, t);
      hills = smooth(0.62, 1, t) * 0.27;
      bend = smooth(0.55, 0.95, t) * 0.32;
      if (progress >= 4) {
        ai = 1;
        hills = 0.27;
        bend = 0.32;
        unlit = 0;
        clip = 0;
        leafA = 1;
        photoA = 0;
        dotsA = 0;
      }
    }

    shared.uBend.value = bend;
    uLift.value = lift;
    leafUniforms.uUnlit.value = unlit;
    leafUniforms.uClip.value = clip;
    shared.uAI.value = ai;
    shared.uHill.value = hills * (1 + 0.025 * Math.sin(time * 1.6));
    alpha.leaf.value = leafA;
    alpha.photo.value = photoA;
    alpha.stem.value = stemA;
    alpha.dots.value = dotsA;
    dropUniforms.uDrops.value = wet * smooth(0.3, 1.8, age);
    photoUniforms.uDim.value = dim;
    photoUniforms.uLine.value = line;
    dotUniforms.uT.value = stacked;
    leaf.visible = leafA > 0.01;
    photo.visible = photoA > 0.01;
    stem.visible = stemA > 0.01;
    drops.visible = wet > 0.01;
    dots.visible = dotsA > 0.5;
    box.visible = boxA > 0.01;
    boxMaterial.opacity = boxA;
    box.position.z = 0.05 + (1 - boxA) * 0.25;
    const sweep = (time * 0.42) % 1.5;
    shared.uScan.value = sweep * 1.2 - 0.6;
    shared.uScanOn.value = boxA * (1 - smooth(0.75, 0.9, sweep * 0.8));
    photo.position.z = -0.003;

    /* place the leaf over its slot in the page */
    const poses = wide ? POSES.wide : POSES.tall;
    const a = progress >= 5 ? poses[5] : poses[step];
    const b = progress >= 5 ? poses[5] : poses[Math.min(4, step + 1)];
    const slot = (e: HTMLElement) => {
      const r = e.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2, r.width];
    };
    let place = slot(progress >= 5 ? el.end : step === 0 ? el.hero : el.stage);
    if (step === 0 && progress < 5) {
      const next = slot(el.stage);
      place = place.map((v, i) => lerp(v, next[i], ease));
    }
    const idle = progress >= 4 && progress < 5 ? 1 : 0;
    drift.x += (pointer.x - drift.x) * (1 - Math.exp(-dt * 3));
    drift.y += (pointer.y - drift.y) * (1 - Math.exp(-dt * 3));
    const arrive = 1 - (1 - clamp(age / 2.2)) ** 4;
    const away = progress < 1 || progress >= 5 ? 1 - arrive : 0;
    const size = place[2] * lerp(a[3], b[3], ease);
    leafGroup.scale.setScalar(size);
    leafGroup.position.set(
      place[0] - width / 2 + away * width * 0.22,
      height / 2 - place[1] + away * height * 0.16,
      step === 0 && progress < 5 ? Math.sin(Math.PI * ease) * height * 0.35 : 0,
    );
    leafGroup.rotation.set(
      lerp(a[0], b[0], ease) + drift.y * 0.09 - away * 0.7,
      lerp(a[1], b[1], ease) + drift.x * 0.15 + swing + Math.sin(time * 0.55) * 0.035 * bend + away * 1.1,
      lerp(a[2], b[2], ease) + Math.sin(time * 0.42) * 0.018 * bend + idle * Math.sin(time * 0.22) * 0.22 - away * 0.5,
    );
    leafGroup.updateMatrixWorld(true);
    dotUniforms.uPx.value = (cell * size * dpr * height) / 2 / Math.tan(halfFov);

    /* the lens follows the pointer, or wanders by itself */
    if (lens > 0) {
      const touch = !showWhole && now - pointer.seen < 2600 ? pointerOnLeaf() : null;
      if (touch) nextStopAt = time + 1.6;
      else {
        if (nextStopAt === 0) nextStopAt = time + 5.2;
        if (time > nextStopAt) {
          stop = (stop + 1) % LENS_STOPS.length;
          nextStopAt = time + 4.2;
        }
      }
      if (age > 0.9) shared.uLens.value.lerp(touch ?? LENS_STOPS[stop], 1 - Math.exp(-dt * (touch ? 10 : 1.9)));
      const radius = showWhole ? 1.5 : 0.118 * lens * smooth(0.8, 1.7, age);
      shared.uLensR.value += (radius - shared.uLensR.value) * (1 - Math.exp(-dt * (showWhole || shared.uLensR.value > 0.2 ? 2.6 : 12)));
    } else shared.uLensR.value *= Math.exp(-dt * 14);

    const story = progress < 5;
    back.visible = motes.visible = story;
    if (story) {
      uFloor.value = Math.max(0, (height - walkRect.bottom) * dpr);
      const scrolled = window.scrollY;
      backLeaves.forEach((m, i) => {
        const [x, y, z, s, turnZ] = BACK_LEAVES[i];
        const depth = 1 - z / camera.position.z;
        m.scale.setScalar(Math.max(width, height * 0.9) * s * depth);
        m.position.x = (x * width + drift.x * z * 0.02) * depth;
        m.position.y = (y * height + scrolled * (0.55 + i * 0.06)) * depth - drift.y * z * 0.015;
        m.rotation.z = turnZ + Math.sin(time * 0.3 + i) * 0.04;
      });
      moteUniforms.uAlpha.value = 0.6 * (1 - 0.7 * smooth(0.4, 0.9, progress));
    }

    /* labels pinned to points on the leaf */
    const stackLabel = dotsA * smooth(0.86, 1, stacked);
    const peak = progress > 3 && progress < 5 ? smooth(0.85, 1, progress >= 4 ? 1 : t) : 0;
    const tagAlpha = [boxA, stackLabel, stackLabel, stackLabel, peak];
    tags.forEach((tag, i) => {
      const o = progress >= 5 ? 0 : tagAlpha[i];
      tag.style.opacity = String(o);
      if (o < 0.01) return;
      projected.copy(tagAnchors[i]).applyMatrix4(leafGroup.matrixWorld).project(camera);
      tag.style.transform = `translate(${((projected.x + 1) / 2) * width}px, ${((1 - projected.y) / 2) * height}px)`;
    });

    renderer.render(scene, camera);

    /* slow phone: draw fewer pixels */
    if (++frames > 20) slow = slow * 0.95 + (dt > 0.028 ? 0.05 : 0);
    if (slow > 0.6 && dpr > 0.8) {
      dpr = Math.max(0.8, dpr * 0.8);
      slow = 0;
      frames = 0;
      resize();
    }
  };

  const dispose = () => {
    cancelAnimationFrame(raf);
    observer.disconnect();
    window.removeEventListener('pointermove', onPointer);
    window.removeEventListener('pointerdown', onPointer);
    scene.traverse((o) => {
      const m = o as Partial<Mesh>;
      m.geometry?.dispose();
      if (m.material && !Array.isArray(m.material)) m.material.dispose();
    });
    textures.forEach((x) => x.dispose());
    renderer.dispose();
  };

  try {
    await renderer.compileAsync(scene, camera);
    renderer.render(scene, camera);
    const rejected = renderer.info.programs?.some(
      (p) => (p as unknown as { diagnostics?: { runnable: boolean } }).diagnostics?.runnable === false,
    );
    if (rejected) throw new Error('3D leaf: shader rejected');
  } catch (error) {
    dispose();
    throw error;
  }
  raf = requestAnimationFrame(frame);
  return { showAll: (on) => { showWhole = on; }, dispose };
}

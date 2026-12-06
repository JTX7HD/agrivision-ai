/**
 * Dev-only tool (not part of the production build): renders each procedural produce model on a
 * transparent background, framed exactly to its bounding sphere — the same framing the home page
 * uses for 3D anchors — so the still fallback images line up with the live 3D objects.
 *
 * Open http://localhost:3000/scripts/produce-snapshot/ while `npm run dev` is running.
 * `node scripts/render_produce_stills.mjs` drives it headlessly and writes public/home3d/*.webp.
 */
import * as THREE from 'three';
import { QUALITY, createProduce, disposeObject, type ProduceKind } from '../../src/components/home3d/three/produce';
import { FRAME_FILL, addStudioLighting, visualBounds } from '../../src/components/home3d/three/stage';
import { createHeroLeaf } from '../../src/components/home3d/three/heroLeaf';

type Still = ProduceKind | 'leaf' | 'leaf-spots';

const SIZE = Number(new URLSearchParams(location.search).get('size') || 640);
const ONLY = new URLSearchParams(location.search).get('only');
const POSE: Record<Still, number> = { tomato: 0.0, chilli: 0.4, potato: 0.0, maize: 0.0, leaf: 0.0, 'leaf-spots': 0.0 };

const row = document.getElementById('row')!;
for (const kind of (['tomato', 'chilli', 'potato', 'maize', 'leaf', 'leaf-spots'] as Still[]).filter((k) => !ONLY || k === ONLY)) {
  const canvas = document.createElement('canvas');
  row.appendChild(canvas);
  if (ONLY) Object.assign(canvas.style, { width: '96vmin', height: '96vmin' });
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(SIZE, SIZE, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;

  const scene = new THREE.Scene();
  const env = addStudioLighting(renderer, scene);
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  camera.position.set(0, 0, 12);

  let spinner: THREE.Group;
  if (kind === 'leaf' || kind === 'leaf-spots') {
    const leaf = createHeroLeaf('high');
    leaf.setSpots(kind === 'leaf-spots' ? 1 : 0);
    spinner = new THREE.Group();
    spinner.add(leaf.group);
  } else {
    spinner = createProduce(kind, QUALITY.high);
  }
  const root = new THREE.Group();
  root.add(spinner);
  spinner.rotation.y = POSE[kind];
  const sphere = visualBounds(root);
  spinner.position.sub(sphere.center);
  const frameH = 2 * Math.tan(THREE.MathUtils.degToRad(14)) * 12;
  root.scale.setScalar((frameH / (2 * sphere.radius)) * FRAME_FILL);
  scene.add(root);
  renderer.render(scene, camera);

  const pre = document.createElement('pre');
  pre.id = `out-${kind}`;
  pre.textContent = canvas.toDataURL('image/webp', 0.9);
  document.body.appendChild(pre);
  disposeObject(root);
  env.dispose();
}
document.body.dataset.done = 'true';

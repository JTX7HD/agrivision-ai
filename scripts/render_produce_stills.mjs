/**
 * Renders the still fallback images for the home page (public/home3d/{tomato,chilli,potato,maize,leaf,leaf-spots}.webp)
 * from the SAME procedural models the live 3D scene uses, so low-end / reduced-motion visitors
 * see faithful renders rather than unrelated photos.
 *
 * Usage (with `npm run dev` running on port 3000):
 *   node scripts/render_produce_stills.mjs [--url http://localhost:3000] [--size 640] [--chrome <path>]
 *
 * Uses Playwright's chrome-headless-shell with software WebGL, reading the data URLs the snapshot page prints.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = opt('url', 'http://localhost:3000');
const size = Number(opt('size', '640'));
// Render one object per Chromium run by default: software GL can drop later canvases in a single page.
const only = opt('only', '');
const ALL = ['tomato', 'chilli', 'potato', 'maize', 'leaf', 'leaf-spots'];
const kinds = only ? only.split(',') : ALL;
const chrome = opt(
  'chrome',
  process.env.CHROME_PATH ||
    path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium_headless_shell-1223', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
);
if (!fs.existsSync(chrome)) {
  console.error(`Chromium not found at ${chrome}. Pass --chrome <path> or set CHROME_PATH.`);
  process.exit(1);
}

const outDir = path.join(REPO, 'public', 'home3d');
fs.mkdirSync(outDir, { recursive: true });
let written = 0;
for (const kind of kinds) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'agv-stills-'));
  const res = spawnSync(
    chrome,
    [
      `--user-data-dir=${profile}`,
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--virtual-time-budget=15000',
      '--dump-dom',
      `${base}/scripts/produce-snapshot/?size=${size}&only=${kind}`,
    ],
    { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, timeout: 120_000 },
  );
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* Chromium may still hold its log file */ }
  const m = (res.stdout || '').match(new RegExp(`id="out-${kind}">data:image/webp;base64,([A-Za-z0-9+/=]+)<`));
  const bytes = m ? Buffer.from(m[1], 'base64') : null;
  // A near-empty image means the GL context failed; never overwrite a good still with it.
  if (!bytes || bytes.length < 4000) {
    console.error(`No usable image for ${kind} (${bytes ? bytes.length + ' bytes' : 'none'}). Is the dev server running at ${base}?`);
    continue;
  }
  const file = path.join(outDir, `${kind}.webp`);
  fs.writeFileSync(file, bytes);
  console.log(`wrote ${path.relative(REPO, file)} (${(bytes.length / 1024).toFixed(1)} KB)`);
  written++;
}
process.exit(written === kinds.length ? 0 : 1);

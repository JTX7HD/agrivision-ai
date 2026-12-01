/**
 * AgriVision AI — Browser-Faithful Internal Evaluation Harness
 * ------------------------------------------------------------
 * Evaluates a frozen ONNX model on a non-benchmark image manifest inside genuine
 * Chromium using the EXACT transpiled production TypeScript pipeline:
 *   - src/services/onnx/imagePreprocessor.ts
 *   - src/services/onnx/softmax.ts
 *   - src/services/onnx/classMapper.ts
 *   - src/services/onnx/resultFormatter.ts
 *   - onnxruntime-web (WASM)
 *
 * Usage:
 *   node scripts/browser_eval_harness.mjs --manifest <path.json> --onnx <path.onnx> --out <out.json>
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORT_DIST_DIR = path.join(REPO_ROOT, 'node_modules', 'onnxruntime-web', 'dist');

export function findChromiumExecutable() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium-1223', 'chrome-win64', 'chrome.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return null;
}

function transpileTsFile(tsAbsPath) {
  const source = fs.readFileSync(tsAbsPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      skipLibCheck: true
    }
  });
  return transpiled.outputText.replace(
    /(from\s+['"])(\.[^'"]+?)(['"])/g,
    (match, p1, p2, p3) => {
      if (p2.endsWith('.ts') || p2.endsWith('.js')) return match;
      return `${p1}${p2}.ts${p3}`;
    }
  );
}

/**
 * Runs genuine Chromium inference on an array of manifest items:
 * [{ local_rel_path?: string, data_url?: string, class_index: number, class_name?: string, source?: string }]
 * Strictly refuses any item referencing data/benchmark/.
 */
export async function runBrowserEvaluation({ items, onnxPath, timeoutMs = 180000 }) {
  const chromiumExe = findChromiumExecutable();
  if (!chromiumExe) {
    throw new Error('No Chromium/Chrome executable found for browser evaluation.');
  }
  if (!fs.existsSync(onnxPath)) {
    throw new Error(`ONNX model not found: ${onnxPath}`);
  }
  for (const it of items) {
    if (it.local_rel_path && it.local_rel_path.replace(/\\/g, '/').includes('data/benchmark')) {
      throw new Error(`SAFETY VIOLATION: Refusing to evaluate held-out benchmark item: ${it.local_rel_path}`);
    }
  }

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>AgriVision Browser Eval Harness</title></head>
<body><script src="/ort/ort.min.js"></script>
<script type="module">
  try {
    ort.env.wasm.wasmPaths = '/ort/';
    ort.env.wasm.numThreads = 1;
    const { preprocessImageToTensor } = await import('/src/services/onnx/imagePreprocessor.ts');
    const { computeSoftmax } = await import('/src/services/onnx/softmax.ts');
    const { TOMATO_DISEASE_CLASSES } = await import('/src/services/onnx/classMapper.ts');
    const { formatInferenceResult } = await import('/src/services/onnx/resultFormatter.ts');

    const session = await ort.InferenceSession.create('/model.onnx', { executionProviders: ['wasm'] });
    const inName = session.inputNames[0];
    const outName = session.outputNames[0];
    const manifest = await (await fetch('/manifest.json')).json();
    const results = [];

    for (let i = 0; i < manifest.length; i++) {
      const item = manifest[i];
      let dataUrl = item.data_url;
      if (!dataUrl) {
        const blob = await (await fetch('/image?i=' + i)).blob();
        dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
      }
      const t0 = performance.now();
      const f32 = await preprocessImageToTensor(dataUrl, 224, 224, 'imagenet');
      const inputTensor = new ort.Tensor('float32', f32, [1, 3, 224, 224]);
      const outMap = await session.run({ [inName]: inputTensor });
      const rawLogits = Array.from(outMap[outName].data);
      const probs = computeSoftmax(rawLogits);
      const formatted = formatInferenceResult(probs, rawLogits, performance.now() - t0, {
        modelName: 'frozen_eval_model.onnx',
        supportedClasses: TOMATO_DISEASE_CLASSES
      });
      results.push({
        index: item.index ?? i,
        local_rel_path: item.local_rel_path || null,
        source: item.source || null,
        true_class_index: item.class_index,
        predicted_class_index: formatted.predictedClassIndex,
        predicted_class_name: formatted.predictedClassName,
        confidence_label: formatted.confidenceLabel,
        top_confidence_percent: formatted.topConfidence,
        second_class_index: formatted.secondPrediction?.classIndex ?? null,
        top_margin_pp: formatted.topMargin,
        is_uncertain: formatted.uncertainty.isUncertain,
        is_weak_confidence: formatted.uncertainty.isWeakConfidence,
        is_ambiguous: formatted.uncertainty.isAmbiguous,
        warning_message: formatted.uncertainty.warningMessage || null,
        raw_logits: rawLogits
      });
    }

    await fetch('/done', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userAgent: navigator.userAgent, ortVersions: ort.env.versions, results })
    });
  } catch (err) {
    await fetch('/error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: err?.stack || String(err) })
    });
  }
</script></body></html>`;

  let server;
  let chromeProc;
  const donePromise = new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
      const urlPath = urlObj.pathname;
      if (urlPath === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
      } else if (urlPath === '/manifest.json') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(items));
      } else if (urlPath === '/model.onnx') {
        res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
        fs.createReadStream(onnxPath).pipe(res);
      } else if (urlPath === '/image') {
        const idx = Number(urlObj.searchParams.get('i'));
        const it = items[idx];
        if (!it || !it.local_rel_path) { res.writeHead(404); res.end('Not found'); return; }
        const abs = path.join(REPO_ROOT, it.local_rel_path);
        res.writeHead(200, { 'Content-Type': abs.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg' });
        fs.createReadStream(abs).pipe(res);
      } else if (urlPath.startsWith('/ort/')) {
        const f = path.join(ORT_DIST_DIR, path.basename(urlPath));
        if (!fs.existsSync(f)) { res.writeHead(404); res.end('Missing'); return; }
        res.writeHead(200, { 'Content-Type': f.endsWith('.wasm') ? 'application/wasm' : 'application/javascript; charset=utf-8' });
        fs.createReadStream(f).pipe(res);
      } else if (urlPath.startsWith('/src/') && urlPath.endsWith('.ts')) {
        const f = path.join(REPO_ROOT, urlPath.slice(1));
        if (!fs.existsSync(f)) { res.writeHead(404); res.end('Missing'); return; }
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(transpileTsFile(f));
      } else if (urlPath === '/done' && req.method === 'POST') {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => { res.writeHead(200); res.end('OK'); resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); });
      } else if (urlPath === '/error' && req.method === 'POST') {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => { res.writeHead(200); res.end('ERR'); reject(new Error(Buffer.concat(chunks).toString('utf8'))); });
      } else {
        res.writeHead(404); res.end('Not found');
      }
    });
  });

  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  const { port } = server.address();
  chromeProc = spawn(chromiumExe, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
    `http://127.0.0.1:${port}/`
  ], { stdio: 'ignore' });
  chromeProc.unref();
  server.unref();

  let timer;
  try {
    return await Promise.race([
      donePromise,
      new Promise((_, rej) => {
        timer = setTimeout(() => rej(new Error(`Browser evaluation timed out after ${timeoutMs}ms`)), timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    if (chromeProc && chromeProc.pid) {
      if (process.platform === 'win32') {
        try { execFileSync('taskkill', ['/F', '/PID', String(chromeProc.pid), '/T'], { stdio: 'ignore' }); } catch {}
      } else {
        chromeProc.kill('SIGKILL');
      }
    }
    if (server) {
      server.closeAllConnections?.();
      server.close();
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const getArg = (flag) => {
    const idx = args.indexOf(flag);
    return idx >= 0 ? args[idx + 1] : null;
  };
  const manifestPath = getArg('--manifest');
  const onnxPath = getArg('--onnx');
  const outPath = getArg('--out');
  if (!manifestPath || !onnxPath) {
    console.error('Usage: node scripts/browser_eval_harness.mjs --manifest <json> --onnx <onnx> [--out <json>]');
    process.exit(1);
  }
  const items = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const payload = await runBrowserEvaluation({ items, onnxPath });
  if (outPath) {
    fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
  }
  console.log(`Evaluated ${payload.results.length} items in ${payload.userAgent}`);
}

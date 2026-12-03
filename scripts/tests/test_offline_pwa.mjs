/**
 * Repository contract tests for the offline PWA pack.
 * Browser-level offline execution is covered separately by offline_pwa_e2e.py.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (name) => fs.readFileSync(path.join(ROOT, name), 'utf8');
const offline = read('src/utils/offline.ts');
const sw = read('public/sw.js');
const app = read('src/App.tsx');
const panel = read('src/components/offline/OfflineSetupPanel.tsx');
const sizes = read('src/services/onnx/downloadProgress.ts');

test('Offline pack includes all three supported classifiers and shared YOLO', () => {
  for (const model of [
    'tomato_mobilenetv3_v2.onnx', 'potato_disease.onnx',
    'chilli_disease.onnx', 'yolo11n_leaf_v1_best.onnx'
  ]) {
    assert.ok(offline.includes(model), 'Missing ' + model);
    assert.ok(sizes.includes(model), 'Download progress map missing ' + model);
  }
  assert.match(offline, /const paths = \[entry\.classifier, YOLO_PATH/);
  assert.match(offline, /includeSam \? SAM_PATHS : \[\]/);
  assert.match(offline, /sha256Hex\(data\)/);
  assert.match(offline, /verifyModelBytes\(asset, data\)/);
});

test('Offline readiness covers complete app, runtime and models, not just JS shell', () => {
  assert.match(offline, /status\.worker && status\.appShell && status\.javascript/);
  assert.match(offline, /status\.stylesheet && status\.wasm/);
  assert.match(offline, /missing\.length === 0/);
  for (const [key, value] of [
    ['SHELL_CACHE', 'agrivision-shell-v3'],
    ['ASSETS_CACHE', 'agrivision-assets-v3'],
    ['MODELS_CACHE', 'agrivision-models-v1']
  ]) {
    assert.ok(offline.includes(value), key + ' in app helper');
    assert.ok(sw.includes(value), key + ' in service worker');
  }
});

test('Service worker caches self-hosted ONNX and WASM assets but never private API calls', () => {
  assert.match(sw, /url\.pathname\.startsWith\('\/api\/'\)\) return/);
  assert.match(sw, /url\.pathname\.startsWith\('\/models\/'\) && url\.pathname\.endsWith\('\.onnx'\)/);
  assert.match(sw, /url\.pathname\.startsWith\('\/assets\/'\)/);
  assert.match(sw, /response\.status === 200/);
});

test('User can prepare offline packs from scanner and dedicated navigation', () => {
  assert.match(app, /id: "offline", label: "Offline"/);
  assert.match(app, /onOpenOffline=\{\(\) => setView\("offline"\)\}/);
  assert.match(panel, /Download for Offline Use/);
  assert.match(panel, /downloadOfflinePack\(crop, includeSam, setProgress\)/);
  assert.match(panel, /Ready offline/);
  assert.match(panel, /airplane mode enabled/);
});

test('TypeScript offline modules transpile without diagnostics', () => {
  for (const file of ['src/utils/offline.ts', 'src/components/offline/OfflineSetupPanel.tsx']) {
    const result = ts.transpileModule(read(file), {
      fileName: file,
      reportDiagnostics: true,
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }
    });
    const errors = (result.diagnostics || []).filter((d) => d.category === ts.DiagnosticCategory.Error);
    assert.deepEqual(errors.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n')), [], file);
  }
});

/**
 * Unit Tests for AgriChat AI (Track B) & Smart Care Plans / Plant Diary (Track C)
 * -------------------------------------------------------------------------------
 * Runs directly with `node --test` using TypeScript compilation of the actual
 * production modules (knowledgeBase.ts, agrichatService.ts, plantDiaryService.ts).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Lightweight CommonJS loader for TypeScript modules under src/
function loadTsModule(relPath) {
  const cache = new Map();
  function resolveAndLoad(absPath) {
    const normalized = absPath.endsWith('.ts') ? absPath : `${absPath}.ts`;
    if (cache.has(normalized)) return cache.get(normalized).exports;

    const source = fs.readFileSync(normalized, 'utf8');
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true
      }
    });

    const mod = { exports: {} };
    cache.set(normalized, mod);

    const localRequire = (spec) => {
      if (spec.startsWith('.')) {
        return resolveAndLoad(path.resolve(path.dirname(normalized), spec));
      }
      return require(spec);
    };

    const fn = new vm.Script(`(function(exports, require, module, __filename, __dirname) {\n${outputText}\n})`, {
      filename: normalized
    }).runInThisContext();
    fn(mod.exports, localRequire, mod, normalized, path.dirname(normalized));
    return mod.exports;
  }
  return resolveAndLoad(path.join(REPO_ROOT, relPath));
}

const kbMod = loadTsModule('src/services/agrichat/knowledgeBase.ts');
const chatMod = loadTsModule('src/services/agrichat/agrichatService.ts');
const diaryMod = loadTsModule('src/services/diary/plantDiaryService.ts');

test('Track B: retrieveCuratedKnowledge retrieves cited entries for Tomato Late Blight', () => {
  const { entries, citations } = kbMod.retrieveCuratedKnowledge('How do I manage tomato late blight?', {
    cropId: 'tomato',
    cropName: 'Tomato',
    diseaseId: 'tomato-late-blight',
    diseaseName: 'Tomato Late Blight',
    confidence: 88.4,
    confidenceLevel: 'High',
    isUncertain: false
  });

  assert.ok(entries.length >= 1);
  assert.equal(entries[0].id, 'tomato-late-blight');
  assert.ok(citations.length >= 1);
  assert.equal(citations[0].id, 'tomato-late-blight');
  assert.ok(citations[0].scientificName.length > 0);
});

test('Track B: generateLocalOfflineReply explicitly labels Offline KB Demo Mode and handles uncertainty', () => {
  const res = chatMod.generateLocalOfflineReply('What should I do?', {
    cropId: 'tomato',
    cropName: 'Tomato',
    diseaseId: 'tomato-bacterial-spot',
    diseaseName: 'Tomato Bacterial Spot',
    confidence: 51.2,
    confidenceLevel: 'Low',
    isUncertain: true,
    topMargin: 4.1,
    secondCandidateName: 'Tomato Septoria Leaf Spot'
  });

  assert.equal(res.mode, 'offline-kb');
  assert.equal(res.providerConfigured, false);
  assert.match(res.reply, /Offline KB Demo Mode/i);
  assert.match(res.reply, /Uncertainty Notice/i);
  assert.match(res.reply, /extension officer|agronomist/i);
  assert.ok(res.citations.length >= 1);
});

test('Track B: getAgriChatUiStrings supports English and extensible locale fallback', () => {
  const enStrings = chatMod.getAgriChatUiStrings('en');
  const hiStrings = chatMod.getAgriChatUiStrings('hi');
  assert.equal(enStrings.title, 'AgriChat AI');
  assert.equal(hiStrings.title, 'AgriChat AI');
});

test('Track C: buildCarePlanFromScan generates non-prescriptive checklist with uncertainty escalation', () => {
  const plan = diaryMod.buildCarePlanFromScan({
    plantId: 'plant-1',
    nowIso: '2026-12-01T00:00:00.000Z',
    result: {
      scanId: 'scan-123',
      timestamp: '2026-12-01T00:00:00.000Z',
      crop: { id: 'tomato', name: 'Tomato', scientificName: 'Solanum lycopersicum', icon: '🍅', accentColor: '#28421F', description: '', supported: true, commonDiseasesCount: 10, sampleImageUrl: '' },
      predictedClassIndex: 2,
      predictedClassName: 'Tomato___Late_blight',
      disease: {
        id: 'tomato-late-blight',
        cropId: 'tomato',
        name: 'Tomato Late Blight',
        scientificName: 'Phytophthora infestans',
        description: 'Fungal-like oomycete disease.',
        commonSymptoms: ['Water-soaked lesions'],
        generalManagement: ['Remove infected leaves carefully.'],
        preventativeMeasures: ['Improve airflow.']
      },
      imageUrl: 'data:image/png;base64,AAAA',
      pipelineStages: [],
      confidence: 55.0,
      confidenceLevel: 'Low',
      confidenceLabel: 'Low-confidence AI assessment (not a confirmed diagnosis)',
      classProbabilities: [],
      rawLogits: [],
      imageQuality: { isSuitable: true },
      isMockPrediction: false,
      uncertainty: {
        isUncertain: true,
        isWeakConfidence: true,
        isAmbiguous: false,
        topConfidence: 55.0,
        secondConfidence: 30.0,
        topMargin: 25.0,
        confidenceThreshold: 60.0,
        marginThreshold: 10.0,
        reasons: ['Low confidence']
      }
    }
  });

  assert.equal(plan.plantId, 'plant-1');
  assert.equal(plan.reminderIntervalDays, 2);
  assert.equal(plan.nextCheckAt, '2026-12-03T00:00:00.000Z');
  assert.ok(plan.tasks.some((t) => t.source === 'escalation'));
  assert.ok(plan.tasks.some((t) => t.id === 'task-followup-photo'));

  const dueStatus = diaryMod.getReminderStatus('2026-12-03T00:00:00.000Z', new Date('2026-12-04T00:00:00.000Z'));
  assert.equal(dueStatus.isDue, true);
  const upcomingStatus = diaryMod.getReminderStatus('2026-12-03T00:00:00.000Z', new Date('2026-12-01T00:00:00.000Z'));
  assert.equal(upcomingStatus.isDue, false);
});

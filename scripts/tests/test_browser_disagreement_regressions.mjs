/**
 * Regression Tests for Browser vs. Python Disagreement Cases (Phase 5, Track A)
 * ----------------------------------------------------------------------------
 * Tests the 3 top-1 disagreement cases (indices 5, 14, 68) and 9 uncertainty-flag
 * disagreement cases (indices 17, 30, 58, 63, 68, 94, 108, 110, 134) using the
 * authoritative Chromium browser pipeline on permitted internal validation data.
 *
 * Also verifies safety guardrails (refuses data/benchmark/ paths and labels all
 * outputs as AI assessments rather than confirmed diagnoses).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBrowserEvaluation, findChromiumExecutable } from '../browser_eval_harness.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const VAL_255_PATH = path.join(REPO_ROOT, 'training_artifacts', 'experiments', 'phase_c_20261201_browser_parity', 'val_255_manifest.json');
const CANDIDATE_ONNX = path.join(REPO_ROOT, 'training_artifacts', 'experiments', 'phase_c_20261201_eval_gate', 'tomato_mobilenetv3_candidate.onnx');

const TOP1_DISAGREEMENT_INDICES = [5, 14, 68];
const UNC_DISAGREEMENT_INDICES = [17, 30, 58, 63, 68, 94, 108, 110, 134];
const ALL_CASE_INDICES = Array.from(new Set([...TOP1_DISAGREEMENT_INDICES, ...UNC_DISAGREEMENT_INDICES])).sort((a, b) => a - b);

test('Safety Guard: browser_eval_harness rejects held-out data/benchmark/ paths', async () => {
  await assert.rejects(
    () => runBrowserEvaluation({
      items: [{ local_rel_path: 'data/benchmark/plantdoc_test/sample.jpg', class_index: 0 }],
      onnxPath: path.join(REPO_ROOT, 'public', 'models', 'tomato_mobilenetv3_v2.onnx')
    }),
    /SAFETY VIOLATION/
  );
});

const hasLocalValidationAssets = fs.existsSync(VAL_255_PATH) && fs.existsSync(CANDIDATE_ONNX) && Boolean(findChromiumExecutable());

test('Browser Disagreement Regressions: 3 top-1 + 9 uncertainty cases (N=11 unique internal val images)', { skip: !hasLocalValidationAssets }, async () => {
  const val255 = JSON.parse(fs.readFileSync(VAL_255_PATH, 'utf8'));
  const subset = ALL_CASE_INDICES.map((idx) => ({ ...val255[idx], index: idx }));

  const payload = await runBrowserEvaluation({
    items: subset,
    onnxPath: CANDIDATE_ONNX
  });

  assert.equal(payload.results.length, 11);
  for (const r of payload.results) {
    assert.ok(r.predicted_class_index >= 0 && r.predicted_class_index <= 9, `Valid class index for ${r.index}`);
    assert.equal(r.raw_logits.length, 10);
    assert.ok(r.raw_logits.every((v) => Number.isFinite(v)), `Finite logits for ${r.index}`);
    assert.match(r.confidence_label, /AI assessment/i, 'Must label output as AI assessment');
    assert.match(r.confidence_label, /not a confirmed diagnosis/i, 'Must state not a confirmed diagnosis');
  }

  // Verify the 3 top-1 disagreement cases produce deterministic browser predictions & uncertainty flags
  const byIdx = Object.fromEntries(payload.results.map((r) => [r.index, r]));
  assert.equal(byIdx[5].predicted_class_index, 4);
  assert.equal(byIdx[5].is_uncertain, true);

  assert.equal(byIdx[14].predicted_class_index, 0);
  assert.equal(byIdx[14].is_uncertain, true);

  assert.equal(byIdx[68].predicted_class_index, 2);
  assert.equal(byIdx[68].is_uncertain, false);

  // Verify all 9 uncertainty-disagreement cases have valid confidence & margin values
  for (const idx of UNC_DISAGREEMENT_INDICES) {
    const r = byIdx[idx];
    assert.ok(r.top_confidence_percent >= 0 && r.top_confidence_percent <= 100);
    assert.ok(r.top_margin_pp >= 0 && r.top_margin_pp <= 100);
    if (r.is_uncertain) {
      assert.ok(r.warning_message && r.warning_message.length > 0, `Warning message expected for uncertain idx ${idx}`);
    }
  }
});

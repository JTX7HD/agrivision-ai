/** Tests for the field-check summary with fixed photo outcomes (no models). */
import assert from 'node:assert/strict';
import { summariseField, type FieldPhotoOutcome } from '../src/services/fieldCheck/fieldVerdict.ts';

let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`  ✓ ${name}`); };
const lb: FieldPhotoOutcome = { rejected: false, diseaseId: 'tomato-late-blight', diseaseName: 'Late Blight', confidence: 92 };
const eb: FieldPhotoOutcome = { rejected: false, diseaseId: 'tomato-early-blight', diseaseName: 'Early Blight', confidence: 85 };
const ok: FieldPhotoOutcome = { rejected: false, diseaseId: 'tomato-healthy', diseaseName: 'Healthy', isHealthy: true, confidence: 90 };
const unsure: FieldPhotoOutcome = { ...lb, uncertain: true, confidence: 51 };
const bad: FieldPhotoOutcome = { rejected: true, rejectReason: 'Too blurry' };

test('counts each disease in confident photos, most first', () => {
  const v = summariseField([lb, lb, lb, eb, ok, ok, unsure, bad]);
  assert.equal(v.kind, 'disease-found');
  assert.deepEqual(v.diseases.map((d) => [d.diseaseName, d.photos]), [['Late Blight', 3], ['Early Blight', 1]]);
  assert.deepEqual([v.total, v.confident, v.healthy, v.unclear, v.rejected], [8, 6, 2, 1, 1]);
});
test('not-sure results are never counted as a disease', () => {
  const v = summariseField([unsure, unsure, ok, ok, ok]);
  assert.equal(v.kind, 'all-healthy');
  assert.equal(v.diseases.length, 0);
  assert.equal(v.unclear, 2);
});
test('too few confident photos: asks for more', () => {
  assert.equal(summariseField([ok, ok, unsure, bad, bad]).kind, 'not-enough');
});
test('one confident disease photo is still shown', () => {
  const v = summariseField([lb, unsure, bad]);
  assert.equal(v.kind, 'disease-found');
  assert.equal(v.diseases[0].photos, 1);
});
test('all refused: not enough', () => {
  const v = summariseField([bad, bad, bad]);
  assert.equal(v.kind, 'not-enough');
  assert.equal(v.rejected, 3);
});
test('empty list', () => {
  assert.equal(summariseField([]).kind, 'not-enough');
});
console.log(`All ${passed} field-check summary tests passed.`);

/** Checks the leaf gate wiring (decision rule, pipeline refusal, offline list, size table). Run: npx tsx scripts/test_leaf_gate.ts */
import { statSync } from 'node:fs';
import { PipelineOrchestrator } from '../src/services/pipeline/pipelineOrchestrator';
import { LEAF_GATE_MESSAGE, LEAF_GATE_THRESHOLD, decideLeaf, leafProbabilityFromLogits, runLeafGate } from '../src/services/pipeline/leafGateService';
import { LEAF_GATE_MODEL, SCAN_MODELS } from '../src/services/pipeline/modelPaths';
import { KNOWN_MODEL_BYTES } from '../src/services/onnx/downloadProgress';

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  ' + extra}`); };

ok('equal logits give 0.5', Math.abs(leafProbabilityFromLogits([1, 1]) - 0.5) < 1e-9);
ok('strong leaf logit gives p near 1', leafProbabilityFromLogits([-4, 4]) > 0.999);
ok('strong other logit gives p near 0', leafProbabilityFromLogits([4, -4]) < 0.001);
ok('large logits do not overflow', Number.isFinite(leafProbabilityFromLogits([1000, 1001])));
ok('threshold is the validation-chosen 0.79', LEAF_GATE_THRESHOLD === 0.79);
ok('p just below threshold is refused, at threshold accepted', !decideLeaf(0.789) && decideLeaf(0.79));
ok('gate does nothing without a browser (tests, SSR)', (await runLeafGate('data:image/jpeg;base64,xx')) === null);
ok('every crop downloads the gate for offline use', Object.values(SCAN_MODELS).every((l) => (l as readonly string[]).includes(LEAF_GATE_MODEL)));
ok('size table matches the shipped model file', KNOWN_MODEL_BYTES[LEAF_GATE_MODEL] === statSync('public/models/leaf_gate_v2.onnx').size);

const suitable = async () => ({ isSuitable: true });
const stopHere = { name: 'stop', modelIdentifier: 'stop', detectLeaves: async () => { throw new Error('REACHED_DETECTION'); } } as any;
const run = async (gate: any) => {
  const o = new PipelineOrchestrator();
  o.setQualityValidator(suitable);
  o.setDetector(stopHere);
  o.setLeafGate(gate);
  const stages: any[] = [];
  try { await o.run('x', { cropId: 'tomato', onProgress: (s: any) => stages.push(s) }); return { err: 'none', stages }; }
  catch (e: any) { return { err: String(e.message), stages }; }
};

const refused = await run(async () => ({ isLeaf: false, leafProbability: 0.02, inferenceTimeMs: 5 }));
ok('non-leaf photo is refused with the leaf message', refused.err === LEAF_GATE_MESSAGE, refused.err);
ok('a refused photo never reaches leaf detection', !refused.err.includes('REACHED_DETECTION'));
ok('the refusal is shown on the first pipeline stage', refused.stages.some((s) => s.id === 'quality' && s.status === 'failed' && s.outputSummary === LEAF_GATE_MESSAGE));
const accepted = await run(async () => ({ isLeaf: true, leafProbability: 0.97, inferenceTimeMs: 5 }));
ok('a leaf photo continues on to detection', accepted.err.includes('REACHED_DETECTION'), accepted.err);
const skipped = await run(async () => null);
ok('no gate result (no browser) continues on', skipped.err.includes('REACHED_DETECTION'), skipped.err);
const broken = await run(async () => { throw new Error('Could not load the leaf check.'); });
ok('a gate that cannot load refuses instead of letting photos through', broken.err === 'Could not load the leaf check.' && !broken.err.includes('REACHED_DETECTION'), broken.err);
console.log(`\nTEST RESULTS: ${pass} PASSED, ${fail} FAILED`);
process.exit(fail ? 1 : 0);

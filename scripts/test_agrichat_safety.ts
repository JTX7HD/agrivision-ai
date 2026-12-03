/**
 * AgriChat safety tests. Pure logic only: reads the knowledge base in memory, writes no files,
 * makes no network calls.  Run:  npx tsx scripts/test_agrichat_safety.ts
 */
import assert from 'node:assert/strict';
import { containsUnsafeAdvice, filterUnsafeAdvice, SAFETY_REMOVAL_NOTICE } from '../src/services/agrichat/safetyFilter';
import { buildGroundedReply, explainScan } from '../src/services/agrichat/offlineReply';
import { DISEASES_KNOWLEDGE_BASE } from '../src/data/diseasesData';
import type { AgriChatScanContext } from '../src/services/agrichat/knowledgeBase';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log('AgriChat safety filter');

const unsafe = [
  'Spray mancozeb at the first sign of spots.',
  'Use Copper Oxychloride 50% WP.',
  'Mix 2 g/L of the fungicide and spray every 10 days.',
  'Apply 0.5 ml per litre of water.',
  'Use 2 grams in 1 litre of water.',
  'Apply 200 g per acre.',
  'Treat seed at 2 g/kg seed.',
  'A 0.2% solution works well.',
  'Imidacloprid 17.8 SL controls whiteflies.',
  'Spray lambda-cyhalothrin on the plants.',
  'Use wettable sulphur for powdery mildew.',
  '2 मिली प्रति लीटर पानी में मिलाकर छिड़काव करें।',
  '३ ग्राम दवा प्रति लीटर।',
];
for (const s of unsafe) {
  test(`blocks: ${s}`, () => assert.equal(containsUnsafeAdvice(s), true));
}

const safe = [
  'The AI is 87.7% confident, but the top two guesses are only 4.1 points apart.',
  'Practice a 3-year crop rotation with non-solanaceous crops.',
  'Remove infected leaves and destroy them away from the field.',
  'Ask your local agriculture officer (KVK) which fungicide is approved and the correct dose.',
  'Neem-based products are sometimes used; ask your KVK first.',
  'Sulphur deficiency can cause pale young leaves.',
];
for (const s of safe) {
  test(`allows: ${s}`, () => assert.equal(containsUnsafeAdvice(s), false));
}

test('removes only the unsafe sentence and adds the notice', () => {
  const input = 'Late blight spreads fast in wet weather. Spray mancozeb at 2 g/L. Remove infected plants.';
  const out = filterUnsafeAdvice(input);
  assert.equal(out.removed, 1);
  assert.ok(out.text.includes('Late blight spreads fast'));
  assert.ok(out.text.includes('Remove infected plants'));
  assert.ok(!/mancozeb/i.test(out.text));
  assert.ok(out.text.endsWith(SAFETY_REMOVAL_NOTICE));
});

test('drops list items that become empty', () => {
  const out = filterUnsafeAdvice('**What to do:**\n- Remove infected leaves.\n- Spray carbendazim 1 g/L.\n- Water at the base.');
  assert.ok(!out.text.includes('\n- \n'));
  assert.ok(!/carbendazim/i.test(out.text));
  assert.ok(out.text.includes('- Water at the base.'));
});

test('leaves safe text unchanged', () => {
  const input = 'Remove infected leaves. Water at the base of the plant.';
  assert.deepEqual(filterUnsafeAdvice(input), { text: input, removed: 0 });
});

console.log('\nKnowledge base');

test('no knowledge-base entry contains products or doses', () => {
  for (const e of Object.values(DISEASES_KNOWLEDGE_BASE)) {
    for (const line of [e.description, ...e.commonSymptoms, ...e.generalManagement, ...e.preventativeMeasures]) {
      assert.equal(containsUnsafeAdvice(line), false, `${e.id}: ${line}`);
    }
  }
});

test('every listed source has a https link and a checked date', () => {
  const checked = Object.values(DISEASES_KNOWLEDGE_BASE).filter((e) => (e.sources ?? []).length > 0);
  assert.ok(checked.length >= 9, `only ${checked.length} entries have sources`);
  for (const e of checked) {
    for (const src of e.sources ?? []) {
      assert.match(src.url, /^https:\/\//, e.id);
      assert.match(src.checked, /^\d{4}-\d{2}-\d{2}$/, e.id);
    }
  }
});

console.log('\nScan explanation');

const uncertainChilli: AgriChatScanContext = {
  cropId: 'chilli',
  cropName: 'Chilli Pepper (Capsicum annuum)',
  diseaseId: 'chilli-white-spot',
  diseaseName: 'Chilli Anthracnose / White Spot',
  confidence: 48.2,
  confidenceLevel: 'Low',
  isUncertain: true,
  isWeakConfidence: true,
  isAmbiguous: true,
  topMargin: 6.1,
  secondCandidateName: 'Chilli Leaf Curl Virus',
  topCandidates: [
    { name: 'Chilli Anthracnose / White Spot', probability: 48.2 },
    { name: 'Chilli Leaf Curl Virus', probability: 42.1 },
    { name: 'Healthy Chilli Leaf', probability: 5.0 },
  ],
  modelStatus: 'experimental',
};

test('explains top guesses, uncertainty and experimental model', () => {
  const text = explainScan(uncertainChilli).join('\n');
  assert.ok(text.includes('Chilli Anthracnose / White Spot 48.2%'));
  assert.ok(text.includes('Chilli Leaf Curl Virus 42.1%'));
  assert.ok(text.includes('not sure'));
  assert.ok(text.includes('6.1 points apart'));
  assert.ok(text.includes('still being tested'));
});

test('uncertain scan reply tells the farmer to check before acting', () => {
  const { reply, citations } = buildGroundedReply('What should I do?', uncertainChilli);
  assert.ok(reply.includes('**Before you act:**'));
  assert.ok(reply.includes('not a confirmed diagnosis'));
  assert.equal(containsUnsafeAdvice(reply), false);
  assert.ok(citations.length > 0);
});

test('confident tomato scan does not claim uncertainty', () => {
  const text = explainScan({
    ...uncertainChilli,
    cropId: 'tomato',
    cropName: 'Tomato',
    isUncertain: false,
    isWeakConfidence: false,
    isAmbiguous: false,
    modelStatus: 'field-tested',
  }).join('\n');
  assert.ok(!text.includes('not sure'));
  assert.ok(!text.includes('still being tested'));
});

test('a disease named in the question wins over the attached scan', () => {
  const { reply } = buildGroundedReply('potato late blight what should I do', {
    ...uncertainChilli,
    cropId: 'potato',
    cropName: 'Potato',
    diseaseId: 'potato-early-blight',
    diseaseName: 'Potato Early Blight',
  });
  assert.ok(reply.includes('**Potato Late Blight**'));
});

console.log(`\nAll ${passed} AgriChat safety tests passed.`);

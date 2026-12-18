import { statSync } from 'node:fs';
import { BANANA_DISEASE_CLASSES, BananaClassifierAdapter, getCropClassifierAdapter } from '../src/services/pipeline/cropAdapters';
import { SCAN_MODELS, BANANA_MODEL } from '../src/services/pipeline/modelPaths';
import { KNOWN_MODEL_BYTES } from '../src/services/onnx/downloadProgress';
import { DISEASES_KNOWLEDGE_BASE } from '../src/data/diseasesData';
import { CROPS_DATA } from '../src/data/cropsData';

let failed = 0;
const check = (ok: boolean, msg: string) => { console.log(`${ok ? '  ok  ' : '  FAIL'} ${msg}`); if (!ok) failed++; };

const a = new BananaClassifierAdapter();
check(getCropClassifierAdapter('banana') === a || getCropClassifierAdapter('banana').cropId === 'banana', 'registry returns the banana adapter');
check(a.supportedClasses.length === 3 && a.modelInfo.outputShape[1] === 3, 'three classes');
check(BANANA_DISEASE_CLASSES.map((c) => c.className).join() === 'Banana__Black_Sigatoka,Banana__Fusarium_Wilt,Banana__Healthy_Leaf', 'class order = training order');
for (const c of BANANA_DISEASE_CLASSES) {
  const d = DISEASES_KNOWLEDGE_BASE[c.databaseId];
  check(!!d && d.cropId === 'banana' && d.commonSymptoms.length > 0, `knowledge entry for ${c.databaseId}`);
  check(a.mapClassIndexToDisease(c.index).id === c.databaseId, `index ${c.index} maps to ${c.databaseId}`);
}
check((SCAN_MODELS.banana as readonly string[]).includes(BANANA_MODEL), 'offline download list includes the banana model');
check(KNOWN_MODEL_BYTES[BANANA_MODEL] === statSync('public/models/banana_field_gradcam.onnx').size, 'size table matches the file');
check(CROPS_DATA.find((c) => c.id === 'banana')?.supported === true, 'banana is enabled in the crop picker');
check(/Tanzania/.test(a.modelInfo.evaluationNote ?? '') && /one source/.test(a.modelInfo.evaluationNote ?? ''), 'model note states the single-source limit');
console.log(failed ? `\n${failed} FAILED` : '\nall banana wiring checks passed');
process.exit(failed ? 1 : 0);

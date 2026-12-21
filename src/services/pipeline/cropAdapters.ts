import type { CropId, ClassifierModelInfo, DiseaseKnowledge } from '../../models/types';
import type { FormattedONNXResult, ResultFormatterOptions } from '../onnx/resultFormatter';
import { runONNXInference } from '../onnx/inferenceEngine';
import { TOMATO_DISEASE_CLASSES, type ClassMappingEntry } from '../onnx/classMapper';
import { DISEASES_KNOWLEDGE_BASE } from '../../data/diseasesData';
import { TOMATO_MAIN_MODEL, TOMATO_HEALTHY_CHECK_MODEL, POTATO_MODEL, CHILLI_MODEL, MAIZE_MODEL, BANANA_MODEL } from './modelPaths';
import { VIEW_SETS, type ViewKind } from '../onnx/multiView';

/**
 * Multi-view ("steadier answers"): average the photo with flipped copies of it. Switched on only for crops that passed
 * the rule written before testing (scripts/evaluate_multiview.py, docs/eval/multiview_check.md): not fewer right answers
 * and not more wrong answers above 90% on held-out test photos. Potato failed (one more wrong answer above 90%);
 * chilli has no fair test photos, so both stay single view. Explanations always use the photo only.
 */
export const MULTI_VIEW: Partial<Record<CropId, readonly ViewKind[]>> = {
  tomato: VIEW_SETS.V4,
  maize: VIEW_SETS.V4,
  banana: VIEW_SETS.V2,
};
export { TOMATO_HEALTHY_CHECK_MODEL };

export class CropModelUnavailableError extends Error {
  public readonly cropId: CropId;
  public readonly expectedModelPath: string;

  constructor(cropId: CropId, expectedModelPath: string) {
    super(
      `Dedicated trained model for '${cropId}' (expected at '${expectedModelPath}') is not installed. ` +
      `Automated routing to another crop's model (e.g. Tomato) is strictly prohibited by AgriVision AI safety boundaries.`
    );
    this.name = 'CropModelUnavailableError';
    this.cropId = cropId;
    this.expectedModelPath = expectedModelPath;
  }
}

export interface ICropClassifierAdapter {
  readonly cropId: CropId;
  readonly cropName: string;
  readonly modelInfo: ClassifierModelInfo;
  readonly supportedClasses: ClassMappingEntry[];
  classify(imageDataUrl: string, uncertaintyConfig?: ResultFormatterOptions): Promise<FormattedONNXResult>;
  /**
   * Optional: re-run only the model that produced `reference` (for adapters that combine several models),
   * so explanations perturb one model instead of switching between models.
   */
  classifyWithSameModel?(imageDataUrl: string, reference: FormattedONNXResult): Promise<FormattedONNXResult>;
  mapClassIndexToDisease(classIndex: number): DiseaseKnowledge;
}

// `_gradcam` files: same weights and identical class scores as the original files, plus a Grad-CAM output
// (scripts/add_gradcam_output.py). The original files are kept unchanged.
/**
 * Healthy-leaf check: a copy of the main model fine-tuned on field photos (phone-camera and background augmentation).
 * The main model almost never answers "Healthy" on real field photos; this one does.
 * Rule ("Fix B"): if the check model's top answer is Healthy with at least HEALTHY_CHECK_MIN_PERCENT, show its result;
 * otherwise show the main model's result. Threshold chosen on PlantDoc validation photos, measured with this
 * browser preprocessing (the check model reacts more than the main model to how the browser resizes photos).
 * Tested in the browser: PlantDoc field test 63/96 (main model alone 62), 323 Pakistan field photos 121 (main 105;
 * all 16 of its "Healthy" answers there were right), lab photos 84/84. See docs/TOMATO_FIELD_CANDIDATE_RESULTS_2026-12-03.md.
 */

const TOMATO_HEALTHY_INDEX = 9;
const HEALTHY_CHECK_MIN_PERCENT = 60;

/**
 * Production Candidate Tomato Classifier Adapter (MobileNetV3 V2 + healthy-leaf check)
 */
export class TomatoClassifierAdapter implements ICropClassifierAdapter {
  public readonly cropId: CropId = 'tomato';
  public readonly cropName = 'Tomato (Solanum lycopersicum)';
  public readonly supportedClasses = TOMATO_DISEASE_CLASSES;

  public readonly modelInfo: ClassifierModelInfo = {
    modelName: 'MobileNetV3 V2',
    version: '2.1-healthy-check',
    checkpoint: 'best_tomato_mobilenetv3_v2.pth',
    plantVillageAccuracy: 100,
    plantDocAccuracy: 46.0,
    evaluationStatus: 'field-tested',
    evaluationNote: 'PlantVillage sample 100/100 and PlantDoc field sample 29/63 (46.0%), from docs/FIELD_ACCURACY_AUDIT_2026-11-15.md. With the healthy-leaf check (2026-12-03, measured in the browser): PlantDoc field test 63/96, 323 Pakistan field photos 121/323 (37.5%, labels not expert-checked). Field accuracy is low; treat results as a first opinion.',
    description: 'Production tomato foliar disease classifier with a field-trained healthy-leaf check and uncertainty gating.',
    executionProvider: 'ONNX Runtime WebAssembly (WASM)',
    inputShape: [1, 3, 224, 224],
    outputShape: [1, 10]
  };

  private runModel(
    imageDataUrl: string,
    modelPath: string,
    uncertaintyConfig?: ResultFormatterOptions,
    views?: readonly ViewKind[]
  ): Promise<FormattedONNXResult> {
    const label = modelPath === TOMATO_HEALTHY_CHECK_MODEL ? 'MobileNetV3 field healthy-leaf check' : this.modelInfo.modelName;
    return runONNXInference(imageDataUrl, modelPath, {
      ...uncertaintyConfig,
      modelName: `${label} (${modelPath})`,
      normalization: 'imagenet',
      expectedClassCount: 10,
      hasSoftmax: false,
      supportedClasses: this.supportedClasses,
      mapClassIndexToDisease: (idx) => this.mapClassIndexToDisease(idx),
      views
    });
  }

  public async classify(
    imageDataUrl: string,
    uncertaintyConfig?: ResultFormatterOptions
  ): Promise<FormattedONNXResult> {
    // 1. Healthy-leaf check. If its model cannot load (e.g. offline before first download), fall back to the main model.
    try {
      const check = await this.runModel(imageDataUrl, TOMATO_HEALTHY_CHECK_MODEL, uncertaintyConfig, MULTI_VIEW.tomato);
      if (check.predictedClassIndex === TOMATO_HEALTHY_INDEX && check.topConfidence >= HEALTHY_CHECK_MIN_PERCENT) {
        return check;
      }
    } catch (err) {
      console.warn('[AgriVision AI] Healthy-leaf check unavailable; using the main tomato model only.', err);
    }

    // 2. Main disease model.
    return this.runModel(imageDataUrl, TOMATO_MAIN_MODEL, uncertaintyConfig, MULTI_VIEW.tomato);
  }

  public classifyWithSameModel(imageDataUrl: string, reference: FormattedONNXResult): Promise<FormattedONNXResult> {
    const path = reference.modelName.includes(TOMATO_HEALTHY_CHECK_MODEL) ? TOMATO_HEALTHY_CHECK_MODEL : TOMATO_MAIN_MODEL;
    return this.runModel(imageDataUrl, path);
  }

  public mapClassIndexToDisease(classIndex: number): DiseaseKnowledge {
    const entry = this.supportedClasses.find((c) => c.index === classIndex);
    const dbId = entry ? entry.databaseId : 'tomato-healthy';
    return DISEASES_KNOWLEDGE_BASE[dbId] || DISEASES_KNOWLEDGE_BASE['tomato-healthy'];
  }
}

/**
 * AgriVision potato field model (MobileNetV3-Large, trained 2026-12-03 on Tanzania farm photos + PlantDoc photos;
 * see docs/eval/potato_tanzania_check.md). Replaces the third-party YOLO26s-cls model, whose file
 * (potato_disease.onnx) is kept but no longer used. Same 3 classes, same order:
 * 0 Potato__Early_Blight
 * 1 Potato__Healthy_Leaf
 * 2 Potato__Late_Blight
 */
export const POTATO_DISEASE_CLASSES: ClassMappingEntry[] = [
  { index: 0, className: 'Potato__Early_Blight', databaseId: 'potato-early-blight', displayName: 'Potato Early Blight' },
  { index: 1, className: 'Potato__Healthy_Leaf', databaseId: 'potato-healthy', displayName: 'Healthy Potato Leaf' },
  { index: 2, className: 'Potato__Late_Blight', databaseId: 'potato-late-blight', displayName: 'Potato Late Blight' }
];

export const POTATO_MODEL_METADATA: ClassifierModelInfo = {
  modelName: 'AgriVision Potato Field Model (MobileNetV3)',
  version: '2.0-field-mixed',
  checkpoint: 'potato_field_mixed_gradcam.onnx',
  plantVillageAccuracy: null,
  plantDocAccuracy: 67.3,
  evaluationStatus: 'experimental',
  evaluationNote: 'Trained on Tanzania farm photos and PlantDoc photos. Measured in the browser on photos kept out of training: 35 of 52 PlantDoc blight photos (67%, a small test) and 224 of 230 Tanzania photos (97%). Early and late blight can still be confused, and healthy leaves were only tested on Tanzania photos, so confirm with an expert (docs/eval/potato_tanzania_check.md).',
  description: 'AgriVision MobileNetV3 potato classifier for Early Blight, Late Blight and Healthy leaves, trained on real farm photos.',
  executionProvider: 'ONNX Runtime WebAssembly (WASM)',
  inputShape: [1, 3, 224, 224],
  outputShape: [1, 3]
};

/**
 * Potato results under 75% are marked uncertain (other crops use the 60% default). Provisional, not calibrated:
 * chosen on validation photos to flag more wrong answers while flagging at most ~5% of right ones on farm photos.
 * One-time test check (live model, app preprocessing), wrong answers flagged / right answers flagged, 60% -> 75%:
 *   Tanzania farm 1/5 -> 1/5, 1% -> 4%;  PlantDoc field 3/17 -> 5/17, 9% -> 29%;  PlantVillage lab 17/111 -> 40/111, 6% -> 11%.
 * Many of this model's wrong answers are above 90%, so no threshold catches them; see the blight look-alike notice
 * in DiseaseResultCard.tsx.
 */
export const POTATO_CONFIDENCE_THRESHOLD = 75.0;

export class PotatoClassifierAdapter implements ICropClassifierAdapter {
  public readonly cropId: CropId = 'potato';
  public readonly cropName = 'Potato (Solanum tuberosum)';
  public readonly supportedClasses = POTATO_DISEASE_CLASSES;
  public readonly expectedModelPath = POTATO_MODEL;
  public readonly modelInfo: ClassifierModelInfo = POTATO_MODEL_METADATA;

  public async classify(
    imageDataUrl: string,
    uncertaintyConfig?: ResultFormatterOptions
  ): Promise<FormattedONNXResult> {
    try {
      return await runONNXInference(imageDataUrl, this.expectedModelPath, {
        confidenceThreshold: POTATO_CONFIDENCE_THRESHOLD,
        ...uncertaintyConfig,
        modelName: `${this.modelInfo.modelName} (${this.expectedModelPath})`,
        normalization: 'imagenet',
        expectedClassCount: 3,
        hasSoftmax: false,
        supportedClasses: this.supportedClasses,
        mapClassIndexToDisease: (idx) => this.mapClassIndexToDisease(idx)
      });
    } catch (err) {
      if (err instanceof CropModelUnavailableError) throw err;
      throw new CropModelUnavailableError(this.cropId, this.expectedModelPath);
    }
  }

  public mapClassIndexToDisease(classIndex: number): DiseaseKnowledge {
    const entry = this.supportedClasses.find((c) => c.index === classIndex);
    const dbId = entry ? entry.databaseId : 'potato-healthy';
    return DISEASES_KNOWLEDGE_BASE[dbId] || DISEASES_KNOWLEDGE_BASE['potato-healthy'];
  }
}

/**
 * Verified KrishokTech Chilli Pathology Classifier (YOLO26n-cls)
 * Authoritative 8 classes strictly matching chilli_class_names.json:
 * 0 Bacterial Spot
 * 1 Cercospora Leaf Spot
 * 2 Chilli Leaf Curl Virus
 * 3 Healthy Leaf
 * 4 Nutrient Deficiency
 * 5 Others
 * 6 Powdery Mildew
 * 7 White Spot / Anthracnose
 */
export const CHILLI_DISEASE_CLASSES: ClassMappingEntry[] = [
  { index: 0, className: 'Chili__Bacterial_Spot', databaseId: 'chilli-bacterial-spot', displayName: 'Chilli Bacterial Spot' },
  { index: 1, className: 'Chili__Cercospora_Leaf_Spot', databaseId: 'chilli-cercospora-leaf-spot', displayName: 'Chilli Cercospora Leaf Spot' },
  { index: 2, className: 'Chili__Curl_Virus', databaseId: 'chilli-leaf-curl-virus', displayName: 'Chilli Leaf Curl Virus' },
  { index: 3, className: 'Chili__Healthy_Leaf', databaseId: 'chilli-healthy', displayName: 'Healthy Chilli Leaf' },
  { index: 4, className: 'Chili__Nutrition_Deficiency', databaseId: 'chilli-nutrient-deficiency', displayName: 'Chilli Nutrient Deficiency' },
  { index: 5, className: 'Others', databaseId: 'chilli-others', displayName: 'Other / Unidentified Leaf' },
  { index: 6, className: 'Chili__Powdery_Mildew', databaseId: 'chilli-powdery-mildew', displayName: 'Chilli Powdery Mildew' },
  { index: 7, className: 'Chili__White_Spot', databaseId: 'chilli-white-spot', displayName: 'Chilli Anthracnose / White Spot' }
];

export const CHILLI_MODEL_METADATA: ClassifierModelInfo = {
  modelName: 'YOLO26n Chilli Pathology Classifier',
  version: '1.0-krishoktech',
  checkpoint: 'chilli_disease.onnx',
  plantVillageAccuracy: null,
  plantDocAccuracy: null,
  evaluationStatus: 'experimental',
  evaluationNote: 'Third-party model with no documented independent test. In an 81-photo local check (docs/AUDIT_MOBILE_CHATBOT_MODELS_2026-12-03.md) it was right on 31 photos.',
  description: 'Verified KrishokTech YOLO26n-cls chilli foliar classifier supporting 8 authoritative agronomic classes.',
  executionProvider: 'ONNX Runtime WebAssembly (WASM)',
  inputShape: [1, 3, 224, 224],
  outputShape: [1, 8]
};

export class ChilliClassifierAdapter implements ICropClassifierAdapter {
  public readonly cropId: CropId = 'chilli';
  public readonly cropName = 'Chilli Pepper (Capsicum annuum)';
  public readonly supportedClasses = CHILLI_DISEASE_CLASSES;
  public readonly expectedModelPath = CHILLI_MODEL;
  public readonly modelInfo: ClassifierModelInfo = CHILLI_MODEL_METADATA;

  public async classify(
    imageDataUrl: string,
    uncertaintyConfig?: ResultFormatterOptions
  ): Promise<FormattedONNXResult> {
    try {
      return await runONNXInference(imageDataUrl, this.expectedModelPath, {
        ...uncertaintyConfig,
        modelName: `${this.modelInfo.modelName} (${this.expectedModelPath})`,
        normalization: 'unit',
        expectedClassCount: 8,
        hasSoftmax: true,
        supportedClasses: this.supportedClasses,
        mapClassIndexToDisease: (idx) => this.mapClassIndexToDisease(idx)
      });
    } catch (err) {
      if (err instanceof CropModelUnavailableError) throw err;
      throw new CropModelUnavailableError(this.cropId, this.expectedModelPath);
    }
  }

  public mapClassIndexToDisease(classIndex: number): DiseaseKnowledge {
    const entry = this.supportedClasses.find((c) => c.index === classIndex);
    const dbId = entry ? entry.databaseId : 'chilli-healthy';
    return DISEASES_KNOWLEDGE_BASE[dbId] || DISEASES_KNOWLEDGE_BASE['chilli-healthy'] || DISEASES_KNOWLEDGE_BASE['pepper-healthy'];
  }
}

// Backward-compatibility aliases for legacy tests and references
export const PepperClassifierAdapter = ChilliClassifierAdapter;
export const PEPPER_DISEASE_CLASSES = CHILLI_DISEASE_CLASSES;

/**
 * AgriVision maize field model (MobileNetV3-Large, trained 2026-12-06 on a PlantDoc-style leaf set and 6 chunks of the
 * Tanzania maize photos; see docs/eval/maize_china_check.md). Class order is the training label order:
 * 0 Common Rust, 1 Gray Leaf Spot, 2 Healthy, 3 Lethal Necrosis, 4 Northern Leaf Blight, 5 Streak Virus
 */
export const MAIZE_DISEASE_CLASSES: ClassMappingEntry[] = [
  { index: 0, className: 'Maize__Common_Rust', databaseId: 'maize-common-rust', displayName: 'Maize Common Rust' },
  { index: 1, className: 'Maize__Gray_Leaf_Spot', databaseId: 'maize-gray-leaf-spot', displayName: 'Maize Gray Leaf Spot' },
  { index: 2, className: 'Maize__Healthy_Leaf', databaseId: 'maize-healthy', displayName: 'Healthy Maize Leaf' },
  { index: 3, className: 'Maize__Lethal_Necrosis', databaseId: 'maize-lethal-necrosis', displayName: 'Maize Lethal Necrosis' },
  { index: 4, className: 'Maize__Northern_Leaf_Blight', databaseId: 'maize-northern-blight', displayName: 'Northern Corn Leaf Blight' },
  { index: 5, className: 'Maize__Streak_Virus', databaseId: 'maize-streak-virus', displayName: 'Maize Streak Virus' }
];

export const MAIZE_MODEL_METADATA: ClassifierModelInfo = {
  modelName: 'AgriVision Maize Field Model (MobileNetV3)',
  version: '1.0-field-mixed',
  checkpoint: 'maize_field_gradcam.onnx',
  plantVillageAccuracy: null,
  plantDocAccuracy: null,
  evaluationStatus: 'experimental',
  evaluationNote: 'Tested once on 600 field photos from China that were kept out of training: 151 of the 200 Common Rust and Northern Leaf Blight photos were right (Common Rust 67 of 100, Northern Leaf Blight 84 of 100), none of the wrong ones above 90% confidence. The other 400 photos showed diseases this model does not know; 15 of them were still answered above 90% (mostly as Common Rust or Northern Leaf Blight). Healthy, Gray Leaf Spot, Lethal Necrosis and Streak Virus were only checked on photos from the same sources as the training photos, which is easier, so treat those results with extra care and confirm with an expert (docs/eval/maize_china_check.md).',
  description: 'AgriVision MobileNetV3 maize classifier for Common Rust, Gray Leaf Spot, Northern Leaf Blight, Lethal Necrosis, Streak Virus and Healthy leaves.',
  executionProvider: 'ONNX Runtime WebAssembly (WASM)',
  inputShape: [1, 3, 224, 224],
  outputShape: [1, 6]
};

export class MaizeClassifierAdapter implements ICropClassifierAdapter {
  public readonly cropId: CropId = 'maize';
  public readonly cropName = 'Maize / Corn (Zea mays)';
  public readonly supportedClasses = MAIZE_DISEASE_CLASSES;
  public readonly expectedModelPath = MAIZE_MODEL;
  public readonly modelInfo: ClassifierModelInfo = MAIZE_MODEL_METADATA;

  public classify(imageDataUrl: string, uncertaintyConfig?: ResultFormatterOptions): Promise<FormattedONNXResult> {
    return this.run(imageDataUrl, uncertaintyConfig, MULTI_VIEW.maize);
  }

  /** Explanations: the photo only. */
  public classifyWithSameModel(imageDataUrl: string): Promise<FormattedONNXResult> {
    return this.run(imageDataUrl);
  }

  private async run(
    imageDataUrl: string,
    uncertaintyConfig?: ResultFormatterOptions,
    views?: readonly ViewKind[]
  ): Promise<FormattedONNXResult> {
    try {
      return await runONNXInference(imageDataUrl, this.expectedModelPath, {
        ...uncertaintyConfig,
        modelName: `${this.modelInfo.modelName} (${this.expectedModelPath})`,
        normalization: 'imagenet',
        expectedClassCount: 6,
        hasSoftmax: false,
        supportedClasses: this.supportedClasses,
        mapClassIndexToDisease: (idx) => this.mapClassIndexToDisease(idx),
        views
      });
    } catch (err) {
      if (err instanceof CropModelUnavailableError) throw err;
      throw new CropModelUnavailableError(this.cropId, this.expectedModelPath);
    }
  }

  public mapClassIndexToDisease(classIndex: number): DiseaseKnowledge {
    const entry = this.supportedClasses.find((c) => c.index === classIndex);
    const dbId = entry ? entry.databaseId : 'maize-healthy';
    return DISEASES_KNOWLEDGE_BASE[dbId] || DISEASES_KNOWLEDGE_BASE['maize-healthy'];
  }
}

/**
 * AgriVision banana model (MobileNetV3-Large, trained 2026-12-18 on the Tanzania banana photos, Harvard Dataverse
 * doi:10.7910/DVN/LQUWXW, CC0). Class order is the training label order:
 * 0 Black Sigatoka, 1 Fusarium Wilt, 2 Healthy
 */
export const BANANA_DISEASE_CLASSES: ClassMappingEntry[] = [
  { index: 0, className: 'Banana__Black_Sigatoka', databaseId: 'banana-black-sigatoka', displayName: 'Banana Black Sigatoka' },
  { index: 1, className: 'Banana__Fusarium_Wilt', databaseId: 'banana-fusarium-wilt', displayName: 'Banana Fusarium (Panama) Wilt' },
  { index: 2, className: 'Banana__Healthy_Leaf', databaseId: 'banana-healthy', displayName: 'Healthy Banana Leaf' }
];

export const BANANA_MODEL_METADATA: ClassifierModelInfo = {
  modelName: 'AgriVision Banana Field Model (MobileNetV3)',
  version: '1.0-tanzania',
  checkpoint: 'banana_field_gradcam.onnx',
  plantVillageAccuracy: null,
  plantDocAccuracy: null,
  evaluationStatus: 'experimental',
  evaluationNote: 'Tested once on 1,241 photos that were kept out of training: 1,232 were right (99.3%), and 2 of the 9 wrong answers were above 90% confidence. Every photo, in training and in the test, comes from one source (farms in Tanzania, 2021, Samsung phones), so the test is easier than real use on other farms, cameras and banana varieties. It has not been checked on any independent banana photos. Fusarium wilt was sometimes called Black Sigatoka (5 of 380). Confirm with an expert before treating or removing plants (docs/eval/banana_tanzania_check.md).',
  description: 'AgriVision MobileNetV3 banana classifier for Black Sigatoka, Fusarium (Panama) wilt and Healthy leaves.',
  executionProvider: 'ONNX Runtime WebAssembly (WASM)',
  inputShape: [1, 3, 224, 224],
  outputShape: [1, 3]
};

export class BananaClassifierAdapter implements ICropClassifierAdapter {
  public readonly cropId: CropId = 'banana';
  public readonly cropName = 'Banana (Musa acuminata)';
  public readonly supportedClasses = BANANA_DISEASE_CLASSES;
  public readonly expectedModelPath = BANANA_MODEL;
  public readonly modelInfo: ClassifierModelInfo = BANANA_MODEL_METADATA;

  public classify(imageDataUrl: string, uncertaintyConfig?: ResultFormatterOptions): Promise<FormattedONNXResult> {
    return this.run(imageDataUrl, uncertaintyConfig, MULTI_VIEW.banana);
  }

  /** Explanations: the photo only. */
  public classifyWithSameModel(imageDataUrl: string): Promise<FormattedONNXResult> {
    return this.run(imageDataUrl);
  }

  private async run(
    imageDataUrl: string,
    uncertaintyConfig?: ResultFormatterOptions,
    views?: readonly ViewKind[]
  ): Promise<FormattedONNXResult> {
    try {
      return await runONNXInference(imageDataUrl, this.expectedModelPath, {
        ...uncertaintyConfig,
        modelName: `${this.modelInfo.modelName} (${this.expectedModelPath})`,
        normalization: 'imagenet',
        expectedClassCount: 3,
        hasSoftmax: false,
        supportedClasses: this.supportedClasses,
        mapClassIndexToDisease: (idx) => this.mapClassIndexToDisease(idx),
        views
      });
    } catch (err) {
      if (err instanceof CropModelUnavailableError) throw err;
      throw new CropModelUnavailableError(this.cropId, this.expectedModelPath);
    }
  }

  public mapClassIndexToDisease(index: number): DiseaseKnowledge {
    const entry = this.supportedClasses.find((c) => c.index === index);
    return entry ? DISEASES_KNOWLEDGE_BASE[entry.databaseId] : DISEASES_KNOWLEDGE_BASE['banana-healthy'];
  }
}

/**
 * Master Registry of Isolated Crop Adapters
 */
export const CROP_ADAPTER_REGISTRY: Record<CropId, ICropClassifierAdapter> = {
  tomato: new TomatoClassifierAdapter(),
  potato: new PotatoClassifierAdapter(),
  chilli: new ChilliClassifierAdapter(),
  maize: new MaizeClassifierAdapter(),
  banana: new BananaClassifierAdapter()
};

export function getCropClassifierAdapter(cropId: CropId | string): ICropClassifierAdapter {
  const normalizedId = (cropId === 'pepper' ? 'chilli' : cropId) as CropId;
  const adapter = CROP_ADAPTER_REGISTRY[normalizedId];
  if (!adapter) {
    throw new CropModelUnavailableError(cropId as CropId, `/models/${cropId}_classifier.onnx`);
  }
  return adapter;
}

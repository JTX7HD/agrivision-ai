import { loadInferenceSession } from './modelLoader';
import { preprocessImageToTensor, type PreprocessNormalization } from './imagePreprocessor';
import { computeSoftmax } from './softmax';
import { formatInferenceResult, type FormattedONNXResult, type ResultFormatterOptions } from './resultFormatter';
import { TOMATO_DISEASE_CLASSES, type ClassMappingEntry } from './classMapper';
import { averageProbabilities, flipCHW, viewsDisagree, type ViewKind } from './multiView';

export interface ONNXInferenceOptions extends ResultFormatterOptions {
  normalization?: PreprocessNormalization;
  expectedClassCount?: number;
  hasSoftmax?: boolean;
  supportedClasses?: ClassMappingEntry[];
  /**
   * Extra flipped copies of the photo to average over (see multiView.ts). Default: the photo only.
   * Explanations (LIME, classifyWithSameModel) always use the photo only.
   */
  views?: readonly ViewKind[];
  /** With several views: mark the result "not sure" when the views pick different classes. */
  unsureWhenViewsDisagree?: boolean;
}

export async function runONNXInference(
  imageDataUrl: string,
  modelPath: string = '/models/tomato_mobilenetv3_v2.onnx',
  options?: ONNXInferenceOptions
): Promise<FormattedONNXResult> {
  const startTime = performance.now();

  const normalization: PreprocessNormalization = options?.normalization ?? 'imagenet';
  const expectedCount = options?.expectedClassCount ?? 10;
  const classes = options?.supportedClasses ?? TOMATO_DISEASE_CLASSES;

  // Step 1: Preprocess image into Float32 CHW normalized tensor [1, 3, 224, 224]
  // Tomato uses standard ImageNet normalization: mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]
  // Potato & Chilli use strict [0.0, 1.0] pixel / 255.0 normalization
  const float32Data = await preprocessImageToTensor(imageDataUrl, 224, 224, normalization);

  let rawLogitsArray: number[] | null = null;
  const executionProvider = 'ONNX Runtime WebAssembly (WASM)';

  // Step 2: Load & execute real ONNX session via onnxruntime-web
  const session = await loadInferenceSession(modelPath);
  if (!session) {
    throw new Error(
      `Failed to initialize ONNX inference session from '${modelPath}'. Ensure the model is placed in public/models/.`
    );
  }

  const ort = await import('onnxruntime-web/wasm');
  const inputName = session.inputNames[0] || 'images';
  // Models with Grad-CAM have a second output named 'gradcam'; the class scores are the other output.
  const outputName = session.outputNames.find((n: string) => n !== 'gradcam') || 'output0';
  const views: readonly ViewKind[] = options?.views?.length ? options.views : ['id'];

  const toProbabilities = (values: number[]): number[] => {
    // If the model already produced softmax probabilities (e.g. YOLO-cls models with a Softmax head), keep them.
    const sum = values.reduce((acc, v) => acc + v, 0);
    const looksLikeProbabilities = Math.abs(sum - 1.0) < 0.05 && values.every((v) => v >= -0.01 && v <= 1.01);
    return options?.hasSoftmax || looksLikeProbabilities ? [...values] : computeSoftmax(values);
  };

  const perView: number[][] = [];
  let camTensor: any;
  for (const kind of views) {
    const data = flipCHW(float32Data, 3, 224, 224, kind);
    const results = await session.run({ [inputName]: new ort.Tensor('float32', data, [1, 3, 224, 224]) });
    const outputTensor = results[outputName];
    if (!outputTensor || !outputTensor.data || outputTensor.data.length !== expectedCount) {
      const receivedCount = outputTensor?.data?.length ?? 0;
      throw new Error(
        `Incompatible ONNX output dimension: expected exactly ${expectedCount} disease logits/probabilities, received ${receivedCount}. Model '${modelPath}' must output shape [1, ${expectedCount}].`
      );
    }
    const values = Array.from(outputTensor.data as Float32Array);
    if (kind === 'id') {
      // Logged values and the Grad-CAM map come from the unflipped photo, so the heatmap lines up with it.
      rawLogitsArray = values;
      camTensor = session.outputNames.includes('gradcam') ? results['gradcam'] : undefined;
    }
    perView.push(toProbabilities(values));
  }
  if (!rawLogitsArray) rawLogitsArray = [];

  // Step 3: Probabilities (averaged over the views when there are several)
  const probabilities = perView.length > 1 ? averageProbabilities(perView) : perView[0];
  const disagree = perView.length > 1 && viewsDisagree(perView);

  // Step 4: Find Selected Class Index & Confidence
  let maxProb = -1;
  let selectedClassIndex = 0;
  probabilities.forEach((prob, idx) => {
    if (prob > maxProb) {
      maxProb = prob;
      selectedClassIndex = idx;
    }
  });

  const selectedClass = classes.find((c) => c.index === selectedClassIndex) || classes[0];
  const confidencePercent = Math.round(maxProb * 1000) / 10;

  const endTime = performance.now();
  const durationMs = Math.round(endTime - startTime);

  // Step 5: VERBOSE LOGGING
  console.group('%c[AgriVision AI] ONNX Inference Pipeline Trace', 'color: #10b981; font-weight: bold; font-size: 13px;');
  console.log('1. Model Path:', modelPath);
  console.log('2. Image Dimensions (Resized Target): 224 x 224');
  console.log('3. Preprocessed Tensor Dimensions: [1, 3, 224, 224], Normalization:', normalization);
  console.log('4. ONNX Input Name:', inputName, '· views:', views.join(', '), disagree ? '(views disagree)' : '');
  console.log('5. ONNX Output Name:', outputName);
  console.log('6. Output Class Values Count:', rawLogitsArray.length);
  console.log('7. Raw Model Output Values:', rawLogitsArray);
  console.log('8. Softmax / Probabilities:', probabilities.map(p => (p * 100).toFixed(2) + '%'));
  console.log('9. Selected Class Index:', selectedClassIndex);
  console.log('10. Selected Class Name:', selectedClass.className);
  console.log('11. Calculated Confidence:', confidencePercent + '%');
  console.log('12. Execution Provider:', executionProvider);
  console.log('13. Inference Duration:', durationMs + 'ms');
  console.groupEnd();

  // Step 6: Return formatted result
  const formatted = formatInferenceResult(probabilities, rawLogitsArray, Math.max(1, durationMs), {
    ...options,
    modelName: options?.modelName || `MobileNetV3 V2 (${modelPath})`,
    supportedClasses: classes
  });
  if (disagree && options?.unsureWhenViewsDisagree && !formatted.uncertainty.isUncertain) {
    formatted.uncertainty = {
      ...formatted.uncertainty,
      isUncertain: true,
      reasons: [...formatted.uncertainty.reasons, 'The photo and its flipped copies gave different answers'],
      warningMessage: 'The AI gave different answers for the same photo seen in different ways, so this result is not sure. Try another clear photo or ask an agricultural expert.',
    };
  }
  if (camTensor?.data && camTensor.data.length === expectedCount * 49) {
    formatted.gradCam = { size: 7, allClasses: Array.from(camTensor.data as Float32Array) };
  }
  return formatted;
}

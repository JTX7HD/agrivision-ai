import type {
  FullAnalysisResult,
  PipelineStageStatus,
  DetectedLeafAnalysis,
  LeafDetection,
  LeafSegmentation,
  ImageQualityStatus
} from '../../models/types';
import { getCropById } from '../../data/cropsData';
import { validateImageQuality } from '../onnx/imageQualityCheck';
import { runLeafGate, LEAF_GATE_MESSAGE, type LeafGateResult } from './leafGateService';
import { defaultLeafDetector } from './leafDetectionService';
import { defaultLeafSegmenter } from './leafSegmentationService';
import { defaultDiseaseClassifier } from './diseaseClassifierService';
import { getCropClassifierAdapter, TOMATO_HEALTHY_CHECK_MODEL } from './cropAdapters';
import { KNOWN_MODEL_BYTES } from '../onnx/downloadProgress';
import { defaultExplainabilityEngine } from '../explainability/limeExplainer';
import { buildGradCamExplanation, hasGradCam } from '../explainability/gradCam';
import type {
  ILeafDetector,
  ILeafSegmenter,
  IDiseaseClassifier,
  IExplainabilityEngine,
  IPipelineOrchestrator,
  PipelineRunOptions
} from './types';

/**
 * AgriVision AI Pipeline Orchestrator
 * Coordinates:
 * 1. Image Quality Inspection
 * 2. YOLO Leaf Detection & ROI Extraction
 * 3. SAM Leaf Segmentation
 * 4. MobileNetV3 V2 Disease Classification
 * 5. Confidence Scoring & Thresholding
 * 6. LIME Explainability
 * 7. Disease Pathology & Treatment/Prevention Guidance
 */
export class PipelineOrchestrator implements IPipelineOrchestrator {
  private detector: ILeafDetector = defaultLeafDetector;
  private segmenter: ILeafSegmenter = defaultLeafSegmenter;
  private classifier: IDiseaseClassifier = defaultDiseaseClassifier;
  private explainer: IExplainabilityEngine = defaultExplainabilityEngine;
  private qualityValidator: (imageDataUrl: string) => Promise<ImageQualityStatus> = validateImageQuality;
  private leafGate: (imageDataUrl: string) => Promise<LeafGateResult | null> = runLeafGate;

  public setDetector(detector: ILeafDetector): void {
    this.detector = detector;
  }

  public setSegmenter(segmenter: ILeafSegmenter): void {
    this.segmenter = segmenter;
  }

  public setClassifier(classifier: IDiseaseClassifier): void {
    this.classifier = classifier;
  }

  public setExplainer(explainer: IExplainabilityEngine): void {
    this.explainer = explainer;
  }

  public setQualityValidator(validator: (imageDataUrl: string) => Promise<ImageQualityStatus>): void {
    this.qualityValidator = validator;
  }

  public setLeafGate(gate: (imageDataUrl: string) => Promise<LeafGateResult | null>): void {
    this.leafGate = gate;
  }

  public async run(
    imageDataUrl: string,
    options: PipelineRunOptions
  ): Promise<FullAnalysisResult> {
    const { cropId, onProgress, enableSegmentation = true } = options;
    const crop = getCropById(cropId);
    const scanId = `scan-${Date.now().toString().slice(-6)}`;
    const timestamp = new Date().toISOString();

    const stages: PipelineStageStatus[] = [];

    // -------------------------------------------------------------
    // Stage 1: Image Quality Inspection
    // -------------------------------------------------------------
    const stageQuality: PipelineStageStatus = {
      id: 'quality',
      name: '1. Image Quality Inspection',
      modelName: 'Luminance, Contrast & Blur Analyzer',
      description: 'Verifying lighting, focus, and leaf visibility...',
      status: 'running',
      durationMs: 120
    };
    onProgress?.(stageQuality);

    const qualityCheck = await this.qualityValidator(imageDataUrl);

    if (!qualityCheck.isSuitable) {
      stageQuality.status = 'failed';
      stageQuality.outputSummary =
        qualityCheck.issueDescription || 'Image quality unsuitable for AI model evaluation.';
      stages.push({ ...stageQuality });
      onProgress?.({ ...stageQuality });
      throw new Error(
        qualityCheck.issueDescription ||
          'Image quality is too low for model analysis. Please retake a clear leaf photo.'
      );
    }

    // Leaf gate: a trained "is this a leaf?" model refuses selfies, rooms and objects before any disease model runs.
    let gate: LeafGateResult | null = null;
    try {
      gate = await this.leafGate(imageDataUrl);
    } catch (err) {
      stageQuality.status = 'failed';
      stageQuality.outputSummary = err instanceof Error ? err.message : String(err);
      stages.push({ ...stageQuality });
      onProgress?.({ ...stageQuality });
      throw err instanceof Error ? err : new Error(String(err));
    }
    if (gate && !gate.isLeaf) {
      stageQuality.status = 'failed';
      stageQuality.outputSummary = LEAF_GATE_MESSAGE;
      stages.push({ ...stageQuality });
      onProgress?.({ ...stageQuality });
      throw new Error(LEAF_GATE_MESSAGE);
    }

    stageQuality.status = 'completed';
    stageQuality.outputSummary = qualityCheck.blurScore !== undefined
      ? `Image quality verified (Lighting: ${qualityCheck.brightness}, Contrast: ${qualityCheck.contrast}, Sharpness: ${qualityCheck.blurScore}).`
      : 'Image quality verified (Good lighting, contrast, and leaf focus).';
    stages.push({ ...stageQuality });
    onProgress?.({ ...stageQuality });

    // -------------------------------------------------------------
    // Stage 2: Leaf Detection & ROI (YOLO Interface)
    // -------------------------------------------------------------
    const stageDetection: PipelineStageStatus = {
      id: 'detection',
      name: '2. YOLO Leaf Detection & ROI',
      modelName: this.detector.modelIdentifier,
      description: 'Scanning image frame to detect leaf bounding box geometry...',
      status: 'running',
      durationMs: 80
    };
    onProgress?.(stageDetection);

    let detections: LeafDetection[] = [];

    try {
      detections = await this.detector.detectLeaves(imageDataUrl);
    } catch (err) {
      stageDetection.status = 'failed';
      const errMsg = err instanceof Error ? err.message : String(err);
      stageDetection.outputSummary = `YOLO leaf detector error: ${errMsg}`;
      stages.push({ ...stageDetection });
      onProgress?.({ ...stageDetection });
      throw new Error(`YOLO Leaf Detection Failed: ${errMsg}`);
    }

    if (!detections || detections.length === 0) {
      stageDetection.status = 'failed';
      const noLeafMessage = 'No plant leaf detected. Please take a clear, close-up photo of a plant leaf.';
      stageDetection.outputSummary = noLeafMessage;
      stages.push({ ...stageDetection });
      onProgress?.({ ...stageDetection });
      throw new Error(noLeafMessage);
    }

    const primaryDetection = detections[0];
    stageDetection.status = 'completed';
    stageDetection.outputSummary = `Leaf detected with ${(primaryDetection.confidence * 100).toFixed(1)}% YOLO confidence (${detections.length} leaf ROI(s) found). Primary ROI cropped from original image.`;
    stages.push({ ...stageDetection });
    onProgress?.({ ...stageDetection });

    // -------------------------------------------------------------
    // Stage 3: Leaf Segmentation (SAM Interface)
    // -------------------------------------------------------------
    const stageSegmentation: PipelineStageStatus = {
      id: 'segmentation',
      name: '3. SAM Leaf Segmentation',
      modelName: this.segmenter.modelIdentifier,
      description: 'Isolating leaf margins and suppressing background soil/shadows...',
      status: 'running',
      durationMs: 90
    };
    onProgress?.(stageSegmentation);

    // SAM only feeds the diagnostics view (the classifier always uses the full photo), so the app can
    // skip it during a scan and run it on demand. Saves ~20 MB of downloads and several seconds per scan.
    const segmentation: LeafSegmentation = enableSegmentation
      ? await this.segmenter.segmentLeaf(imageDataUrl, primaryDetection)
      : { detectionId: primaryDetection.id, isRealSAM: false };

    stageSegmentation.status = 'completed';
    if (!enableSegmentation) {
      stageSegmentation.durationMs = 0;
      stageSegmentation.outputSummary = 'Skipped to save data. Open "How the AI decided" on the result to view the leaf outline.';
    } else if (segmentation.isRealSAM && segmentation.iou !== undefined) {
      stageSegmentation.durationMs = segmentation.inferenceTimeMs || 90;
      stageSegmentation.outputSummary = `MobileSAM isolated leaf contour (IoU: ${(segmentation.iou * 100).toFixed(1)}%, Area: ${((segmentation.areaRatio || 0.85) * 100).toFixed(1)}%).`;
    } else {
      stageSegmentation.outputSummary = 'Leaf contour segmented successfully (pass-through mode).';
    }
    stages.push({ ...stageSegmentation });
    onProgress?.({ ...stageSegmentation });

    // -------------------------------------------------------------
    // Stage 4: Disease Classification (MobileNetV3 V2)
    // -------------------------------------------------------------
    // Strict Safety Boundary: Classifiers were trained on full leaf foliage with natural cardstock/field backgrounds.
    // Passing tight bounding-box crops causes severe domain shift, lesion amputation, and double-cropping distortion.
    // The full original image is preserved as classifier input to guarantee model accuracy,
    // while YOLO leaf detections and SAM segmentation masks are preserved as diagnostic artifacts.
    const targetLeafImage = imageDataUrl;

    const adapter = getCropClassifierAdapter(cropId || 'tomato');
    const stageClassification: PipelineStageStatus = {
      id: 'onnx',
      name: `4. ${adapter.modelInfo.modelName}`,
      modelName: `${adapter.modelInfo.modelName} (${adapter.modelInfo.checkpoint})`,
      description: `Evaluating ${cropId === 'chilli' ? '[0, 1] normalized' : 'ImageNet-normalized'} Float32 tensor [1, 3, 224, 224] via client-side WASM runtime...`,
      status: 'running',
      durationMs: 450
    };
    onProgress?.(stageClassification);

    let classificationResult;
    try {
      classificationResult = await this.classifier.classify(targetLeafImage, cropId);
      stageClassification.durationMs = classificationResult.inferenceTimeMs;
      stageClassification.status = 'completed';
      if (classificationResult.uncertainty?.isUncertain) {
        stageClassification.outputSummary = `Predicted ${classificationResult.disease.name} (${classificationResult.topConfidence}% confidence). Notice: ${classificationResult.uncertainty.warningMessage || 'Diagnosis is uncertain.'}`;
      } else {
        stageClassification.outputSummary = `Predicted ${classificationResult.disease.name} (${classificationResult.topConfidence}% confidence, ${classificationResult.confidenceLevel} confidence level).`;
      }
    } catch (e) {
      console.error('Classification error:', e);
      stageClassification.status = 'failed';
      stageClassification.outputSummary = 'MobileNetV3 disease classification failed.';
      onProgress?.({ ...stageClassification });
      throw new Error(`Model Execution Failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    stages.push({ ...stageClassification });
    onProgress?.({ ...stageClassification });

    // -------------------------------------------------------------
    // Stage 5: LIME Explainability (LIME Interface)
    // -------------------------------------------------------------
    const stageExplainability: PipelineStageStatus = {
      id: 'lime',
      name: '5. Explainability (Grad-CAM / LIME)',
      modelName: this.explainer.modelIdentifier,
      description: 'Working out which parts of the photo drove the result...',
      status: 'running',
      durationMs: 110
    };
    onProgress?.(stageExplainability);

    // Grad-CAM comes free with the scan for models that output it; otherwise keep the LIME placeholder
    // (LIME itself runs on demand from the result page because it needs many extra model runs).
    let limeExplanation = hasGradCam(classificationResult)
      ? await buildGradCamExplanation(targetLeafImage, classificationResult).catch(() => null)
      : null;
    const usedGradCam = Boolean(limeExplanation);
    if (!limeExplanation) {
      limeExplanation = await this.explainer.explain(targetLeafImage, classificationResult);
    }

    stageExplainability.status = 'completed';
    stageExplainability.outputSummary = usedGradCam
      ? 'Grad-CAM heatmap computed from the same model run.'
      : 'Diagnostic feature attribution completed.';
    stages.push({ ...stageExplainability });
    onProgress?.({ ...stageExplainability });

    // -------------------------------------------------------------
    // Multi-leaf analysis construction
    // -------------------------------------------------------------
    const primaryLeafAnalysis: DetectedLeafAnalysis = {
      leafId: primaryDetection.id,
      detection: primaryDetection,
      segmentation,
      classIndex: classificationResult.predictedClassIndex,
      className: classificationResult.predictedClassName,
      confidence: classificationResult.topConfidence,
      classProbabilities: classificationResult.classProbabilities,
      secondPrediction: classificationResult.secondPrediction,
      topMargin: classificationResult.topMargin,
      uncertainty: classificationResult.uncertainty,
      explanation: limeExplanation
    };

    const detectedLeaves: DetectedLeafAnalysis[] = [primaryLeafAnalysis];

    // -------------------------------------------------------------
    // Return full unified result
    // -------------------------------------------------------------
    const shownModelPath = classificationResult.modelName.includes(TOMATO_HEALTHY_CHECK_MODEL)
      ? TOMATO_HEALTHY_CHECK_MODEL
      : (adapter as any).expectedModelPath || '/models/tomato_mobilenetv3_v2_gradcam.onnx';
    return {
      scanId,
      timestamp,
      crop,
      predictedClassIndex: classificationResult.predictedClassIndex,
      predictedClassName: classificationResult.predictedClassName,
      disease: classificationResult.disease,
      imageUrl: imageDataUrl,
      pipelineStages: stages,
      confidence: classificationResult.topConfidence,
      confidenceLevel: classificationResult.confidenceLevel,
      confidenceLabel: classificationResult.confidenceLabel,
      classProbabilities: classificationResult.classProbabilities,
      secondPrediction: classificationResult.secondPrediction,
      topMargin: classificationResult.topMargin,
      uncertainty: classificationResult.uncertainty,
      rawLogits: classificationResult.rawLogits,
      imageQuality: qualityCheck,
      isMockPrediction: false,
      detectedLeaves,
      primaryLeaf: primaryLeafAnalysis,
      explanation: limeExplanation,
      classifierInfo: adapter.modelInfo,
      onnxInfo: {
        modelPath: shownModelPath,
        modelName: classificationResult.modelName,
        fileSizeBytes: KNOWN_MODEL_BYTES[shownModelPath] ?? 17143155,
        inputShape: adapter.modelInfo.inputShape,
        outputShape: adapter.modelInfo.outputShape,
        executionProvider: 'ONNX Runtime WebAssembly (WASM)',
        inferenceTimeMs: classificationResult.inferenceTimeMs
      }
    };
  }
}

/**
 * Singleton instance of master pipeline orchestrator
 */
export const defaultPipelineOrchestrator = new PipelineOrchestrator();

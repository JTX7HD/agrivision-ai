export type CropId = 'tomato' | 'potato' | 'maize' | 'rice' | 'banana' | 'chilli';

export type ConfidenceLevel = 'High' | 'Moderate' | 'Low';

export interface Crop {
  id: CropId;
  name: string;
  scientificName: string;
  icon: string;
  accentColor: string;
  description: string;
  supported: boolean;
  commonDiseasesCount: number;
  sampleImageUrl: string;
}

export interface DiseaseKnowledge {
  id: string;
  cropId: CropId;
  name: string;
  scientificName: string;
  description: string;
  commonSymptoms: string[];
  generalManagement: string[];
  preventativeMeasures: string[];
  /**
   * Published extension sources this entry was checked against, line by line.
   * Empty or missing means the entry has NOT been checked against a source yet.
   */
  sources?: KnowledgeSource[];
}

export interface KnowledgeSource {
  title: string;
  publisher: string;
  url: string;
  /** Date the source itself shows (as printed on it). */
  published: string;
  /** Date we last read the source and compared the entry with it (YYYY-MM-DD). */
  checked: string;
}

/** Why a photo was rejected. Machine-readable so the UI can show the message in the user's language. */
export type ImageQualityIssue = 'dark' | 'bright' | 'blank' | 'blurry' | 'notPlant' | 'invalid';
/** Photos that pass but may give a weaker result. Thresholds are provisional (see imageQualityCheck.ts). */
export type ImageQualityWarning = 'dim' | 'glare' | 'soft' | 'lowResolution';

export interface ImageQualityStatus {
  isSuitable: boolean;
  issueDescription?: string;
  issueCode?: ImageQualityIssue;
  warnings?: ImageQualityWarning[];
  brightness?: number;
  contrast?: number;
  blurScore?: number;
  isBlurry?: boolean;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  coordinateType?: 'normalized' | 'pixel';
}

export interface LeafDetection {
  id: string;
  box: BoundingBox;
  confidence: number;
  label: string;
  croppedImageUrl?: string;
}

export interface LeafSegmentation {
  detectionId: string;
  maskDataUrl?: string;
  isolatedLeafImageUrl?: string;
  polygon?: [number, number][];
  areaRatio?: number;
  iou?: number;
  isRealSAM?: boolean;
  modelIdentifier?: string;
  inferenceTimeMs?: number;
}

export interface LimeFeatureAttribution {
  featureIndex: number;
  importance: number;
  description?: string;
  regionBox?: BoundingBox;
}

export interface LimeExplanation {
  /** 'grad-cam' = computed inside the model during the scan (tomato, potato); 'lime' (default) = perturbation-based. */
  method?: 'grad-cam' | 'lime';
  heatmapImageUrl?: string;
  topFeatures?: LimeFeatureAttribution[];
  positiveRegionsUrl?: string;
  negativeRegionsUrl?: string;
  rawWeights?: number[];
  summary?: string;
}

export interface SecondClassPrediction {
  classIndex: number;
  className: string;
  displayName: string;
  probability: number; // percentage 0 - 100
  disease?: DiseaseKnowledge;
}

export interface UncertaintyEvaluation {
  isUncertain: boolean;
  isWeakConfidence: boolean;
  isAmbiguous: boolean;
  topConfidence: number; // percentage 0 - 100
  secondConfidence: number; // percentage 0 - 100
  topMargin: number; // percentage points difference
  confidenceThreshold: number; // provisional threshold
  marginThreshold: number; // provisional threshold
  warningMessage?: string;
  reasons: string[];
}

export interface DetectedLeafAnalysis {
  leafId: string;
  detection: LeafDetection;
  segmentation?: LeafSegmentation;
  classIndex: number;
  className: string;
  confidence: number;
  classProbabilities: ClassProbability[];
  secondPrediction?: SecondClassPrediction;
  topMargin?: number;
  uncertainty?: UncertaintyEvaluation;
  explanation?: LimeExplanation;
}

export interface ClassifierModelInfo {
  modelName: string;
  version: string;
  checkpoint: string;
  /** Lab-photo (PlantVillage-style) accuracy in %, or null when no documented evaluation exists. */
  plantVillageAccuracy: number | null;
  /** Field-photo (PlantDoc-style) accuracy in %, or null when no documented evaluation exists. */
  plantDocAccuracy: number | null;
  /**
   * 'field-tested'  – documented evaluation exists in this repo.
   * 'experimental'  – third-party or untested model; results must be confirmed by an expert.
   */
  evaluationStatus?: 'field-tested' | 'experimental';
  /** Plain-language note on where the figures come from (or why there are none). */
  evaluationNote?: string;
  description: string;
  executionProvider: string;
  inputShape: number[];
  outputShape: number[];
}

export interface PipelineStageStatus {
  id: string;
  name: string;
  modelName: string;
  description: string;
  status: 'idle' | 'running' | 'completed' | 'failed';
  durationMs: number;
  outputSummary?: string;
}

export interface ClassProbability {
  classIndex: number;
  className: string;
  displayName: string;
  probability: number; // percentage 0 - 100
}

export interface FullAnalysisResult {
  scanId: string;
  timestamp: string;
  crop: Crop;
  predictedClassIndex: number;
  predictedClassName: string;
  disease: DiseaseKnowledge;
  imageUrl: string;
  pipelineStages: PipelineStageStatus[];
  confidence: number; // Percentage e.g. 87.4%
  confidenceLevel: ConfidenceLevel;
  confidenceLabel: string;
  classProbabilities: ClassProbability[];
  secondPrediction?: SecondClassPrediction;
  topMargin?: number;
  uncertainty?: UncertaintyEvaluation;
  rawLogits: number[];
  imageQuality: ImageQualityStatus;
  isMockPrediction: false;
  detectedLeaves?: DetectedLeafAnalysis[];
  primaryLeaf?: DetectedLeafAnalysis;
  explanation?: LimeExplanation;
  classifierInfo?: ClassifierModelInfo;
  onnxInfo?: {
    modelPath: string;
    modelName: string;
    fileSizeBytes: number;
    inputShape: number[];
    outputShape: number[];
    executionProvider: string;
    inferenceTimeMs: number;
  };
}

export interface ScanItem {
  id: string;
  timestamp: string;
  cropId: CropId;
  cropName: string;
  diseaseName: string;
  scientificName: string;
  confidence: number;
  confidenceLevel: ConfidenceLevel;
  imageUrl: string;
  summary: string;
  fullResult?: FullAnalysisResult;
}

export interface QuickSampleLeaf {
  id: string;
  cropId: CropId;
  title: string;
  diseaseName: string;
  imageUrl: string;
  description: string;
}


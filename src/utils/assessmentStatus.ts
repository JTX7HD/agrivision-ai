import type { FullAnalysisResult, ScanItem } from '../models/types';
import type { Tone } from '../components/ui/primitives';

export interface AssessmentStatus {
  tone: Tone;
  /** Short farmer-facing label, e.g. "Needs attention" */
  label: string;
  /** One-line plain-language explanation */
  hint: string;
  kind: 'healthy' | 'disease' | 'uncertain';
}

const isHealthyName = (idOrName: string) => /healthy/i.test(idOrName);

export function getAssessmentStatus(input: {
  diseaseId?: string;
  diseaseName: string;
  isUncertain?: boolean;
}): AssessmentStatus {
  if (input.isUncertain) {
    return {
      tone: 'warn',
      label: 'Unclear result',
      hint: 'The AI is not sure. Retake the photo or ask an expert before acting.',
      kind: 'uncertain',
    };
  }
  if (isHealthyName(input.diseaseId || '') || isHealthyName(input.diseaseName)) {
    return {
      tone: 'brand',
      label: 'Looks healthy',
      hint: 'No clear signs of disease. Keep watching the plant over the next few days.',
      kind: 'healthy',
    };
  }
  return {
    tone: 'danger',
    label: 'Needs attention',
    hint: 'Signs of a problem were found. Follow the steps below and check again soon.',
    kind: 'disease',
  };
}

export function statusFromResult(result: FullAnalysisResult): AssessmentStatus {
  return getAssessmentStatus({
    diseaseId: result.disease.id,
    diseaseName: result.disease.name,
    isUncertain: result.uncertainty?.isUncertain,
  });
}

export function statusFromScan(scan: ScanItem): AssessmentStatus {
  return getAssessmentStatus({
    diseaseId: scan.fullResult?.disease.id,
    diseaseName: scan.diseaseName,
    isUncertain: scan.fullResult?.uncertainty?.isUncertain,
  });
}

/** Plain-language confidence wording instead of raw percentages. */
export function confidenceWords(confidence: number, isUncertain?: boolean): string {
  if (isUncertain) return 'Low certainty';
  if (confidence >= 85) return 'Very likely';
  if (confidence >= 65) return 'Likely';
  return 'Possible';
}

/** Strip the crop prefix from disease names like "Tomato Early Blight" when the crop is shown separately. */
export function shortDiseaseName(diseaseName: string, cropName: string): string {
  const first = cropName.split(/[\s(]/)[0];
  const re = new RegExp(`^${first}\\s+`, 'i');
  const stripped = diseaseName.replace(re, '');
  return stripped.length > 0 ? stripped.charAt(0).toUpperCase() + stripped.slice(1) : diseaseName;
}

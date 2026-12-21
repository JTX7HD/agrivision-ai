/**
 * Field check: one summary for several leaf photos of the same crop.
 *
 * Counts photos, not plants or area: the farmer chooses which leaves to photograph, so the photos are not a
 * random sample of the field and no share of the field or "spread" is claimed.
 * Only confident results are counted; "not sure" results and refused photos are listed separately.
 */
export interface FieldPhotoOutcome {
  /** Refused before the disease model ran (blurry, dark, not a leaf…). */
  rejected: boolean;
  rejectReason?: string;
  diseaseId?: string;
  diseaseName?: string;
  isHealthy?: boolean;
  uncertain?: boolean;
  confidence?: number;
}

export interface DiseaseCount {
  diseaseId: string;
  diseaseName: string;
  photos: number;
}

export type FieldVerdictKind = 'not-enough' | 'all-healthy' | 'disease-found';

export interface FieldVerdict {
  kind: FieldVerdictKind;
  total: number;
  confident: number;
  healthy: number;
  unclear: number;
  rejected: number;
  /** Diseases seen in confident photos, most photos first. */
  diseases: DiseaseCount[];
}

/** Fewer confident photos than this and the app asks for more instead of giving a verdict. */
export const MIN_CONFIDENT_PHOTOS = 3;
export const MAX_FIELD_PHOTOS = 10;

export function summariseField(outcomes: FieldPhotoOutcome[]): FieldVerdict {
  const rejected = outcomes.filter((o) => o.rejected).length;
  const scored = outcomes.filter((o) => !o.rejected);
  const unclear = scored.filter((o) => o.uncertain).length;
  const confident = scored.filter((o) => !o.uncertain);
  const healthy = confident.filter((o) => o.isHealthy).length;

  const byDisease = new Map<string, DiseaseCount>();
  for (const o of confident) {
    if (o.isHealthy || !o.diseaseId) continue;
    const d = byDisease.get(o.diseaseId) ?? { diseaseId: o.diseaseId, diseaseName: o.diseaseName ?? o.diseaseId, photos: 0 };
    d.photos += 1;
    byDisease.set(o.diseaseId, d);
  }
  const diseases = [...byDisease.values()].sort((a, b) => b.photos - a.photos || a.diseaseName.localeCompare(b.diseaseName));

  // A confident disease result is worth showing even when there are too few photos for a full verdict.
  const kind: FieldVerdictKind =
    diseases.length > 0 ? 'disease-found' : confident.length < MIN_CONFIDENT_PHOTOS ? 'not-enough' : 'all-healthy';

  return { kind, total: outcomes.length, confident: confident.length, healthy, unclear, rejected, diseases };
}

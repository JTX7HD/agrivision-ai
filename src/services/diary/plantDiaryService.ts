import type { CropId, FullAnalysisResult } from '../../models/types';
import { DISEASES_KNOWLEDGE_BASE } from '../../data/diseasesData';

export interface PlantProfile {
  id: string;
  name: string;
  cropId: CropId;
  location: string;
  notes: string;
  createdAt: string;
}

export interface CareTask {
  id: string;
  label: string;
  completed: boolean;
  source: 'curated-kb' | 'monitoring' | 'escalation';
}

export interface CarePlan {
  id: string;
  plantId: string;
  scanId?: string;
  diseaseId: string;
  diseaseName: string;
  isUncertain: boolean;
  reminderIntervalDays: number;
  nextCheckAt: string;
  tasks: CareTask[];
  createdAt: string;
}

export interface DiaryEntry {
  id: string;
  plantId: string;
  scanId?: string;
  photoUrl: string;
  notes: string;
  assessmentLabel?: string;
  confidence?: number;
  createdAt: string;
}

export function addDaysIso(fromIso: string, days: number): string {
  const d = new Date(fromIso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

export function getReminderStatus(nextCheckAt: string, now: Date = new Date()): {
  isDue: boolean;
  label: string;
} {
  const dueMs = new Date(nextCheckAt).getTime();
  const diffDays = Math.ceil((dueMs - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) {
    return { isDue: true, label: 'Follow-up check due now' };
  }
  return { isDue: false, label: `Next check in ${diffDays} day${diffDays === 1 ? '' : 's'}` };
}

/**
 * Generates a reviewed, non-prescriptive care plan linked to a scan result.
 * Never fabricates chemical dosages; grounds tasks in curated DISEASES_KNOWLEDGE_BASE.
 */
export function buildCarePlanFromScan(params: {
  plantId: string;
  result: FullAnalysisResult;
  reminderIntervalDays?: number;
  nowIso?: string;
}): CarePlan {
  const nowIso = params.nowIso || new Date().toISOString();
  const interval = params.reminderIntervalDays ?? (params.result.uncertainty?.isUncertain ? 2 : 3);
  const kbEntry = DISEASES_KNOWLEDGE_BASE[params.result.disease.id] || params.result.disease;
  const isUncertain = Boolean(params.result.uncertainty?.isUncertain);

  const tasks: CareTask[] = [];

  if (isUncertain) {
    tasks.push({
      id: 'task-uncertain-recheck',
      label: 'Retake a sharp single-leaf photo in natural daylight or consult an agricultural extension officer before treating.',
      completed: false,
      source: 'escalation'
    });
  } else if (kbEntry.id.includes('healthy')) {
    tasks.push({
      id: 'task-healthy-verify',
      label: 'Inspect leaf undersides and neighboring plants to confirm no early lesions or mites are present.',
      completed: false,
      source: 'monitoring'
    });
  }

  for (const [idx, mgmt] of (kbEntry.generalManagement || []).slice(0, 3).entries()) {
    tasks.push({
      id: `task-mgmt-${idx}`,
      label: mgmt,
      completed: false,
      source: 'curated-kb'
    });
  }

  for (const [idx, prev] of (kbEntry.preventativeMeasures || []).slice(0, 2).entries()) {
    tasks.push({
      id: `task-prev-${idx}`,
      label: prev,
      completed: false,
      source: 'curated-kb'
    });
  }

  tasks.push({
    id: 'task-followup-photo',
    label: `Capture a follow-up leaf photo in ${interval} days to compare lesion progression in Plant Diary.`,
    completed: false,
    source: 'monitoring'
  });

  return {
    id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    plantId: params.plantId,
    scanId: params.result.scanId,
    diseaseId: kbEntry.id,
    diseaseName: kbEntry.name,
    isUncertain,
    reminderIntervalDays: interval,
    nextCheckAt: addDaysIso(nowIso, interval),
    tasks,
    createdAt: nowIso
  };
}

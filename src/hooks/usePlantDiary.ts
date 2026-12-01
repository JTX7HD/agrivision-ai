import { useState, useEffect } from 'react';
import type { CropId, FullAnalysisResult } from '../models/types';
import {
  addDaysIso,
  buildCarePlanFromScan,
  type CarePlan,
  type DiaryEntry,
  type PlantProfile
} from '../services/diary/plantDiaryService';

const PROFILES_KEY = 'agrivision_plant_profiles_v1';
const CARE_PLANS_KEY = 'agrivision_care_plans_v1';
const DIARY_ENTRIES_KEY = 'agrivision_diary_entries_v1';

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function usePlantDiary() {
  const [profiles, setProfiles] = useState<PlantProfile[]>(() => loadJson(PROFILES_KEY, []));
  const [carePlans, setCarePlans] = useState<CarePlan[]>(() => loadJson(CARE_PLANS_KEY, []));
  const [entries, setEntries] = useState<DiaryEntry[]>(() => loadJson(DIARY_ENTRIES_KEY, []));

  useEffect(() => {
    try { localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles)); } catch { /* ignore */ }
  }, [profiles]);

  useEffect(() => {
    try { localStorage.setItem(CARE_PLANS_KEY, JSON.stringify(carePlans)); } catch { /* ignore */ }
  }, [carePlans]);

  useEffect(() => {
    try { localStorage.setItem(DIARY_ENTRIES_KEY, JSON.stringify(entries)); } catch { /* ignore */ }
  }, [entries]);

  const createProfile = (data: { name: string; cropId: CropId; location: string; notes: string }): PlantProfile => {
    const profile: PlantProfile = {
      id: `plant-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: data.name.trim() || 'My Plot',
      cropId: data.cropId,
      location: data.location.trim() || 'Field Plot',
      notes: data.notes.trim(),
      createdAt: new Date().toISOString()
    };
    setProfiles((prev) => [profile, ...prev]);
    return profile;
  };

  const createFromScan = (result: FullAnalysisResult, existingPlantId?: string): { profile: PlantProfile; plan: CarePlan; entry: DiaryEntry } => {
    let targetProfile = profiles.find((p) => p.id === existingPlantId);
    if (!targetProfile) {
      targetProfile = createProfile({
        name: `${result.crop.name} Plot`,
        cropId: result.crop.id,
        location: 'Field Scan',
        notes: `Linked from scan ${result.scanId}`
      });
    }

    const plan = buildCarePlanFromScan({ plantId: targetProfile.id, result });
    setCarePlans((prev) => [plan, ...prev]);

    const entry: DiaryEntry = {
      id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      plantId: targetProfile.id,
      scanId: result.scanId,
      photoUrl: result.imageUrl,
      notes: `Initial scan: ${result.disease.name} (${result.confidence.toFixed(1)}%${result.uncertainty?.isUncertain ? ', Uncertain' : ''})`,
      assessmentLabel: result.disease.name,
      confidence: result.confidence,
      createdAt: result.timestamp || new Date().toISOString()
    };
    setEntries((prev) => [entry, ...prev]);

    return { profile: targetProfile, plan, entry };
  };

  const toggleCareTask = (planId: string, taskId: string) => {
    setCarePlans((prev) =>
      prev.map((cp) =>
        cp.id === planId
          ? {
              ...cp,
              tasks: cp.tasks.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t))
            }
          : cp
      )
    );
  };

  const updateReminderInterval = (planId: string, days: number) => {
    setCarePlans((prev) =>
      prev.map((cp) =>
        cp.id === planId
          ? {
              ...cp,
              reminderIntervalDays: days,
              nextCheckAt: addDaysIso(new Date().toISOString(), days)
            }
          : cp
      )
    );
  };

  const addDiaryEntry = (data: {
    plantId: string;
    photoUrl: string;
    notes: string;
    assessmentLabel?: string;
    confidence?: number;
  }): DiaryEntry => {
    const entry: DiaryEntry = {
      id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      plantId: data.plantId,
      photoUrl: data.photoUrl,
      notes: data.notes.trim(),
      assessmentLabel: data.assessmentLabel,
      confidence: data.confidence,
      createdAt: new Date().toISOString()
    };
    setEntries((prev) => [entry, ...prev]);
    return entry;
  };

  return {
    profiles,
    carePlans,
    entries,
    createProfile,
    createFromScan,
    toggleCareTask,
    updateReminderInterval,
    addDiaryEntry
  };
}

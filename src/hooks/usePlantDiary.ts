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

function loadJsonArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function usePlantDiary() {
  const [profiles, setProfiles] = useState<PlantProfile[]>(() => loadJsonArray<PlantProfile>(PROFILES_KEY));
  const [carePlans, setCarePlans] = useState<CarePlan[]>(() => loadJsonArray<CarePlan>(CARE_PLANS_KEY));
  const [entries, setEntries] = useState<DiaryEntry[]>(() => loadJsonArray<DiaryEntry>(DIARY_ENTRIES_KEY));
  const [storageError, setStorageError] = useState<string | null>(null);

  const persist = (key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      setStorageError(null);
    } catch {
      setStorageError('Browser storage limit reached. Consider removing older photos before saving new entries.');
    }
  };

  useEffect(() => { persist(PROFILES_KEY, profiles); }, [profiles]);
  useEffect(() => { persist(CARE_PLANS_KEY, carePlans); }, [carePlans]);
  useEffect(() => { persist(DIARY_ENTRIES_KEY, entries); }, [entries]);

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
        notes: `Started from a scan`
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

  /** Removes a plant together with its care plans and diary entries. */
  const deletePlant = (plantId: string) => {
    setProfiles((prev) => prev.filter((p) => p.id !== plantId));
    setCarePlans((prev) => prev.filter((cp) => cp.plantId !== plantId));
    setEntries((prev) => prev.filter((e) => e.plantId !== plantId));
  };

  const deleteEntry = (entryId: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== entryId));
  };

  return {
    profiles,
    carePlans,
    entries,
    storageError,
    createProfile,
    createFromScan,
    toggleCareTask,
    updateReminderInterval,
    addDiaryEntry,
    deletePlant,
    deleteEntry
  };
}

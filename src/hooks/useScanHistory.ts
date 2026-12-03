import { useState, useEffect, useCallback } from 'react';
import type { ScanItem, FullAnalysisResult, DetectedLeafAnalysis } from '../models/types';

const STORAGE_KEY = 'agrivision_scan_history_v2';
const MAX_SAVED_SCANS = 40;
/** Legacy demo records that older builds seeded into a fresh history. */
const LEGACY_SEED_IDS = new Set(['scan-101', 'scan-102']);

/**
 * Drop large generated images (masks, isolated leaves, heatmaps) before persisting.
 * They can be regenerated from the photo and otherwise exhaust the ~5 MB localStorage quota
 * after a handful of scans, which silently stopped history from saving.
 */
function slimLeaf(leaf: DetectedLeafAnalysis): DetectedLeafAnalysis {
  return {
    ...leaf,
    detection: { ...leaf.detection, croppedImageUrl: undefined },
    segmentation: leaf.segmentation
      ? { ...leaf.segmentation, maskDataUrl: undefined, isolatedLeafImageUrl: undefined, polygon: undefined }
      : undefined,
    explanation: undefined,
  };
}

function slimForStorage(scan: ScanItem): ScanItem {
  const r = scan.fullResult;
  if (!r) return scan;
  return {
    ...scan,
    fullResult: {
      ...r,
      explanation: undefined,
      primaryLeaf: r.primaryLeaf ? slimLeaf(r.primaryLeaf) : undefined,
      detectedLeaves: r.detectedLeaves?.map(slimLeaf),
    },
  };
}

function persist(scans: ScanItem[]): void {
  let toSave = scans.slice(0, MAX_SAVED_SCANS).map(slimForStorage);
  // If the quota is still exceeded (e.g. very large photos), drop the oldest until it fits.
  while (toSave.length > 0) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
      return;
    } catch {
      toSave = toSave.slice(0, Math.floor(toSave.length * 0.75));
    }
  }
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage unavailable (private mode) — history stays in memory for this session
  }
}

export const useScanHistory = () => {
  const [scans, setScans] = useState<ScanItem[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as ScanItem[];
        return Array.isArray(parsed) ? parsed.filter((s) => !LEGACY_SEED_IDS.has(s.id)) : [];
      }
    } catch (e) {
      console.error('Failed to load scan history from localStorage:', e);
    }
    return [];
  });

  useEffect(() => {
    persist(scans);
  }, [scans]);

  const addScanFromResult = useCallback((result: FullAnalysisResult): ScanItem => {
    const newScan: ScanItem = {
      id: result.scanId,
      timestamp: result.timestamp,
      cropId: result.crop.id,
      cropName: result.crop.name,
      diseaseName: result.disease.name,
      scientificName: result.disease.scientificName,
      confidence: result.confidence,
      confidenceLevel: result.confidenceLevel,
      imageUrl: result.imageUrl,
      summary: result.disease.description.length > 100
        ? result.disease.description.slice(0, 100) + '…'
        : result.disease.description,
      fullResult: result,
    };

    // Guard against the same result being recorded twice (e.g. React StrictMode double effects).
    setScans((prev) => [newScan, ...prev.filter((s) => s.id !== newScan.id)]);
    return newScan;
  }, []);

  const deleteScan = useCallback((scanId: string) => {
    setScans((prev) => prev.filter((s) => s.id !== scanId));
  }, []);

  const clearHistory = useCallback(() => {
    setScans([]);
  }, []);

  return {
    scans,
    addScanFromResult,
    deleteScan,
    clearHistory,
  };
};

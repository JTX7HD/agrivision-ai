import { DISEASES_KNOWLEDGE_BASE } from '../../data/diseasesData.ts';
import type { CropId, DiseaseKnowledge } from '../../models/types.ts';

export interface AgriChatCitation {
  id: string;
  title: string;
  scientificName: string;
  cropId: CropId;
  source: string;
}

export interface AgriChatScanContext {
  cropId: CropId;
  cropName: string;
  diseaseId: string;
  diseaseName: string;
  scientificName?: string;
  confidence: number;
  confidenceLevel: string;
  isUncertain: boolean;
  topMargin?: number;
  secondCandidateName?: string;
  /** Up to three most likely classes with their probabilities (%), as shown on the result page. */
  topCandidates?: Array<{ name: string; probability: number }>;
  /** Top score below the confidence threshold. */
  isWeakConfidence?: boolean;
  /** Top two scores closer than the margin threshold. */
  isAmbiguous?: boolean;
  /** 'experimental' for models without a documented independent test (potato, chilli). */
  modelStatus?: 'field-tested' | 'experimental';
}

export interface RetrievedKnowledge {
  entries: DiseaseKnowledge[];
  citations: AgriChatCitation[];
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'what', 'which', 'how', 'why',
  'when', 'where', 'can', 'could', 'should', 'would', 'my', 'on', 'in', 'of',
  'for', 'to', 'with', 'and', 'or', 'this', 'that', 'it', 'leaf', 'leaves', 'plant'
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

/**
 * Retrieves top matching entries from the curated AgriVision AI disease knowledge base.
 * Prioritizes the user's attached scan diseaseId (and runner-up if uncertain) when present.
 */
export function retrieveCuratedKnowledge(
  query: string,
  scanContext?: AgriChatScanContext | null,
  maxEntries = 3
): RetrievedKnowledge {
  const tokens = tokenize(query);
  const queryLower = query.toLowerCase();
  const allEntries = Object.values(DISEASES_KNOWLEDGE_BASE);

  const scored = allEntries.map((entry) => {
    let score = 0;

    // If the farmer names a disease outright ("late blight"), answer about that disease,
    // even when the attached scan says something else.
    const diseasePhrase = entry.name
      .toLowerCase()
      .replace(/\(.*?\)/g, '')
      .replace(/^(tomato|potato|chilli|pepper|maize|banana)\s+/, '')
      .trim();
    if (diseasePhrase.length >= 4 && queryLower.includes(diseasePhrase)) score += 40;

    if (scanContext) {
      if (entry.id === scanContext.diseaseId) score += 25;
      if (entry.cropId === scanContext.cropId) score += 4;
      if (
        scanContext.secondCandidateName &&
        entry.name.toLowerCase().includes(scanContext.secondCandidateName.toLowerCase())
      ) {
        score += 12;
      }
    }

    const haystack = [
      entry.name,
      entry.scientificName,
      entry.cropId,
      entry.description,
      ...entry.commonSymptoms,
      ...entry.generalManagement,
      ...entry.preventativeMeasures
    ]
      .join(' ')
      .toLowerCase();

    for (const tok of tokens) {
      if (entry.name.toLowerCase().includes(tok)) score += 6;
      else if (haystack.includes(tok)) score += 2;
    }

    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const selected = scored
    .filter((s) => s.score > 0)
    .slice(0, maxEntries)
    .map((s) => s.entry);

  // Fallback to scan disease or tomato-healthy if query had no keyword overlap
  if (selected.length === 0 && scanContext && DISEASES_KNOWLEDGE_BASE[scanContext.diseaseId]) {
    selected.push(DISEASES_KNOWLEDGE_BASE[scanContext.diseaseId]);
  }

  const citations: AgriChatCitation[] = selected.map((e) => ({
    id: e.id,
    title: e.name,
    scientificName: e.scientificName,
    cropId: e.cropId,
    source: e.sources && e.sources.length > 0
      ? e.sources.map((src) => `${src.publisher}: ${src.title}`).join('; ')
      : 'AgriVision guide (source check pending)'
  }));

  return { entries: selected, citations };
}

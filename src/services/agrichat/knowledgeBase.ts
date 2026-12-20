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

const CROP_WORDS: Array<{ cropId: CropId; re: RegExp }> = [
  { cropId: 'tomato', re: /\btomato(es)?\b|टमाटर|തക്കാളി/i },
  { cropId: 'potato', re: /\bpotato(es)?\b|आलू|ഉരുളക്കിഴങ്ങ്/i },
  { cropId: 'chilli', re: /\bchill?i(es)?\b|\bpepper(s)?\b|\bcapsicum\b|मिर्च|മുളക്/i },
  { cropId: 'maize', re: /\bmaize\b|\bcorn\b|मक्का|ചോളം/i },
  { cropId: 'banana', re: /\bbanana(s)?\b|केला|വാഴ/i },
];

/** The crop the text talks about, if it names exactly one. */
export function detectCrop(text: string): CropId | null {
  const hits = CROP_WORDS.filter((c) => c.re.test(text));
  return hits.length === 1 ? hits[0].cropId : null;
}

/** The short disease phrase a farmer would type, e.g. "late blight" for "Tomato Late Blight". */
export function diseasePhrase(entry: DiseaseKnowledge): string {
  return entry.name
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/^(healthy\s+)?(tomato|potato|chilli|pepper|maize|banana)\s+/, '')
    .replace(/\s+(leaf|foliage)$/, '')
    .trim();
}

/**
 * Diseases the text names outright ("early blight", "black sigatoka"), one per disease phrase.
 * When a phrase fits several crops (early blight: tomato and potato), the preferred crop wins.
 */
export function namedDiseases(text: string, preferCrop?: CropId | null): DiseaseKnowledge[] {
  const lower = text.toLowerCase();
  const byPhrase = new Map<string, DiseaseKnowledge>();
  for (const entry of Object.values(DISEASES_KNOWLEDGE_BASE)) {
    if (/-(healthy|others)$/.test(entry.id)) continue;
    const phrase = diseasePhrase(entry);
    if (phrase.length < 4 || !lower.includes(phrase)) continue;
    const current = byPhrase.get(phrase);
    if (!current || (preferCrop && entry.cropId === preferCrop && current.cropId !== preferCrop)) {
      byPhrase.set(phrase, entry);
    }
  }
  // "leaf spot" inside "septoria leaf spot": keep only the longest phrases.
  const phrases = [...byPhrase.keys()];
  return phrases
    .filter((p) => !phrases.some((other) => other !== p && other.includes(p)))
    .map((p) => byPhrase.get(p)!);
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
  const askedCrop = detectCrop(query);
  const named = new Set(namedDiseases(query, askedCrop ?? scanContext?.cropId).map((e) => e.id));
  const allEntries = Object.values(DISEASES_KNOWLEDGE_BASE);

  const scored = allEntries.map((entry) => {
    let score = 0;

    // If the farmer names a disease outright ("late blight"), answer about that disease,
    // even when the attached scan says something else.
    if (named.has(entry.id)) score += 40;
    if (askedCrop && entry.cropId === askedCrop) score += 5;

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

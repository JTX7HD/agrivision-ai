import type { FullAnalysisResult } from '../../models/types';
import type { Locale } from '../../i18n/types';
import {
  retrieveCuratedKnowledge,
  type AgriChatCitation,
  type AgriChatScanContext
} from './knowledgeBase';

export interface AgriChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode?: 'live-api' | 'offline-kb';
  citations?: AgriChatCitation[];
  error?: boolean;
}

export interface AgriChatResponse {
  mode: 'live-api' | 'offline-kb';
  reply: string;
  citations: AgriChatCitation[];
  providerConfigured: boolean;
}

export interface AgriChatUiStrings {
  title: string;
  subtitle: string;
  offlineBadge: string;
  liveBadge: string;
  attachScanLabel: string;
  placeholder: string;
  sendLabel: string;
  retryLabel: string;
  clearLabel: string;
  disclaimer: string;
}

const EN_STRINGS: AgriChatUiStrings = {
  title: 'AgriChat AI',
  subtitle: 'Curated crop pathology & IPM guidance grounded in the AgriVision knowledge base.',
  offlineBadge: 'Guide mode · answers from the AgriVision guide',
  liveBadge: 'Live AI + Curated KB',
  attachScanLabel: 'Include latest scan context',
  placeholder: 'Ask about symptoms, management steps, or your latest scan...',
  sendLabel: 'Send',
  retryLabel: 'Retry',
  clearLabel: 'Clear history',
  disclaimer:
    'AgriChat AI provides educational decision support only — no chemical dosages or confirmed diagnoses. Consult a local agricultural extension officer for treatment approvals.'
};

/**
 * Extensible localization adapter for AgriChat UI strings.
 * Defaults to English ('en') until verified agricultural translations are added per locale.
 */
const VERIFIED_LOCALE_OVERRIDES: Partial<Record<Locale, Partial<AgriChatUiStrings>>> = {};

export function getAgriChatUiStrings(locale: Locale): AgriChatUiStrings {
  return {
    ...EN_STRINGS,
    ...(VERIFIED_LOCALE_OVERRIDES[locale] || {})
  };
}

export function buildScanContextFromResult(result: FullAnalysisResult | null | undefined): AgriChatScanContext | null {
  if (!result) return null;
  return {
    cropId: result.crop.id,
    cropName: result.crop.name,
    diseaseId: result.disease.id,
    diseaseName: result.disease.name,
    scientificName: result.disease.scientificName,
    confidence: result.confidence,
    confidenceLevel: result.confidenceLevel,
    isUncertain: Boolean(result.uncertainty?.isUncertain),
    topMargin: result.topMargin,
    secondCandidateName: result.secondPrediction?.displayName
  };
}

export function generateLocalOfflineReply(
  query: string,
  scanContext: AgriChatScanContext | null
): AgriChatResponse {
  const { entries, citations } = retrieveCuratedKnowledge(query, scanContext, 2);
  const parts: string[] = [];

  parts.push(
    '*Answer from the AgriVision guide (live AI is not connected).*'
  );

  if (scanContext) {
    parts.push(
      `**Your scan:** ${scanContext.cropName}, AI assessment **${scanContext.diseaseName}** (${scanContext.confidence.toFixed(1)}% confidence${scanContext.isUncertain ? ', uncertain' : ''}). This is not a confirmed diagnosis.`
    );
    if (scanContext.isUncertain) {
      parts.push(
        `Uncertainty Notice: This scan was flagged uncertain${scanContext.secondCandidateName ? ` (runner-up: ${scanContext.secondCandidateName})` : ''}. Retake a sharp single-leaf photo in natural daylight or consult an agricultural extension officer.`
      );
    }
  }

  if (entries.length === 0) {
    parts.push(
      'No matching entry found in the curated KB. Mention your crop (Tomato, Potato, or Chilli) and symptoms (spots, blight, mold, curl, mites) or attach a scan.'
    );
  } else {
    const e = entries[0];
    const bullets = (items: string[]) => items.map((item) => `- ${item}`).join('\n');
    parts.push(`**${e.name}** (*${e.scientificName}*)\n${e.description}`);
    if (e.commonSymptoms.length > 0) {
      parts.push(`**Check for these signs:**\n${bullets(e.commonSymptoms.slice(0, 3))}`);
    }
    if (e.generalManagement.length > 0) {
      parts.push(`**What to do:**\n${bullets(e.generalManagement.slice(0, 3))}`);
    }
    if (e.preventativeMeasures.length > 0) {
      parts.push(`**Prevention:**\n${bullets(e.preventativeMeasures.slice(0, 2))}`);
    }
  }

  parts.push(
    '*Safety: this is not a confirmed diagnosis or a chemical prescription. Ask your local agriculture officer (KVK) before using any product.*'
  );

  return {
    mode: 'offline-kb',
    reply: parts.join('\n\n'),
    citations,
    providerConfigured: false
  };
}

export async function sendAgriChatMessage(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  scanContext: AgriChatScanContext | null;
  locale?: Locale;
}): Promise<AgriChatResponse> {
  const lastUser = [...params.messages].reverse().find((m) => m.role === 'user')?.content?.trim() || '';
  if (!lastUser) {
    throw new Error('Please enter a non-empty question.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const res = await fetch('/api/agrichat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        messages: params.messages.slice(-8),
        scanContext: params.scanContext,
        locale: params.locale || 'en'
      })
    });

    if (res.status === 429) {
      throw new Error('Rate limit reached. Please wait a minute before sending another message.');
    }

    const contentType = res.headers.get('content-type') || '';
    // Static/local Vite server returns 404/405 or HTML index.html for /api/agrichat -> transparent offline KB fallback
    if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
      return generateLocalOfflineReply(lastUser, params.scanContext);
    }

    const data = await res.json();
    if (!res.ok || !data?.success || typeof data.reply !== 'string') {
      throw new Error(data?.error || `AgriChat backend error (HTTP ${res.status}).`);
    }

    return {
      mode: data.mode === 'live-api' ? 'live-api' : 'offline-kb',
      reply: data.reply,
      citations: Array.isArray(data.citations) ? data.citations : [],
      providerConfigured: Boolean(data.providerConfigured)
    };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('Rate limit') ||
        err.message.includes('Message must be') ||
        err.message.includes('AgriChat backend error'))
    ) {
      throw err;
    }
    // Network/offline fallback
    return generateLocalOfflineReply(lastUser, params.scanContext);
  } finally {
    clearTimeout(timeout);
  }
}

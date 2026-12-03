import type { FullAnalysisResult } from '../../models/types';
import type { Locale } from '../../i18n/types';
import type { AgriChatCitation, AgriChatScanContext } from './knowledgeBase';
import { buildGroundedReply } from './offlineReply';
import { filterUnsafeAdvice } from './safetyFilter';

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
    secondCandidateName: result.secondPrediction?.displayName,
    topCandidates: (result.classProbabilities || [])
      .slice(0, 3)
      .map((c) => ({ name: c.displayName, probability: Math.round(c.probability * 10) / 10 })),
    isWeakConfidence: Boolean(result.uncertainty?.isWeakConfidence),
    isAmbiguous: Boolean(result.uncertainty?.isAmbiguous),
    // Older saved scans have no evaluationStatus; only tomato has a documented field test.
    modelStatus:
      result.classifierInfo?.evaluationStatus ?? (result.crop.id === 'tomato' ? 'field-tested' : 'experimental')
  };
}

export function generateLocalOfflineReply(
  query: string,
  scanContext: AgriChatScanContext | null
): AgriChatResponse {
  const { reply, citations } = buildGroundedReply(query, scanContext);
  return { mode: 'offline-kb', reply, citations, providerConfigured: false };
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

    const mode = data.mode === 'live-api' ? 'live-api' : 'offline-kb';
    return {
      mode,
      // The server already filters live answers; filtering again here protects against an older or misconfigured server.
      reply: mode === 'live-api' ? filterUnsafeAdvice(data.reply).text : data.reply,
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

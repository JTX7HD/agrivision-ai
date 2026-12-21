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
  subtitle: 'Ask anything: your crops, your latest scan, or any other question.',
  offlineBadge: 'Guide mode',
  liveBadge: 'Live AI',
  attachScanLabel: 'Ask about my latest scan',
  placeholder: 'Ask a question…',
  sendLabel: 'Send',
  retryLabel: 'Retry',
  clearLabel: 'Clear chat',
  disclaimer:
    'AgriChat gives general guidance only. It never names products or doses: ask your local agriculture officer (KVK) before using any treatment.'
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
  scanContext: AgriChatScanContext | null,
  history: string[] = []
): AgriChatResponse {
  const { reply, citations } = buildGroundedReply(query, scanContext, history);
  return { mode: 'offline-kb', reply, citations, providerConfigured: false };
}

/**
 * Set once the server says no AI service is connected (or there is no server, as on a static preview).
 * After that, answers come straight from the in-app guide, with no network wait. Reloading the page
 * checks the server again.
 */
let guideOnly = false;

export async function sendAgriChatMessage(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string; mode?: 'live-api' | 'offline-kb'; error?: boolean }>;
  scanContext: AgriChatScanContext | null;
  locale?: Locale;
  /** Called with the whole answer so far, each time more of a live answer arrives. */
  onDelta?: (textSoFar: string) => void;
  signal?: AbortSignal;
}): Promise<AgriChatResponse> {
  // Only the farmer's questions and real AI answers go to the AI; guide answers and errors would confuse it.
  const convo = params.messages
    .filter((m) => !m.error && (m.role === 'user' || m.mode === 'live-api'))
    .map((m) => ({ role: m.role, content: m.content }));
  const lastUser = [...convo].reverse().find((m) => m.role === 'user')?.content?.trim() || '';
  if (!lastUser) {
    throw new Error('Please enter a non-empty question.');
  }
  const userTurns = convo.filter((m) => m.role === 'user').map((m) => m.content);
  const history = userTurns.slice(0, -1).slice(-3);
  const local = () => generateLocalOfflineReply(lastUser, params.scanContext, history);

  if (guideOnly || (typeof navigator !== 'undefined' && navigator.onLine === false)) return local();

  const controller = new AbortController();
  params.signal?.addEventListener('abort', () => controller.abort());
  // The timer restarts whenever data arrives, so a long answer that keeps streaming is never cut off.
  // The first words can take longer: the server may try more than one AI service before one answers.
  let timer = setTimeout(() => controller.abort(), 30000);
  const bump = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), 15000);
  };

  let soFar = '';
  try {
    const res = await fetch('/api/agrichat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        messages: convo.slice(-8),
        scanContext: params.scanContext,
        locale: params.locale || 'en',
        stream: true
      })
    });

    if (res.status === 429) {
      throw new Error('Rate limit reached. Please wait a minute before sending another message.');
    }

    const contentType = res.headers.get('content-type') || '';

    if (res.ok && contentType.includes('text/event-stream') && res.body) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let pending = '';
      let citations: AgriChatCitation[] = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bump();
        pending += decoder.decode(value, { stream: true });
        const events = pending.split('\n\n');
        pending = events.pop() ?? '';
        for (const ev of events) {
          const line = ev.trim();
          if (!line.startsWith('data:')) continue;
          let data: any;
          try {
            data = JSON.parse(line.slice(5));
          } catch {
            continue;
          }
          if (data.type === 'delta' && typeof data.text === 'string') {
            soFar += data.text;
            params.onDelta?.(soFar);
          } else if (data.type === 'done' && Array.isArray(data.citations)) {
            citations = data.citations;
          }
        }
      }
      // The server filters every line; filtering the whole answer again protects against an older server.
      return { mode: 'live-api', reply: filterUnsafeAdvice(soFar.trim()).text, citations, providerConfigured: true };
    }

    // Static/local Vite server returns 404/405 or HTML index.html for /api/agrichat -> in-app guide
    if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
      guideOnly = true;
      return local();
    }

    const data = await res.json();
    if (!res.ok || !data?.success || typeof data.reply !== 'string') {
      throw new Error(data?.error || `AgriChat backend error (HTTP ${res.status}).`);
    }

    const mode = data.mode === 'live-api' ? 'live-api' : 'offline-kb';
    if (mode === 'offline-kb' && data.providerConfigured === false) guideOnly = true;
    return {
      mode,
      // The server already filters live answers; filtering again here protects against an older or misconfigured server.
      reply: mode === 'live-api' ? filterUnsafeAdvice(data.reply).text : data.reply,
      citations: Array.isArray(data.citations) ? data.citations : [],
      providerConfigured: Boolean(data.providerConfigured)
    };
  } catch (err) {
    if (params.signal?.aborted) {
      // Stopped by the farmer: keep what had arrived.
      if (soFar.trim()) return { mode: 'live-api', reply: filterUnsafeAdvice(soFar.trim()).text, citations: [], providerConfigured: true };
      throw new Error('Stopped.');
    }
    if (
      err instanceof Error &&
      (err.message.includes('Rate limit') ||
        err.message.includes('Message must be') ||
        err.message.includes('AgriChat backend error'))
    ) {
      throw err;
    }
    if (soFar.trim()) {
      return {
        mode: 'live-api',
        reply: `${filterUnsafeAdvice(soFar.trim()).text}\n\n*The answer was cut off. Please ask again.*`,
        citations: [],
        providerConfigured: true
      };
    }
    // Network/offline fallback
    return local();
  } finally {
    clearTimeout(timer);
  }
}

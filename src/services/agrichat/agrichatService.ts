import type { FullAnalysisResult } from '../../models/types';
import type { Locale } from '../../i18n/types';
import type { AgriChatCitation, AgriChatScanContext } from './knowledgeBase';
import { buildGroundedReply } from './offlineReply';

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
  listen: string;
  stop: string;
  readAloud: string;
  stopReading: string;
  speak: string;
  stopListening: string;
  micBlocked: string;
  voiceNeedsInternet: string;
  unreachable: string;
  scanPrompts: (disease: string) => string[];
  starterPrompts: string[];
  topicFollowUps: (topic: string) => string[];
  generalFollowUps: string[];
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
    'AgriChat can make mistakes. Before spraying anything, follow the product label and check with your local agriculture officer (KVK).',
  listen: 'Listen',
  stop: 'Stop',
  readAloud: 'Read this answer aloud',
  stopReading: 'Stop reading',
  speak: 'Speak your question',
  stopListening: 'Stop listening',
  micBlocked: 'Microphone access is blocked. Allow the microphone for this site in your browser settings.',
  voiceNeedsInternet: 'Voice input needs an internet connection.',
  unreachable: 'Could not reach AgriChat.',
  scanPrompts: (d) => [`What should I do about ${d}?`, 'How sure is the AI about this result?', `How do I stop ${d} next season?`],
  starterPrompts: ['Early blight vs late blight: how do I tell them apart?', 'What diseases affect banana?', 'How do I take a good leaf photo?'],
  topicFollowUps: (t) => [`How do I prevent ${t}?`, `What does ${t} look like?`, 'How do I take a better leaf photo?'],
  generalFollowUps: ['What diseases affect tomato?', 'Early blight vs late blight?', 'How do I take a better leaf photo?'],
};

/**
 * AgriChat UI text. Hindi and Malayalam are written here; other languages fall back to English.
 * (The AI itself already answers in the app's language.)
 */
const VERIFIED_LOCALE_OVERRIDES: Partial<Record<Locale, Partial<AgriChatUiStrings>>> = {
  hi: {
    subtitle: 'कुछ भी पूछें: अपनी फसल, अपना पिछला स्कैन, या कोई और सवाल।',
    offlineBadge: 'गाइड मोड',
    liveBadge: 'लाइव AI',
    attachScanLabel: 'मेरे पिछले स्कैन के बारे में पूछें',
    placeholder: 'सवाल पूछें…',
    sendLabel: 'भेजें',
    retryLabel: 'फिर कोशिश करें',
    clearLabel: 'चैट साफ़ करें',
    disclaimer: 'AgriChat गलती कर सकता है। कुछ भी छिड़कने से पहले दवा के लेबल को पढ़ें और अपने स्थानीय कृषि अधिकारी (KVK) से पूछें।',
    listen: 'सुनें',
    stop: 'रोकें',
    readAloud: 'यह जवाब पढ़कर सुनाएँ',
    stopReading: 'पढ़ना रोकें',
    speak: 'बोलकर सवाल पूछें',
    stopListening: 'सुनना रोकें',
    micBlocked: 'माइक्रोफ़ोन की अनुमति नहीं है। ब्राउज़र सेटिंग में इस साइट के लिए माइक्रोफ़ोन चालू करें।',
    voiceNeedsInternet: 'बोलकर पूछने के लिए इंटरनेट चाहिए।',
    unreachable: 'AgriChat से जुड़ नहीं सके।',
    scanPrompts: (d) => [`${d} के लिए मुझे क्या करना चाहिए?`, 'AI इस नतीजे के बारे में कितना पक्का है?', `अगले मौसम में ${d} को कैसे रोकें?`],
    starterPrompts: ['अगेती और पछेती झुलसा में फ़र्क कैसे पहचानें?', 'केले में कौन से रोग होते हैं?', 'पत्ती की अच्छी फ़ोटो कैसे लें?'],
    topicFollowUps: (t) => [`${t} से कैसे बचें?`, `${t} कैसा दिखता है?`, 'पत्ती की बेहतर फ़ोटो कैसे लें?'],
    generalFollowUps: ['टमाटर में कौन से रोग होते हैं?', 'अगेती बनाम पछेती झुलसा?', 'पत्ती की बेहतर फ़ोटो कैसे लें?'],
  },
  ml: {
    subtitle: 'എന്തും ചോദിക്കാം: നിങ്ങളുടെ വിള, അവസാന സ്കാൻ, അല്ലെങ്കിൽ മറ്റേതെങ്കിലും ചോദ്യം.',
    offlineBadge: 'ഗൈഡ് മോഡ്',
    liveBadge: 'ലൈവ് AI',
    attachScanLabel: 'എന്റെ അവസാന സ്കാനിനെക്കുറിച്ച് ചോദിക്കുക',
    placeholder: 'ഒരു ചോദ്യം ചോദിക്കൂ…',
    sendLabel: 'അയയ്ക്കുക',
    retryLabel: 'വീണ്ടും ശ്രമിക്കുക',
    clearLabel: 'ചാറ്റ് മായ്ക്കുക',
    disclaimer: 'AgriChat-ന് തെറ്റുപറ്റാം. എന്തെങ്കിലും തളിക്കും മുമ്പ് ഉൽപ്പന്ന ലേബൽ പാലിക്കുക, പ്രാദേശിക കൃഷി ഓഫീസറോട് (KVK) ചോദിക്കുക.',
    listen: 'കേൾക്കുക',
    stop: 'നിർത്തുക',
    readAloud: 'ഈ മറുപടി ഉറക്കെ വായിക്കുക',
    stopReading: 'വായന നിർത്തുക',
    speak: 'ചോദ്യം പറയുക',
    stopListening: 'കേൾക്കൽ നിർത്തുക',
    micBlocked: 'മൈക്രോഫോൺ അനുവദിച്ചിട്ടില്ല. ബ്രൗസർ സെറ്റിംഗ്സിൽ ഈ സൈറ്റിന് മൈക്രോഫോൺ അനുവദിക്കുക.',
    voiceNeedsInternet: 'ശബ്ദത്തിലൂടെ ചോദിക്കാൻ ഇന്റർനെറ്റ് വേണം.',
    unreachable: 'AgriChat-ലേക്ക് എത്താനായില്ല.',
    scanPrompts: (d) => [`${d}-ന് ഞാൻ എന്ത് ചെയ്യണം?`, 'ഈ ഫലത്തെക്കുറിച്ച് AI-ക്ക് എത്ര ഉറപ്പുണ്ട്?', `അടുത്ത സീസണിൽ ${d} എങ്ങനെ തടയാം?`],
    starterPrompts: ['ഏർലി ബ്ലൈറ്റും ലേറ്റ് ബ്ലൈറ്റും എങ്ങനെ തിരിച്ചറിയാം?', 'വാഴയ്ക്ക് വരുന്ന രോഗങ്ങൾ ഏതൊക്കെ?', 'ഇലയുടെ നല്ല ഫോട്ടോ എങ്ങനെ എടുക്കാം?'],
    topicFollowUps: (t) => [`${t} എങ്ങനെ തടയാം?`, `${t} കാണാൻ എങ്ങനെയിരിക്കും?`, 'ഇലയുടെ നല്ല ഫോട്ടോ എങ്ങനെ എടുക്കാം?'],
    generalFollowUps: ['തക്കാളിക്ക് വരുന്ന രോഗങ്ങൾ ഏതൊക്കെ?', 'ഏർലി ബ്ലൈറ്റ് vs ലേറ്റ് ബ്ലൈറ്റ്?', 'ഇലയുടെ നല്ല ഫോട്ടോ എങ്ങനെ എടുക്കാം?'],
  },
};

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
      return { mode: 'live-api', reply: soFar.trim(), citations, providerConfigured: true };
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
      reply: data.reply,
      citations: Array.isArray(data.citations) ? data.citations : [],
      providerConfigured: Boolean(data.providerConfigured)
    };
  } catch (err) {
    if (params.signal?.aborted) {
      // Stopped by the farmer: keep what had arrived.
      if (soFar.trim()) return { mode: 'live-api', reply: soFar.trim(), citations: [], providerConfigured: true };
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
        reply: `${soFar.trim()}\n\n*The answer was cut off. Please ask again.*`,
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

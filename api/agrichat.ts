import type { VercelRequest, VercelResponse } from '@vercel/node';
import { retrieveCuratedKnowledge, type AgriChatScanContext } from '../src/services/agrichat/knowledgeBase.ts';
import { buildGroundedReply, explainScan } from '../src/services/agrichat/offlineReply.ts';
import { filterUnsafeAdvice, StreamingSafetyFilter } from '../src/services/agrichat/safetyFilter.ts';
import { SUPPORTED_LANGUAGES } from '../src/i18n/types.ts';

interface ChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

// Simple in-memory sliding-window rate limiter per IP (20 requests / 60s), bounded to 1000 IPs
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;
const MAX_TRACKED_IPS = 1000;
const ipRequests = new Map<string, number[]>();

const ALLOWED_CROPS = new Set(['tomato', 'potato', 'maize', 'banana', 'chilli']);

function sanitizeShortText(val: unknown, maxLen = 120): string {
  if (typeof val !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return val.replace(/[\r\n\t\u0000-\u001f]/g, ' ').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function clampPercent(val: unknown): number {
  return Math.min(100, Math.max(0, Number(val) || 0));
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  if (ipRequests.size > MAX_TRACKED_IPS) {
    for (const [key, times] of ipRequests.entries()) {
      const fresh = times.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
      if (fresh.length === 0) ipRequests.delete(key);
      else ipRequests.set(key, fresh);
    }
  }
  const timestamps = (ipRequests.get(ip) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT_MAX) {
    ipRequests.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  ipRequests.set(ip, timestamps);
  return false;
}

/** Only accept known fields with safe types and lengths; never pass raw image data or free-form objects on. */
function sanitizeScanContext(rawCtx: unknown): AgriChatScanContext | null {
  if (!rawCtx || typeof rawCtx !== 'object') return null;
  const ctx = rawCtx as Record<string, unknown>;
  if (typeof ctx.diseaseId !== 'string') return null;
  const rawCropId = typeof ctx.cropId === 'string' ? ctx.cropId : 'tomato';

  const topCandidates = Array.isArray(ctx.topCandidates)
    ? ctx.topCandidates
        .slice(0, 3)
        .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
        .map((c) => ({ name: sanitizeShortText(c.name, 80), probability: clampPercent(c.probability) }))
        .filter((c) => c.name.length > 0)
    : undefined;

  return {
    cropId: (ALLOWED_CROPS.has(rawCropId) ? rawCropId : 'tomato') as AgriChatScanContext['cropId'],
    cropName: sanitizeShortText(ctx.cropName, 80),
    diseaseId: sanitizeShortText(ctx.diseaseId, 80),
    diseaseName: sanitizeShortText(ctx.diseaseName, 120),
    scientificName: ctx.scientificName ? sanitizeShortText(ctx.scientificName, 120) : undefined,
    confidence: clampPercent(ctx.confidence),
    confidenceLevel: sanitizeShortText(ctx.confidenceLevel || 'Moderate', 40),
    isUncertain: Boolean(ctx.isUncertain),
    topMargin: typeof ctx.topMargin === 'number' ? clampPercent(ctx.topMargin) : undefined,
    secondCandidateName: ctx.secondCandidateName ? sanitizeShortText(ctx.secondCandidateName, 120) : undefined,
    topCandidates,
    isWeakConfidence: Boolean(ctx.isWeakConfidence),
    isAmbiguous: Boolean(ctx.isAmbiguous),
    modelStatus: ctx.modelStatus === 'field-tested' ? 'field-tested' : 'experimental',
  };
}

function languageName(locale: unknown): string {
  const meta = SUPPORTED_LANGUAGES.find((l) => l.code === locale);
  return meta ? `${meta.name} (${meta.nativeName})` : 'English';
}

function offlineResponse(
  lastUserMsg: string,
  scanContext: AgriChatScanContext | null,
  history: string[],
  extra: Record<string, unknown> = {}
) {
  const offline = buildGroundedReply(lastUserMsg, scanContext, history);
  return {
    success: true,
    mode: 'offline-kb' as const,
    reply: offline.reply,
    citations: offline.citations,
    ...extra,
  };
}

/** Every live AI answer passes the safety filter before it reaches the farmer. */
function liveResponse(text: string, citations: unknown) {
  const filtered = filterUnsafeAdvice(text);
  return {
    success: true,
    mode: 'live-api' as const,
    reply: filtered.text,
    citations,
    providerConfigured: true,
    safetyRemovals: filtered.removed,
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed. Use POST.' });
  }

  const clientIp =
    (typeof req.headers['x-forwarded-for'] === 'string' && req.headers['x-forwarded-for'].split(',')[0].trim()) ||
    req.socket?.remoteAddress ||
    'unknown';

  if (isRateLimited(clientIp)) {
    return res.status(429).json({
      success: false,
      error: 'Rate limit exceeded. Please wait a minute before sending another question.'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const rawMessages = Array.isArray(body.messages) ? body.messages.slice(-8) : [];
    const messages: ChatMessageInput[] = rawMessages
      .filter(
        (m: any): m is ChatMessageInput =>
          m &&
          typeof m === 'object' &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.content === 'string'
      )
      .map((m: ChatMessageInput) => ({
        role: m.role,
        content: m.content.trim().slice(0, 1200)
      }))
      .filter((m: ChatMessageInput) => m.content.length > 0 && !m.content.startsWith('data:image/'));

    // Answers from the offline guide are not the AI's own words; leave them out so the model isn't confused.
    while (messages.length > 0 && messages[0].role !== 'user') messages.shift();
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || '';

    if (!lastUserMsg) {
      return res.status(400).json({
        success: false,
        error: 'Message must be between 1 and 1200 characters and cannot contain raw image data.'
      });
    }

    const userTurns = messages.filter((m) => m.role === 'user').map((m) => m.content);
    const earlierQuestions = userTurns.slice(0, -1).slice(-3);
    const scanContext = sanitizeScanContext(body.scanContext);
    const replyLanguage = languageName(body.locale);
    const wantsStream = body.stream === true;
    // Follow-ups ("how do I prevent it?") name no disease, so search the last few questions together.
    const { entries, citations } = retrieveCuratedKnowledge(
      [...earlierQuestions.slice(-2), lastUserMsg].join(' \n '),
      scanContext,
      4
    );

    const kbSummary = entries
      .map(
        (e) =>
          `[${e.id}] ${e.name} (${e.scientificName}): ${e.description} | Symptoms: ${e.commonSymptoms.join('; ')} | Management: ${e.generalManagement.join('; ')} | Prevention: ${e.preventativeMeasures.join('; ')}`
      )
      .join('\n\n');

    const systemInstruction = [
      'You are AgriChat, a friendly, knowledgeable assistant inside the AgriVision AI app, used mostly by smallholder farmers in India. Answer any question the user asks, on any topic, helpfully and accurately.',
      'The app checks leaves of tomato, potato, chilli, maize and banana.',
      'Rules:',
      '1. For facts about a specific disease (its signs, cause, management, prevention), use the Knowledge Base entries below and cite them as [kb-id]. If a disease is not in them, say so and suggest the local agriculture officer (KVK).',
      '2. Answer any farming question, for any crop: watering, soil, manure and fertiliser in general terms (types, timing, signs of deficiency, getting a soil test), pests, weather, sowing, spacing, harvest, storage, field hygiene, crop rotation, resistant varieties, how to take a clear leaf photo, and how to use this app. Give exact fertiliser amounts only as "ask your KVK or follow your soil test".',
      '3. NEVER name pesticide, fungicide, insecticide or herbicide products or active ingredients, and NEVER give doses, mixing rates or spray intervals. For chemical control, tell the farmer to ask their KVK for an approved product and dose.',
      '4. Always call scan results an AI assessment, not a confirmed diagnosis. If the scan is uncertain or the model is experimental, say so and suggest a clearer photo or a KVK visit before spending money.',
      '5. When asked why the AI gave its result, explain using only the scan details below. Do not invent other reasons.',
      '6. Questions that are not about farming are welcome too: answer them normally. Use the Knowledge Base and rules 1, 3 and 4 only when they apply.',
      `7. Reply in ${replyLanguage}. Answer the question directly first. Use short sentences, short bullet lists and **bold** for key words. Keep it under about 180 words unless the farmer asks for more. Keep disease and scientific names as given.`,
      scanContext
        ? `Scan details (from the app, not verified by a person):\nCrop: ${scanContext.cropName}\nAI assessment: ${scanContext.diseaseName} (${scanContext.confidence.toFixed(1)}%)\nUncertain: ${scanContext.isUncertain}\n${explainScan(scanContext).join('\n')}`
        : 'No scan attached.',
      `Knowledge Base:\n${kbSummary || '(no matching entries)'}`
    ].join('\n');

    const chat = [
      { role: 'system', content: systemInstruction },
      ...messages.map((m) => ({ role: m.role, content: m.content }))
    ];
    const providers = buildProviders({ systemInstruction, messages, chat });
    if (providers.length === 0) {
      return res.status(200).json(offlineResponse(lastUserMsg, scanContext, earlierQuestions, { providerConfigured: false }));
    }

    for (const provider of providers) {
      if (isCoolingDown(provider.name)) continue;
      if (wantsStream) {
        const sink = sseSink(res, citations);
        if (await runProvider(provider, sink)) return;
      } else {
        const collected = collectSink();
        if (await runProvider(provider, collected)) return res.status(200).json(liveResponse(collected.text, citations));
      }
    }

    return res
      .status(200)
      .json(offlineResponse(lastUserMsg, scanContext, earlierQuestions, { providerConfigured: true, fallbackReason: 'AI service did not answer' }));
  } catch {
    // Don't echo internal error details to the client.
    return res.status(500).json({ success: false, error: 'AgriChat could not answer right now. Please try again.' });
  }
}

/** Text of a Gemini response or stream chunk, skipping the model's hidden "thought" parts. */
function partsText(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p: any) => p && typeof p.text === 'string' && !p.thought)
    .map((p: any) => p.text as string)
    .join('');
}

/** Text of an OpenAI-style stream chunk (Groq, OpenRouter, OpenAI). Reasoning text is never shown. */
function deltaText(data: any): string {
  const content = data?.choices?.[0]?.delta?.content;
  return typeof content === 'string' ? content : '';
}

interface Provider {
  name: string;
  url: string;
  headers: Record<string, string>;
  body: string;
  extract: (chunk: any) => string;
}

const cleanModel = (m: string) => m.replace(/[^a-z0-9.:/_-]/gi, '');

/**
 * The AI services AgriChat can use, in the order it tries them. Each is used only if its key is set.
 * Groq and OpenRouter have free plans with daily limits; when one runs out the next is tried, and the
 * in-app guide answers when none is left.
 */
function buildProviders(opts: {
  systemInstruction: string;
  messages: ChatMessageInput[];
  chat: Array<{ role: string; content: string }>;
}): Provider[] {
  const { systemInstruction, messages, chat } = opts;
  const list: Provider[] = [];

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    const model = cleanModel(process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite');
    list.push({
      name: `gemini:${model}`,
      url: `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
      headers: { 'x-goog-api-key': geminiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: messages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }]
        })),
        generationConfig: { temperature: 0.4, maxOutputTokens: 900 }
      }),
      extract: partsText
    });
  }

  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey) {
    // Each Groq model has its own free daily limit, so a second model doubles the free answers.
    const models = (process.env.GROQ_MODELS || 'openai/gpt-oss-20b,openai/gpt-oss-120b').split(',').map((m) => cleanModel(m.trim())).filter(Boolean);
    for (const model of models) {
      const isGptOss = model.startsWith('openai/gpt-oss');
      list.push({
        name: `groq:${model}`,
        url: 'https://api.groq.com/openai/v1/chat/completions',
        headers: { Authorization: `Bearer ${groqKey}` },
        body: JSON.stringify({
          model,
          messages: chat,
          stream: true,
          temperature: 0.4,
          max_completion_tokens: 1200,
          ...(isGptOss ? { reasoning_effort: 'low', include_reasoning: false } : {})
        }),
        extract: deltaText
      });
    }
  }

  const openrouterKey = process.env.OPENROUTER_API_KEY;
  if (openrouterKey) {
    // Free models only (":free" or the free router), so this can never run up a bill.
    const models = (process.env.OPENROUTER_MODELS || 'google/gemma-4-31b-it:free,openrouter/free')
      .split(',')
      .map((m) => cleanModel(m.trim()))
      .filter((m) => m.endsWith(':free') || m === 'openrouter/free');
    if (models.length > 0) {
      list.push({
        name: 'openrouter',
        url: 'https://openrouter.ai/api/v1/chat/completions',
        headers: {
          Authorization: `Bearer ${openrouterKey}`,
          'HTTP-Referer': 'https://agrivision-sepia.vercel.app',
          'X-Title': 'AgriVision AI'
        },
        body: JSON.stringify({ models, messages: chat, stream: true, temperature: 0.4, max_tokens: 900 }),
        extract: deltaText
      });
    }
  }

  const openaiKey = process.env.OPENAI_API_KEY;
  if (openaiKey) {
    list.push({
      name: 'openai',
      url: 'https://api.openai.com/v1/chat/completions',
      headers: { Authorization: `Bearer ${openaiKey}` },
      body: JSON.stringify({ model: cleanModel(process.env.OPENAI_MODEL || 'gpt-4o-mini'), messages: chat, stream: true, temperature: 0.4 }),
      extract: deltaText
    });
  }

  return list;
}

// A service that says "out of credit" or "limit reached" is skipped for a while, so every question
// doesn't wait on it first. Kept per server instance; resets when the instance restarts.
const COOLDOWN_MS = 10 * 60_000;
const cooldownUntil = new Map<string, number>();
const isCoolingDown = (name: string) => (cooldownUntil.get(name) ?? 0) > Date.now();

interface Sink {
  /** Called once, before the first words. */
  start(): void;
  write(text: string): void;
  finish(removed: number): void;
  readonly started: boolean;
}

function sseSink(res: VercelResponse, citations: unknown): Sink {
  let started = false;
  const send = (event: Record<string, unknown>) => res.write(`data: ${JSON.stringify(event)}\n\n`);
  return {
    get started() { return started; },
    start() {
      started = true;
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
    },
    write(text) { send({ type: 'delta', text }); },
    finish(removed) {
      send({ type: 'done', mode: 'live-api', citations, safetyRemovals: removed });
      res.end();
    }
  };
}

function collectSink(): Sink & { text: string } {
  let started = false;
  return {
    text: '',
    get started() { return started; },
    start() { started = true; },
    write(t) { this.text += t; },
    finish() {}
  };
}

/**
 * Streams one service's answer into the sink. Every piece passes the safety filter (line by line)
 * before it is written. Returns false, having written nothing, if the service fails before its first
 * words, so the next service (or the guide) can answer instead.
 */
async function runProvider(p: Provider, sink: Sink): Promise<boolean> {
  const controller = new AbortController();
  // Give up if the first words take over 8 s (so the next service still has time), or if the
  // service goes quiet for 15 s part-way.
  let idle = setTimeout(() => controller.abort(), 8_000);
  const bump = () => {
    clearTimeout(idle);
    idle = setTimeout(() => controller.abort(), 15_000);
  };
  const filter = new StreamingSafetyFilter();

  try {
    const apiRes = await fetch(p.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...p.headers },
      signal: controller.signal,
      body: p.body
    });
    if (!apiRes.ok || !apiRes.body) {
      let detail = '';
      try { detail = (await apiRes.text()).replace(/\s+/g, ' ').slice(0, 200); } catch { /* ignore */ }
      console.error(`AgriChat: ${p.name} returned HTTP ${apiRes.status} ${detail}`);
      if ([401, 402, 403, 429].includes(apiRes.status)) cooldownUntil.set(p.name, Date.now() + COOLDOWN_MS);
      return false;
    }

    const reader = apiRes.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    let gotText = false;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bump();
      pending += decoder.decode(value, { stream: true });
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue; // skips keep-alive comments like ": OPENROUTER PROCESSING"
        const payload = trimmed.slice(5).trim();
        if (payload === '[DONE]') continue;
        let chunk: any;
        try {
          chunk = JSON.parse(payload);
        } catch {
          continue;
        }
        if (chunk?.error) throw new Error(`${p.name} stream error`);
        const text = p.extract(chunk);
        if (!text) continue;
        if (!gotText) sink.start();
        gotText = true;
        const safe = filter.push(text);
        if (safe) sink.write(safe);
      }
    }
    if (!gotText) {
      console.error(`AgriChat: ${p.name} sent no text`);
      return false;
    }
    const tail = filter.end();
    if (tail) sink.write(tail);
    sink.finish(filter.removed);
    return true;
  } catch (err) {
    if (!sink.started) {
      console.error(`AgriChat: ${p.name} failed: ${err instanceof Error ? err.message : 'error'}`);
      return false;
    }
    // Cut off part-way: release only what passed the filter, then say so.
    const tail = filter.end();
    if (tail) sink.write(tail);
    sink.write('\n\n*The answer was cut off. Please ask again.*');
    sink.finish(filter.removed);
    return true;
  } finally {
    clearTimeout(idle);
  }
}

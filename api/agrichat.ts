import type { VercelRequest, VercelResponse } from '@vercel/node';
import { retrieveCuratedKnowledge, type AgriChatScanContext } from '../src/services/agrichat/knowledgeBase.ts';
import { buildGroundedReply, explainScan } from '../src/services/agrichat/offlineReply.ts';
import { filterUnsafeAdvice } from '../src/services/agrichat/safetyFilter.ts';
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

const ALLOWED_CROPS = new Set(['tomato', 'potato', 'maize', 'rice', 'banana', 'chilli']);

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

function offlineResponse(lastUserMsg: string, scanContext: AgriChatScanContext | null, extra: Record<string, unknown> = {}) {
  const offline = buildGroundedReply(lastUserMsg, scanContext);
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

    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content || '';

    if (!lastUserMsg) {
      return res.status(400).json({
        success: false,
        error: 'Message must be between 1 and 1200 characters and cannot contain raw image data.'
      });
    }

    const scanContext = sanitizeScanContext(body.scanContext);
    const replyLanguage = languageName(body.locale);
    const { entries, citations } = retrieveCuratedKnowledge(lastUserMsg, scanContext, 3);

    const geminiKey = process.env.GEMINI_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;

    if (!geminiKey && !openaiKey) {
      return res.status(200).json(offlineResponse(lastUserMsg, scanContext, { providerConfigured: false }));
    }

    const kbSummary = entries
      .map(
        (e) =>
          `[${e.id}] ${e.name} (${e.scientificName}): ${e.description} | Symptoms: ${e.commonSymptoms.join('; ')} | Management: ${e.generalManagement.join('; ')} | Prevention: ${e.preventativeMeasures.join('; ')}`
      )
      .join('\n\n');

    const systemInstruction = [
      'You are AgriChat, a helper for smallholder farmers in India inside the AgriVision AI app.',
      'Rules:',
      '1. Use ONLY the Knowledge Base entries below for disease facts and advice, and cite them as [kb-id]. If the answer is not in them, say you do not know and suggest the local agriculture officer (KVK).',
      '2. NEVER name pesticide, fungicide, insecticide or herbicide products or active ingredients, and NEVER give doses, mixing rates or spray intervals. For chemical control, tell the farmer to ask their KVK for an approved product and dose.',
      '3. Always call scan results an AI assessment, not a confirmed diagnosis.',
      '4. If the scan is uncertain or the model is experimental, say so clearly and suggest a clearer photo or a KVK visit before spending money on treatment.',
      '5. When asked why the AI gave its result, explain using only the scan details below (top guesses and percentages, flags). Do not invent other reasons.',
      `6. Reply in ${replyLanguage}, in short, simple sentences a farmer can follow. Keep disease and scientific names as given.`,
      scanContext
        ? `Scan details (from the app, not verified by a person):\nCrop: ${scanContext.cropName}\nAI assessment: ${scanContext.diseaseName} (${scanContext.confidence.toFixed(1)}%)\nUncertain: ${scanContext.isUncertain}\n${explainScan(scanContext).join('\n')}`
        : 'No scan attached.',
      `Knowledge Base:\n${kbSummary || '(no matching entries)'}`
    ].join('\n');

    if (geminiKey) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        const apiRes = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': geminiKey
            },
            signal: controller.signal,
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemInstruction }] },
              contents: messages.map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: m.content }]
              }))
            })
          }
        );

        if (apiRes.ok) {
          const data = (await apiRes.json()) as any;
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (typeof text === 'string' && text.trim()) {
            return res.status(200).json(liveResponse(text, citations));
          }
        } else if (!openaiKey) {
          return res.status(200).json(
            offlineResponse(lastUserMsg, scanContext, { providerConfigured: true, fallbackReason: `Upstream provider HTTP ${apiRes.status}` })
          );
        }
      } catch {
        // timeout or network error: fall through to the next provider / offline answer
      } finally {
        clearTimeout(timeout);
      }
    }

    if (openaiKey) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        const apiRes = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${openaiKey}`
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [
              { role: 'system', content: systemInstruction },
              ...messages.map((m) => ({ role: m.role, content: m.content }))
            ],
            temperature: 0.3
          })
        });

        if (apiRes.ok) {
          const data = (await apiRes.json()) as any;
          const text = data?.choices?.[0]?.message?.content;
          if (typeof text === 'string' && text.trim()) {
            return res.status(200).json(liveResponse(text, citations));
          }
        }
      } catch {
        // fall through to offline answer
      } finally {
        clearTimeout(timeout);
      }
    }

    return res.status(200).json(offlineResponse(lastUserMsg, scanContext, { providerConfigured: true }));
  } catch {
    // Don't echo internal error details to the client.
    return res.status(500).json({ success: false, error: 'AgriChat could not answer right now. Please try again.' });
  }
}

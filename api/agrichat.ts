import type { VercelRequest, VercelResponse } from '@vercel/node';
import { retrieveCuratedKnowledge, type AgriChatScanContext } from '../src/services/agrichat/knowledgeBase.ts';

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
  return val.replace(/[\r\n\t\u0000-\u001f]/g, ' ').trim().slice(0, maxLen);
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

function buildOfflineGroundedReply(
  query: string,
  scanContext: AgriChatScanContext | null
): { reply: string; citations: ReturnType<typeof retrieveCuratedKnowledge>['citations'] } {
  const { entries, citations } = retrieveCuratedKnowledge(query, scanContext, 2);
  const lines: string[] = [];

  lines.push(
    '**Offline Knowledge-Base Mode** *(Live LLM API credentials are not configured on the server; this response is retrieved directly from the curated AgriVision AI knowledge base.)*'
  );

  if (scanContext) {
    lines.push(
      `\n**Attached Scan Context:** ${scanContext.cropName} — AI assessment: **${scanContext.diseaseName}** (${scanContext.confidence.toFixed(1)}% confidence${scanContext.isUncertain ? ', flagged **Uncertain**' : ''}). Remember: this is an AI assessment, not a confirmed diagnosis.`
    );
    if (scanContext.isUncertain) {
      lines.push(
        `\n**Uncertainty & Escalation Notice:** Because this scan is flagged as uncertain${scanContext.secondCandidateName ? ` (close runner-up: ${scanContext.secondCandidateName})` : ''}, please capture a sharper, well-lit photo of a single leaf or consult a local agricultural extension officer before taking treatment action.`
      );
    }
  }

  if (entries.length === 0) {
    lines.push(
      '\nNo specific disease entry matched your question. Try naming the crop (Tomato, Potato, or Chilli) and visible symptoms (e.g., yellow halo spots, white powdery coating, leaf curling, or dark water-soaked lesions), or attach your latest scan.'
    );
  } else {
    const primary = entries[0];
    lines.push(`\n**${primary.name}** (*${primary.scientificName}*)`);
    lines.push(primary.description);

    if (primary.commonSymptoms.length > 0) {
      lines.push(`\n**Key Symptoms to Check:**\n- ${primary.commonSymptoms.slice(0, 3).join('\n- ')}`);
    }
    if (primary.generalManagement.length > 0) {
      lines.push(`\n**General Management Guidance:**\n- ${primary.generalManagement.slice(0, 3).join('\n- ')}`);
    }
    if (primary.preventativeMeasures.length > 0) {
      lines.push(`\n**Preventative Measures:**\n- ${primary.preventativeMeasures.slice(0, 2).join('\n- ')}`);
    }
  }

  lines.push(
    '\n*Safety Note: AgriVision AI does not prescribe chemical dosages or confirm diagnoses. Consult a certified agronomist or local agricultural extension office for region-specific treatment approvals.*'
  );

  return { reply: lines.join('\n'), citations };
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

    // Sanitize scanContext: strictly exclude any raw image data URLs or PII
    const rawCtx = body.scanContext;
    const rawCropId = rawCtx && typeof rawCtx.cropId === 'string' ? rawCtx.cropId : 'tomato';
    const scanContext: AgriChatScanContext | null =
      rawCtx && typeof rawCtx === 'object' && typeof rawCtx.diseaseId === 'string'
        ? {
            cropId: (ALLOWED_CROPS.has(rawCropId) ? rawCropId : 'tomato') as AgriChatScanContext['cropId'],
            cropName: sanitizeShortText(rawCtx.cropName, 80),
            diseaseId: sanitizeShortText(rawCtx.diseaseId, 80),
            diseaseName: sanitizeShortText(rawCtx.diseaseName, 120),
            scientificName: rawCtx.scientificName ? sanitizeShortText(rawCtx.scientificName, 120) : undefined,
            confidence: Math.min(100, Math.max(0, Number(rawCtx.confidence) || 0)),
            confidenceLevel: sanitizeShortText(rawCtx.confidenceLevel || 'Moderate', 40),
            isUncertain: Boolean(rawCtx.isUncertain),
            topMargin: typeof rawCtx.topMargin === 'number' ? Math.min(100, Math.max(0, rawCtx.topMargin)) : undefined,
            secondCandidateName: rawCtx.secondCandidateName ? sanitizeShortText(rawCtx.secondCandidateName, 120) : undefined
          }
        : null;

    const { entries, citations } = retrieveCuratedKnowledge(lastUserMsg, scanContext, 3);

    const geminiKey = process.env.GEMINI_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;

    if (!geminiKey && !openaiKey) {
      const offline = buildOfflineGroundedReply(lastUserMsg, scanContext);
      return res.status(200).json({
        success: true,
        mode: 'offline-kb',
        reply: offline.reply,
        citations: offline.citations,
        providerConfigured: false
      });
    }

    const kbSummary = entries
      .map(
        (e) =>
          `[${e.id}] ${e.name} (${e.scientificName}): ${e.description} | Symptoms: ${e.commonSymptoms.join('; ')} | Management: ${e.generalManagement.join('; ')} | Prevention: ${e.preventativeMeasures.join('; ')}`
      )
      .join('\n\n');

    const systemInstruction = [
      'You are AgriChat AI, an agricultural decision-support assistant for AgriVision AI.',
      'Rules:',
      '1. Base pathology guidance strictly on the provided curated Knowledge Base entries and cite them as [kb-id].',
      '2. NEVER fabricate chemical dosages, banned pesticides, or definitive diagnoses.',
      '3. Always frame scan results as AI assessments, not confirmed diagnoses.',
      '4. If scanContext.isUncertain is true, explicitly warn the user about uncertainty and recommend retaking a clear photo or consulting an agricultural extension officer.',
      scanContext
        ? `Current Scan Context: Crop=${scanContext.cropName}, Assessment=${scanContext.diseaseName}, Confidence=${scanContext.confidence.toFixed(1)}%, Uncertain=${scanContext.isUncertain}.`
        : 'No scan attached.',
      `Curated Knowledge Base:\n${kbSummary}`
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

        if (!apiRes.ok) {
          const offline = buildOfflineGroundedReply(lastUserMsg, scanContext);
          return res.status(200).json({
            success: true,
            mode: 'offline-kb',
            reply: offline.reply,
            citations: offline.citations,
            providerConfigured: true,
            fallbackReason: `Upstream provider HTTP ${apiRes.status}`
          });
        }

        const data = (await apiRes.json()) as any;
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          return res.status(200).json({
            success: true,
            mode: 'live-api',
            reply: text,
            citations,
            providerConfigured: true
          });
        }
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
          if (text) {
            return res.status(200).json({
              success: true,
              mode: 'live-api',
              reply: text,
              citations,
              providerConfigured: true
            });
          }
        }
      } finally {
        clearTimeout(timeout);
      }
    }

    const offline = buildOfflineGroundedReply(lastUserMsg, scanContext);
    return res.status(200).json({
      success: true,
      mode: 'offline-kb',
      reply: offline.reply,
      citations: offline.citations,
      providerConfigured: Boolean(geminiKey || openaiKey)
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Internal server error in AgriChat endpoint.'
    });
  }
}

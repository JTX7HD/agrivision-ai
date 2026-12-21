/**
 * AgriChat server tests with a fake Gemini (no key, no network): streaming answers are safety-filtered
 * even when a product name or dose is split across chunks, and the guide answers comparisons,
 * crop questions and follow-ups.  Run:  npx tsx scripts/test_agrichat_stream.ts
 */
import assert from 'node:assert/strict';
import handler from '../api/agrichat';
import { buildGroundedReply } from '../src/services/agrichat/offlineReply';
import { containsUnsafeAdvice, StreamingSafetyFilter, SAFETY_REMOVAL_NOTICE } from '../src/services/agrichat/safetyFilter';

let passed = 0;
async function test(name: string, fn: () => Promise<void> | void) {
  await fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

function sse(chunks: string[]): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const t of chunks) {
        c.enqueue(enc.encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] })}\r\n\r\n`));
      }
      c.close();
    },
  });
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

function mockRes() {
  const out = { status: 200, headers: {} as Record<string, string>, written: '', json: null as any, ended: false };
  const res: any = {
    set statusCode(v: number) { out.status = v; },
    setHeader: (k: string, v: string) => { out.headers[k.toLowerCase()] = v; },
    write: (s: string) => { out.written += s; return true; },
    end: () => { out.ended = true; },
    status: (c: number) => { out.status = c; return res; },
    json: (d: unknown) => { out.json = d; out.ended = true; return res; },
  };
  return { res, out };
}

let ipCounter = 0;
async function ask(body: Record<string, unknown>) {
  const { res, out } = mockRes();
  ipCounter += 1;
  await handler({ method: 'POST', headers: { 'x-forwarded-for': `10.0.0.${ipCounter}` }, body } as any, res);
  return out;
}

function streamedText(written: string): { text: string; done: any } {
  let text = '';
  let done: any = null;
  for (const ev of written.split('\n\n')) {
    if (!ev.startsWith('data:')) continue;
    const d = JSON.parse(ev.slice(5));
    if (d.type === 'delta') text += d.text;
    if (d.type === 'done') done = d;
  }
  return { text, done };
}

const realFetch = globalThis.fetch;

console.log('Streaming safety filter');
await test('a product name split across chunks never gets out', () => {
  const f = new StreamingSafetyFilter();
  let out = f.push('Remove the worst leaves.\n- Spray manco');
  out += f.push('zeb every week. Keep leaves dry.\n- Water at the base');
  out += f.end();
  assert.ok(!/mancozeb/i.test(out));
  assert.ok(out.includes('Keep leaves dry.'));
  assert.ok(out.includes('Water at the base'));
  assert.ok(out.includes(SAFETY_REMOVAL_NOTICE));
});

console.log('Server, with a fake Gemini');
process.env.GEMINI_API_KEY = 'test-key';
delete process.env.OPENAI_API_KEY;

await test('streams a filtered answer and asks Gemini for a current model', async () => {
  let calledUrl = '';
  globalThis.fetch = (async (url: string) => {
    calledUrl = String(url);
    return sse(['**Late blight** spreads fast in wet weather.\n- Mix 2 ', 'g per litre and spray.\n- Remove infected plants.', '\nAsk your KVK.']);
  }) as any;
  const out = await ask({ messages: [{ role: 'user', content: 'late blight what to do' }], stream: true });
  const { text, done } = streamedText(out.written);
  assert.match(calledUrl, /models\/gemini-3\.5-flash-lite:streamGenerateContent\?alt=sse$/);
  assert.equal(out.headers['content-type'], 'text/event-stream; charset=utf-8');
  assert.ok(text.includes('spreads fast'));
  assert.ok(text.includes('Remove infected plants.'));
  assert.equal(containsUnsafeAdvice(text.replace(SAFETY_REMOVAL_NOTICE, '')), false);
  assert.equal(done.mode, 'live-api');
  assert.equal(done.safetyRemovals, 1);
  assert.ok(done.citations.some((c: any) => c.id === 'tomato-late-blight'));
});

await test('GEMINI_MODEL picks the model', async () => {
  process.env.GEMINI_MODEL = 'gemini-3.8-flash';
  let calledUrl = '';
  globalThis.fetch = (async (url: string) => { calledUrl = String(url); return sse(['Hello.']); }) as any;
  await ask({ messages: [{ role: 'user', content: 'hi' }], stream: true });
  assert.match(calledUrl, /models\/gemini-3\.8-flash:/);
  delete process.env.GEMINI_MODEL;
});

await test('Gemini failing before any words falls back to the guide as JSON', async () => {
  globalThis.fetch = (async () => new Response('nope', { status: 404 })) as any;
  const out = await ask({ messages: [{ role: 'user', content: 'what does early blight look like' }], stream: true });
  assert.equal(out.written, '');
  assert.equal(out.json.mode, 'offline-kb');
  assert.ok(out.json.reply.includes('Early Blight'));
});

await test('guide answers and leading assistant turns are not sent to the AI', async () => {
  let sent: any = null;
  globalThis.fetch = (async (_u: string, init: any) => { sent = JSON.parse(init.body); return sse(['Ok.']); }) as any;
  await ask({
    messages: [
      { role: 'assistant', content: 'Welcome' },
      { role: 'user', content: 'early blight?' },
      { role: 'user', content: 'how do I prevent it?' },
    ],
    stream: true,
  });
  assert.equal(sent.contents[0].role, 'user');
  assert.ok(sent.systemInstruction.parts[0].text.includes('tomato-early-blight'), 'follow-up still finds the disease');
});

function openaiSse(chunks: string[], extra: string[] = []): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const e of extra) c.enqueue(enc.encode(e));
      for (const t of chunks) {
        c.enqueue(enc.encode(`data: ${JSON.stringify({ choices: [{ delta: { reasoning: 'thinking about mancozeb', content: t } }] })}\n\n`));
      }
      c.enqueue(enc.encode('data: [DONE]\n\n'));
      c.close();
    },
  });
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

console.log('Free services: Groq and OpenRouter');
process.env.GROQ_API_KEY = 'gsk-test';
process.env.OPENROUTER_API_KEY = 'or-test';

await test('Gemini out of credit (402): Groq answers, and Gemini is skipped next time', async () => {
  const calls: string[] = [];
  globalThis.fetch = (async (url: string, init: any) => {
    calls.push(String(url));
    if (String(url).includes('googleapis')) return new Response('{"error":"payment required"}', { status: 402 });
    const sent = JSON.parse(init.body);
    assert.equal(sent.model, 'openai/gpt-oss-20b');
    assert.equal(sent.reasoning_effort, 'low');
    assert.equal(sent.messages[0].role, 'system');
    return openaiSse(['Keep leaves dry.\n', '- Remove spotted leaves.']);
  }) as any;
  const out = await ask({ messages: [{ role: 'user', content: 'early blight?' }], stream: true });
  const { text, done } = streamedText(out.written);
  assert.ok(text.includes('Keep leaves dry.') && text.includes('Remove spotted leaves.'));
  assert.ok(!/mancozeb|thinking/.test(out.written), 'hidden reasoning is never sent');
  assert.equal(done.mode, 'live-api');
  assert.equal(calls.filter((u) => u.includes('googleapis')).length, 1);
  calls.length = 0;
  await ask({ messages: [{ role: 'user', content: 'late blight?' }], stream: true });
  assert.equal(calls.filter((u) => u.includes('googleapis')).length, 0, 'Gemini skipped while cooling down');
});

await test('Groq limit reached on both models: OpenRouter answers with free models only', async () => {
  const calls: string[] = [];
  globalThis.fetch = (async (url: string, init: any) => {
    calls.push(String(url));
    if (String(url).includes('groq')) return new Response('{"error":"rate limit"}', { status: 429 });
    const sent = JSON.parse(init.body);
    assert.ok(sent.models.every((m: string) => m.endsWith(':free') || m === 'openrouter/free'));
    return openaiSse(['Hello from a free model.'], [': OPENROUTER PROCESSING\n\n']);
  }) as any;
  const out = await ask({ messages: [{ role: 'user', content: 'hello' }], stream: true });
  const { text } = streamedText(out.written);
  assert.equal(text, 'Hello from a free model.');
  assert.equal(calls.filter((u) => u.includes('groq')).length, 2, 'both Groq models tried once');
});

await test('a paid OpenRouter model in the settings is ignored', async () => {
  process.env.OPENROUTER_MODELS = 'openai/gpt-6-astra,google/gemma-4-31b-it:free';
  let sent: any = null;
  globalThis.fetch = (async (url: string, init: any) => {
    if (!String(url).includes('openrouter')) return new Response('', { status: 429 });
    sent = JSON.parse(init.body);
    return openaiSse(['Ok.']);
  }) as any;
  await ask({ messages: [{ role: 'user', content: 'hi there' }], stream: true });
  assert.deepEqual(sent.models, ['google/gemma-4-31b-it:free']);
  delete process.env.OPENROUTER_MODELS;
});

await test('every service failing: the guide answers', async () => {
  globalThis.fetch = (async () => new Response('', { status: 500 })) as any;
  const out = await ask({ messages: [{ role: 'user', content: 'what does early blight look like' }], stream: true });
  assert.equal(out.json.mode, 'offline-kb');
});

globalThis.fetch = realFetch;
delete process.env.GEMINI_API_KEY;
delete process.env.GROQ_API_KEY;
delete process.env.OPENROUTER_API_KEY;

await test('no key: the guide answers', async () => {
  const out = await ask({ messages: [{ role: 'user', content: 'hello' }] });
  assert.equal(out.json.mode, 'offline-kb');
  assert.equal(out.json.providerConfigured, false);
});

console.log('Guide answers');
await test('compares two named diseases side by side', () => {
  const { reply, citations } = buildGroundedReply('How do I tell early blight from late blight on tomato?', null);
  assert.ok(reply.includes('Signs of Tomato Early Blight'));
  assert.ok(reply.includes('Signs of Tomato Late Blight'));
  assert.equal(citations.length, 2);
});
await test('lists a crop\'s diseases', () => {
  const { reply } = buildGroundedReply('What diseases affect banana?', null);
  assert.ok(reply.includes('Banana Black Sigatoka'));
  assert.ok(reply.includes('Fusarium'));
});
await test('a follow-up uses the disease from the earlier question', () => {
  const { reply } = buildGroundedReply('how do I prevent it?', null, ['what is black sigatoka']);
  assert.ok(reply.includes('Banana Black Sigatoka'));
  assert.ok(reply.includes('**Prevention:**'));
  assert.ok(!reply.includes('**Check for these signs:**'));
});
await test('a follow-up to a comparison covers both diseases', () => {
  const { reply, citations } = buildGroundedReply('how do I prevent it?', null, ['early blight vs late blight on tomato']);
  assert.equal(citations.length, 2);
  assert.ok(reply.includes('Tomato Early Blight') && reply.includes('Tomato Late Blight'));
});
await test('photo tips', () => {
  assert.ok(buildGroundedReply('how do I take a good leaf photo?', null).reply.includes('one leaf'));
});
await test('greeting', () => {
  assert.ok(buildGroundedReply('hi', null).reply.includes('tomato, potato, chilli, maize and banana'));
});
await test('no guide answer names a product or dose', () => {
  for (const q of ['late blight treatment', 'chilli leaf curl what to do', 'maize rust prevention', 'banana wilt control']) {
    assert.equal(containsUnsafeAdvice(buildGroundedReply(q, null).reply), false, q);
  }
});

console.log(`\nAll ${passed} AgriChat stream and guide tests passed.`);

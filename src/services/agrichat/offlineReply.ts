import { DISEASES_KNOWLEDGE_BASE } from '../../data/diseasesData.ts';
import type { CropId, DiseaseKnowledge } from '../../models/types.ts';
import {
  detectCrop,
  namedDiseases,
  retrieveCuratedKnowledge,
  type AgriChatCitation,
  type AgriChatScanContext
} from './knowledgeBase.ts';

/**
 * Builds the knowledge-base answer used when no live AI is connected (and as the fallback when it fails).
 * Shared by the server (api/agrichat.ts) and the in-app fallback so both always say the same thing.
 * Every sentence here is either fixed safety wording, a number from the actual scan, or text from the
 * curated knowledge base — nothing is generated.
 */
export function explainScan(ctx: AgriChatScanContext): string[] {
  const lines: string[] = [];
  const pct = (n: number) => `${n.toFixed(1)}%`;

  if (ctx.topCandidates && ctx.topCandidates.length > 0) {
    lines.push(`- Top guesses: ${ctx.topCandidates.map((c) => `${c.name} ${pct(c.probability)}`).join(', ')}`);
  } else {
    lines.push(`- Top guess: ${ctx.diseaseName} ${pct(ctx.confidence)}`);
  }
  if (ctx.isWeakConfidence) {
    lines.push('- The top score is low, so the AI is not sure about this result.');
  }
  if (ctx.isAmbiguous && ctx.topMargin !== undefined) {
    lines.push(
      `- The top two guesses are close (only ${ctx.topMargin.toFixed(1)} points apart), so it could be either.`
    );
  }
  if (ctx.modelStatus === 'experimental') {
    const crop = ctx.cropName.split(' (')[0].toLowerCase();
    lines.push(
      crop === 'banana'
        ? '- The banana model was tested only on photos from Tanzania and knows only Black Sigatoka, Fusarium wilt and healthy leaves, so treat this as a first guess.'
        : `- The ${crop} model is still being tested and has made frequent mistakes, sometimes with high confidence.`
    );
  }
  lines.push(
    '- The AI only sees the colours and patterns in this one photo. It cannot see the underside of leaves, the roots, or the rest of your field.'
  );
  return lines;
}

const CROP_LABEL: Record<CropId, string> = {
  tomato: 'Tomato', potato: 'Potato', chilli: 'Chilli', maize: 'Maize', banana: 'Banana'
};

const SAFETY_LINE =
  '*This is not a confirmed diagnosis or a chemical prescription. Ask your local agriculture officer (KVK) before using any product.*';

const bullets = (items: string[]) => items.map((item) => `- ${item}`).join('\n');

function citationFor(e: DiseaseKnowledge): AgriChatCitation {
  return {
    id: e.id,
    title: e.name,
    scientificName: e.scientificName,
    cropId: e.cropId,
    source: e.sources && e.sources.length > 0
      ? e.sources.map((src) => `${src.publisher}: ${src.title}`).join('; ')
      : 'AgriVision guide (source check pending)'
  };
}

type Intent = 'symptoms' | 'manage' | 'prevent' | 'all';

function detectIntent(q: string): Intent {
  if (/\b(prevent|prevention|avoid|stop it (from )?coming|next season|protect)\b/i.test(q)) return 'prevent';
  if (/\b(treat|treatment|control|manage|cure|fix|get rid|what (should|can|do) i do|remedy|spray)\b/i.test(q)) return 'manage';
  if (/\b(symptom|sign|look like|looks like|identify|recogni[sz]e|spot it|check for|verify)\b/i.test(q)) return 'symptoms';
  return 'all';
}

function diseaseSection(e: DiseaseKnowledge, intent: Intent): string {
  const parts = [`**${e.name}** (*${e.scientificName}*)\n${e.description}`];
  if ((intent === 'all' || intent === 'symptoms') && e.commonSymptoms.length > 0)
    parts.push(`**Check for these signs:**\n${bullets(e.commonSymptoms.slice(0, intent === 'symptoms' ? 5 : 3))}`);
  if ((intent === 'all' || intent === 'manage') && e.generalManagement.length > 0)
    parts.push(`**What to do:**\n${bullets(e.generalManagement.slice(0, intent === 'manage' ? 5 : 3))}`);
  if ((intent === 'all' || intent === 'prevent') && e.preventativeMeasures.length > 0)
    parts.push(`**Prevention:**\n${bullets(e.preventativeMeasures.slice(0, intent === 'prevent' ? 5 : 2))}`);
  return parts.join('\n\n');
}

const PHOTO_TIPS = [
  'Photograph **one leaf** so it fills most of the picture.',
  'Use daylight, but avoid harsh direct sun and deep shadow.',
  'Hold the phone steady and tap the leaf on screen to focus.',
  'Pick a leaf that shows the problem clearly, not a dead or dried one.',
  'If unsure, take two photos: the top and the underside of the leaf.',
];

/**
 * Builds the knowledge-base answer used when no live AI is connected (and as the fallback when it fails).
 * `history` is the farmer's earlier questions (oldest first), so a follow-up like "how do I prevent it?"
 * still finds the disease they were talking about.
 */
export function buildGroundedReply(
  query: string,
  scanContext: AgriChatScanContext | null,
  history: string[] = []
): { reply: string; citations: AgriChatCitation[] } {
  const q = query.trim();
  const parts: string[] = [];
  const done = (citations: AgriChatCitation[] = []) => ({ reply: parts.join('\n\n'), citations });

  // Greetings and "what can you do"
  if (/^(hi|hello|hey|namaste|namaskar|good (morning|afternoon|evening))\b[\s!.?]*$/i.test(q) || /\b(what can you do|help me|who are you)\b/i.test(q)) {
    parts.push(
      'Hello! I can help with leaf diseases of **tomato, potato, chilli, maize and banana**.',
      `Try asking:\n${bullets([
        'What does early blight look like?',
        'Early blight vs late blight: how do I tell them apart?',
        'What diseases affect banana?',
        'How do I take a good leaf photo?',
        scanContext ? `What should I do about ${scanContext.diseaseName}?` : 'How do I prevent leaf curl in chilli?',
      ])}`
    );
    return done();
  }

  const askedCrop = detectCrop(q);
  const named = namedDiseases(q, askedCrop ?? scanContext?.cropId);
  const intent = detectIntent(q);

  // Photo tips
  if (/\b(photo|picture|pic|camera|image|snap)\b/i.test(q) && named.length === 0) {
    parts.push(`**How to take a leaf photo the app can read:**\n${bullets(PHOTO_TIPS)}`);
    return done();
  }

  // Two diseases named: compare them side by side
  if (named.length >= 2) {
    const [a, b] = named;
    parts.push(`**${a.name}** vs **${b.name}**`);
    parts.push(`**Signs of ${a.name}:**\n${bullets(a.commonSymptoms.slice(0, 4))}`);
    parts.push(`**Signs of ${b.name}:**\n${bullets(b.commonSymptoms.slice(0, 4))}`);
    parts.push(
      `**Quick check:** compare the spots on your leaf with both lists. If you still can't tell, scan the leaf in the app, or show it to your local agriculture officer (KVK) before buying anything.`
    );
    parts.push(SAFETY_LINE);
    return done([citationFor(a), citationFor(b)]);
  }

  // A crop named with no disease: list its diseases
  if (askedCrop && named.length === 0 && /\b(disease|diseases|problem|problems|common|list|which|what|affect|attack|get)\b/i.test(q)) {
    const list = Object.values(DISEASES_KNOWLEDGE_BASE).filter(
      (e) => e.cropId === askedCrop && !/-(healthy|others)$/.test(e.id) && !e.id.startsWith('pepper-')
    );
    if (list.length > 0) {
      parts.push(
        `**${CROP_LABEL[askedCrop]} leaf problems in the AgriVision guide:**\n${list
          .map((e) => `- **${e.name}**: ${e.description.split(/(?<=\.)\s/)[0]}`)
          .join('\n')}`
      );
      parts.push('Ask about any of these by name to see its signs, what to do and how to prevent it.');
      return done();
    }
  }

  // Which disease(s): named in the question, else in an earlier question ("how do I prevent it?"),
  // else the attached scan / best match in the guide.
  let topic: DiseaseKnowledge[] = named.slice(0, 1);
  if (topic.length === 0 && history.length > 0 && !askedCrop) {
    for (const earlier of [...history].reverse()) {
      const found = namedDiseases(earlier, scanContext?.cropId);
      if (found.length > 0) { topic = found.slice(0, 2); break; }
    }
  }
  let citations: AgriChatCitation[];
  if (topic.length > 0) {
    citations = topic.map(citationFor);
  } else {
    const retrieved = retrieveCuratedKnowledge(q, scanContext, 2);
    topic = retrieved.entries.slice(0, 1);
    citations = retrieved.citations.slice(0, 1);
  }

  // The scan, when the answer is about it
  const asksAboutScan = /\b(why|sure|confiden|accura|correct|right|wrong|trust|result|scan)\b/i.test(q);
  if (scanContext && (asksAboutScan || topic.some((e) => e.id === scanContext.diseaseId))) {
    parts.push(
      `**Your scan:** ${scanContext.cropName}, AI assessment **${scanContext.diseaseName}** (${scanContext.confidence.toFixed(1)}%${scanContext.isUncertain ? ', uncertain' : ''}). This is not a confirmed diagnosis.`
    );
    if (asksAboutScan) parts.push(`**Why the AI said this:**\n${explainScan(scanContext).join('\n')}`);
    if (scanContext.isUncertain) {
      parts.push(
        `**Before you act:** take a sharper photo of a single leaf in daylight${scanContext.secondCandidateName ? `, and compare the signs below with ${scanContext.secondCandidateName}` : ''}, or show the plant to your local agriculture officer (KVK).`
      );
    }
  }

  if (topic.length === 0) {
    parts.push(
      'I could not find that in the AgriVision guide. Name the crop (tomato, potato, chilli, maize or banana) and what you see on the leaf, for example spots, white powder, curling or yellowing. Or scan the leaf first and ask about the result.'
    );
    return done([]);
  }

  for (const e of topic) parts.push(diseaseSection(e, intent));
  parts.push(SAFETY_LINE);
  return done(citations);
}

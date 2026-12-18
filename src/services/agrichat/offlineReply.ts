import { retrieveCuratedKnowledge, type AgriChatCitation, type AgriChatScanContext } from './knowledgeBase.ts';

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

export function buildGroundedReply(
  query: string,
  scanContext: AgriChatScanContext | null
): { reply: string; citations: AgriChatCitation[] } {
  const { entries, citations } = retrieveCuratedKnowledge(query, scanContext, 2);
  const parts: string[] = ['*Answer from the AgriVision guide (live AI is not connected).*'];

  if (scanContext) {
    parts.push(
      `**Your scan:** ${scanContext.cropName}, AI assessment **${scanContext.diseaseName}** (${scanContext.confidence.toFixed(1)}% confidence${scanContext.isUncertain ? ', uncertain' : ''}). This is not a confirmed diagnosis.`
    );
    parts.push(`**Why the AI said this:**\n${explainScan(scanContext).join('\n')}`);
    if (scanContext.isUncertain) {
      parts.push(
        `**Before you act:** take a sharper photo of a single leaf in daylight${scanContext.secondCandidateName ? `, and compare the signs below with ${scanContext.secondCandidateName}` : ''}, or show the plant to your local agriculture officer (KVK).`
      );
    }
  }

  if (entries.length === 0) {
    parts.push(
      'I could not find a matching entry in the guide. Name the crop (Tomato, Potato, Chilli, Maize or Banana) and what you see on the leaf (for example spots, white powder, curling or yellowing), or attach your latest scan.'
    );
  } else {
    const e = entries[0];
    const bullets = (items: string[]) => items.map((item) => `- ${item}`).join('\n');
    parts.push(`**${e.name}** (*${e.scientificName}*)\n${e.description}`);
    if (e.commonSymptoms.length > 0) parts.push(`**Check for these signs:**\n${bullets(e.commonSymptoms.slice(0, 3))}`);
    if (e.generalManagement.length > 0) parts.push(`**What to do:**\n${bullets(e.generalManagement.slice(0, 3))}`);
    if (e.preventativeMeasures.length > 0) parts.push(`**Prevention:**\n${bullets(e.preventativeMeasures.slice(0, 2))}`);
  }

  parts.push(
    '*Safety: this is not a confirmed diagnosis or a chemical prescription. Ask your local agriculture officer (KVK) before using any product.*'
  );
  return { reply: parts.join('\n\n'), citations };
}

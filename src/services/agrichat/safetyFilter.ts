/**
 * Safety filter for chatbot answers.
 *
 * AgriVision does not recommend specific pesticide products or doses: none of them are backed by a
 * cited, locally approved source in our knowledge base, and a wrong product or dose can harm the farmer,
 * the crop, buyers and the soil. Instructions to the AI model are not enough on their own, so every
 * answer is checked here and any sentence that names an active ingredient or gives a dose is removed.
 *
 * Known limits (see tests in scripts/test_agrichat_safety.ts):
 *  - Product names are matched in English/Latin script only. Doses are also caught in Hindi
 *    (Devanagari) units, but other Indian scripts are not yet covered.
 *  - It is a block-list: an ingredient missing from the list would get through.
 */

/** Active ingredients commonly sold in India for fungal, bacterial and pest control, plus herbicides. */
const ACTIVE_INGREDIENTS = [
  'mancozeb', 'carbendazim', 'chlorothalonil', 'copper oxychloride', 'copper hydroxide', 'copper sulphate',
  'copper sulfate', 'bordeaux', 'azoxystrobin', 'difenoconazole', 'propiconazole', 'hexaconazole',
  'tebuconazole', 'myclobutanil', 'metalaxyl', 'mefenoxam', 'cymoxanil', 'dimethomorph', 'fluopicolide',
  'famoxadone', 'pyraclostrobin', 'kresoxim', 'trifloxystrobin', 'propineb', 'zineb', 'ziram', 'thiram',
  'captan', 'iprodione', 'thiophanate', 'validamycin', 'streptocycline', 'streptomycin', 'kasugamycin',
  'imidacloprid', 'acetamiprid', 'thiamethoxam', 'clothianidin', 'dinotefuran', 'fipronil', 'chlorpyrifos',
  'monocrotophos', 'profenofos', 'quinalphos', 'dimethoate', 'acephate', 'malathion', 'cypermethrin',
  'deltamethrin', 'lambda-cyhalothrin', 'lambda cyhalothrin', 'cyhalothrin', 'emamectin', 'spinosad',
  'spinetoram', 'abamectin', 'chlorantraniliprole', 'flubendiamide', 'cyantraniliprole', 'diafenthiuron',
  'spiromesifen', 'fenpyroximate', 'propargite', 'dicofol', 'hexythiazox', 'buprofezin', 'pyriproxyfen',
  'carbofuran', 'phorate', 'endosulfan', 'glyphosate', 'paraquat', 'atrazine', '2,4-d', 'pendimethalin',
  'wettable sulfur', 'wettable sulphur', 'sulfur dust', 'sulphur dust',
];

const INGREDIENT_RE = new RegExp(
  `\\b(${ACTIVE_INGREDIENTS.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s-]+')).join('|')})\\b`,
  'i'
);

// "2 g/L", "0.5 ml per litre", "200 g/acre", "1.5 kg ha-1", "2 grams per tank"
const UNIT = '(?:m?l|ml|millilit(?:er|re)s?|lit(?:er|re)s?|g|gm|gms|grams?|kg|kilos?|kilograms?|oz|ounces?)';
const PER = '(?:\\s*(?:/|per|a|an|each|for|in|of)\\s*(?:\\d+(?:[.,]\\d+)?\\s*)?|\\s+)';
const TARGET = '(?:l|lit(?:er|re)s?|ltr|kg|ha|hectares?|acres?|plants?|tanks?|pumps?|seeds?|bigha|gallons?|water)';
const DOSE_RE = new RegExp(`\\d+(?:[.,]\\d+)?\\s*${UNIT}${PER}${TARGET}\\b`, 'i');
// Concentrations: "0.2% solution", "2 ppm", formulation codes like "50% WP", "25 EC".
const CONC_RE = /\d+(?:[.,]\d+)?\s*(?:ppm|%\s*(?:solution|spray|w\/v|v\/v|concentration)|%?\s*(?:WP|EC|SC|WG|WDG|SL|SP|DS|WS|EW|CS|ZC|OD|GR)\b)/;
// Hindi (Devanagari) dose units: ग्राम, मिली, मि.ली., लीटर, किलो with a number in Latin or Devanagari digits.
const HINDI_DOSE_RE = /[0-9०-९]+(?:[.,][0-9०-९]+)?\s*(?:ग्राम|मिली|मि\.\s*ली\.?|मिलीलीटर|लीटर|किलो|किग्रा)/;

export const SAFETY_REMOVAL_NOTICE =
  '*Some product or dose details were removed for safety. Ask your local agriculture officer (KVK) which products are approved for your crop and the correct dose.*';

export function containsUnsafeAdvice(text: string): boolean {
  return INGREDIENT_RE.test(text) || DOSE_RE.test(text) || CONC_RE.test(text) || HINDI_DOSE_RE.test(text);
}

/** Split into sentences while keeping list items and line breaks intact. */
function splitSentences(line: string): string[] {
  return line.match(/[^.!?।]+(?:[.!?।]+(?=\s|$)|$)/g) ?? [line];
}

/**
 * Filters one line: drops every sentence that names a product or gives a dose.
 * Returns null when nothing is left of the line (or only a list marker).
 */
export function filterUnsafeLine(line: string): { text: string | null; removed: number } {
  if (!containsUnsafeAdvice(line)) return { text: line, removed: 0 };
  let removed = 0;
  const kept = splitSentences(line).filter((sentence) => {
    if (containsUnsafeAdvice(sentence)) {
      removed += 1;
      return false;
    }
    return true;
  });
  const rebuilt = kept.join('').trim();
  // Drop list items that became empty (just "-" or "1.").
  return { text: /^([-*•]|\d+[.)])?\s*$/.test(rebuilt) ? null : rebuilt, removed };
}

export function filterUnsafeAdvice(text: string): { text: string; removed: number } {
  let removed = 0;
  const lines = text.split('\n').map((line) => {
    const r = filterUnsafeLine(line);
    removed += r.removed;
    return r.text;
  });

  if (removed === 0) return { text, removed };
  const cleaned = lines.filter((l): l is string => l !== null).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text: `${cleaned}\n\n${SAFETY_REMOVAL_NOTICE}`, removed };
}

/**
 * Safety filter for a streamed answer. Text is held back until a whole line has arrived, so a
 * product name or dose split across two chunks is still caught before anything reaches the farmer.
 * push() returns only text that has passed the filter; end() releases the last line and, if anything
 * was removed, the safety notice.
 */
export class StreamingSafetyFilter {
  private buffer = '';
  removed = 0;

  push(chunk: string): string {
    this.buffer += chunk;
    const lastBreak = this.buffer.lastIndexOf('\n');
    if (lastBreak === -1) return '';
    const complete = this.buffer.slice(0, lastBreak + 1);
    this.buffer = this.buffer.slice(lastBreak + 1);
    return this.filterLines(complete);
  }

  end(): string {
    const tail = this.buffer;
    this.buffer = '';
    let out = tail ? this.filterLines(tail) : '';
    if (this.removed > 0) out += `\n\n${SAFETY_REMOVAL_NOTICE}`;
    return out;
  }

  private filterLines(text: string): string {
    return text
      .split(/(\n)/)
      .map((part) => {
        if (part === '\n' || part === '') return part;
        const r = filterUnsafeLine(part);
        this.removed += r.removed;
        return r.text ?? '';
      })
      .join('');
  }
}

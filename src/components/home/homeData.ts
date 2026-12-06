/**
 * Copy and sample values for the story homepage.
 *
 * TODO(real data): every number and disease name marked below is a SAMPLE written for the story.
 * Swap them for real model outputs when you are ready. Nothing here is read from the scan pipeline.
 */

export interface Chapter {
  id: string;
  name: string; // chapter rail label
  word: string; // giant outlined word
  sky: string; // three colours: top, bottom, horizon glow
}

export const CHAPTERS: Chapter[] = [
  { id: 'hero', name: 'Dawn', word: 'Dawn', sky: '#0B1E1A #3E4A2C #E8A24A' },
  { id: 'crops', name: 'The crops', word: 'Field', sky: '#0F3326 #5C6E34 #F0C36A' },
  { id: 'rain', name: 'The rain', word: 'Monsoon', sky: '#0B1A1E #2A3B42 #6F8A8F' },
  { id: 'worry', name: 'The worry', word: 'Worry', sky: '#0A1714 #2E2A1C #A8743A' },
  { id: 'snap', name: 'The snap', word: 'Snap', sky: '#0A1C16 #1F3D2B #6FA34A' },
  { id: 'find', name: 'Find the leaf', word: 'Detect', sky: '#06130E #10291F #3E7A4A' },
  { id: 'trace', name: 'Trace the damage', word: 'Segment', sky: '#06120F #0F2830 #3A7A86' },
  { id: 'read', name: 'Read the pattern', word: 'Classify', sky: '#040C09 #0C2219 #2E5A3A' },
  { id: 'why', name: 'Show why', word: 'Explain', sky: '#07100C #2A1C12 #C2622E' },
  { id: 'answer', name: 'The answer', word: 'Diagnosis', sky: '#0A1A12 #1F3D2B #8FBF4A' },
  { id: 'cure', name: 'The cure', word: 'Cure', sky: '#0E2A1C #3F6A2A #D9C25A' },
  { id: 'harvest', name: 'The harvest', word: 'Harvest', sky: '#12331F #6A7A30 #F2C25A' },
  { id: 'cta', name: 'Your turn', word: 'Dusk', sky: '#08120F #3A2A22 #E0844A' },
];

/** Crop cards. The order matches the six leaves in the 3D ring, so do not reorder. */
export const CROPS = [
  // TODO(real data): the disease names on these cards are sample text, not read from the disease library.
  { n: 'Tomato', m: 'തക്കാളി', d: 'Early blight · Late blight · Leaf mold' },
  { n: 'Potato', m: 'ഉരുളക്കിഴങ്ങ്', d: 'Early blight · Late blight' },
  { n: 'Maize', m: 'ചോളം', d: 'Common rust · Northern leaf blight' },
  { n: 'Rice', m: 'നെല്ല്', d: 'Leaf blast · Brown spot' },
  { n: 'Banana', m: 'വാഴ', d: 'Sigatoka leaf spot' },
  { n: 'Chilli', m: 'മുളക്', d: 'Leaf curl · Cercospora leaf spot' },
];

export const FEATURES: Array<[string, string, string]> = [
  ['Works offline', 'Install it like an app. Scans and the library work with zero signal.', 'M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M2 8.8a15 15 0 0 1 4.2-2.6M10.7 5c4-.4 8.1.9 11.3 3.8M16.9 11.3a10 10 0 0 1 2.2 1.6M5 13a10 10 0 0 1 5.2-2.8M12 20h.01'],
  ['Your language', 'English and Malayalam, side by side.', 'M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0'],
  ['Explainable AI', 'See the patches that drove every diagnosis.', 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'],
  ['Disease risk alerts', 'Humid, warm week ahead? Get warned before spots appear.', 'M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2M16 14v6M8 14v6M12 16v6'],
  ['Scan history', 'Track every plot and see whether treatment is working.', 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2'],
  ['Disease library', 'Symptoms, causes and cures for all six crops.', 'M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20'],
];

export type PlanKey = 'organic' | 'chemical' | 'prevention';
export const PLAN_TABS: Array<{ key: PlanKey; label: string }> = [
  { key: 'organic', label: 'Organic' },
  { key: 'chemical', label: 'Chemical' },
  { key: 'prevention', label: 'Prevention' },
];

// TODO(real data): sample treatment text for the story. The real advice comes from the disease library.
export const PLANS: Record<PlanKey, string[]> = {
  organic: [
    'Remove and destroy infected lower leaves right away.',
    'Spray a copper-based fungicide approved for organic farming.',
    'Mulch around plants so soil does not splash onto leaves.',
  ],
  chemical: [
    'Use a fungicide containing mancozeb or chlorothalonil.',
    'Follow the label dose and the waiting period before harvest.',
    'Rotate fungicide groups so the disease does not build resistance.',
  ],
  prevention: [
    'Rotate tomatoes with non-host crops for 2–3 seasons.',
    'Water at the base of the plant, early in the morning.',
    'Space and stake plants so air moves through the leaves.',
  ],
};

/** Sample values shown in the pipeline chapters. TODO(real data): replace with real model outputs. */
export const SAMPLE = {
  detectConfidence: '0.97', // TODO(real data): YOLO11 leaf confidence
  lesionCount: '6', // TODO(real data): number of SAM-outlined lesions
  crop: 'Tomato', // TODO(real data)
  disease: 'Early blight', // TODO(real data)
  confidencePct: 94, // TODO(real data): classifier top confidence, percent
  alternatives: [
    ['Septoria leaf spot', '4%'], // TODO(real data)
    ['Healthy', '2%'], // TODO(real data)
  ] as Array<[string, string]>,
};

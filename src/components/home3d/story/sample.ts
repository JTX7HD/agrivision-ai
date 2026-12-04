/**
 * The one real example the story uses: the app's bundled tomato sample photo.
 *
 * RECORDED_RESULT was copied from an actual run of the production app on this photo
 * (scan page → tomato sample → "Check this leaf"), on the current models. It is shown on the
 * home page labelled as a recording, never as a live result. Re-record it if the tomato model
 * changes.
 *
 * The detection box and the leaf outline are hand-placed illustrations of what YOLO and
 * MobileSAM do; they are labelled as illustrations wherever they appear.
 */
export const SAMPLE_PHOTO = '/samples/tomato_sample.jpg';
export const SAMPLE_W = 400;
export const SAMPLE_H = 532;

export const RECORDED_RESULT = {
  diseaseId: 'tomato-late-blight',
  name: 'Tomato Late Blight',
  status: 'Needs attention',
  level: 'Likely',
  confidence: 81.4,
} as const;

/** Illustrative detection box around the leaf, in % of the photo. */
export const SAMPLE_BOX = { x: 16, y: 6.5, w: 68, h: 81 };

/** Illustrative leaf outline in photo pixels (viewBox 0 0 400 532). */
export const SAMPLE_OUTLINE =
  'M78 98 C92 80 112 58 138 46 C156 40 170 52 188 66 C200 56 214 46 236 48 C262 50 290 56 306 78 ' +
  'C318 96 318 116 312 132 C322 150 330 168 322 184 C310 196 298 206 292 226 C298 244 300 262 290 282 ' +
  'C282 302 278 326 272 350 C264 372 250 392 236 410 C222 428 206 446 192 458 C184 452 180 436 178 418 ' +
  'C172 398 164 380 158 360 C150 334 146 304 140 280 C132 252 124 228 112 206 C102 186 96 164 94 142 ' +
  'C92 124 84 110 78 98 Z';

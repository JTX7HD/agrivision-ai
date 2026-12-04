# Does cutting out the leaf (YOLO box / SAM) improve diagnosis? (2026-12-04)

**Question.** Scans classify the full photo; YOLO (leaf box) and MobileSAM (leaf outline) are only shown as diagnostics.
Would giving the disease model the isolated leaf instead give more right answers?

**Method.** Run in the browser through the website's own code (Vite dev server): `defaultLeafDetector.detectLeaves`,
`defaultLeafSegmenter.segmentLeaf` and the crop adapters' `classify` (tomato includes the healthy-leaf check).
Four inputs per photo:

1. **Full photo** (what the website does now)
2. **YOLO box**: the app's own crop to the detected leaf box
3. **SAM cut-out, full frame**: the app's isolated leaf with the background filled mid-grey
4. **SAM cut-out, cropped to the box**

Photos: **validation** photos only (the sealed test folders were not used):
Tanzania potato val (232), PlantDoc potato val (52), PlantDoc tomato field val (98); list in
`training_artifacts/experiments/phase_f_20261204_leaf_isolation/val_list.json`.
5 photos failed to load (4 file names containing `+`, 1 transient model-load error) and are left out of every column.
YOLO found a leaf in every photo and real SAM ran on every photo. SAM kept a median 70% of the frame
(25% of photos: under 37%; 76 photos: over 95%).

Rule fixed before looking: adopt a variant only if it beats the full photo on every source without more
confidently wrong answers.

| Validation photos | Full photo (now) | YOLO box | SAM cut-out | SAM cut-out + box |
|---|---|---|---|---|
| Tanzania potato (232) right | **226** | 226 | 224 | 223 |
| PlantDoc potato (51) right | **35** | 31 | 31 | 34 |
| PlantDoc tomato (94) right | **67** | 50 | 43 | 46 |
| Wrong with > 90% confidence (all) | **9** | 15 | 22 | 18 |

**Result.** No variant beats the full photo anywhere; on tomato every variant is clearly worse (67 → 43–50 right)
and confidently wrong answers go up. The models were trained on full photos, so isolated leaves look unfamiliar to
them. Not adopted; scans are unchanged.

**LIME.** Not tested as a "not sure" trigger: it depends on the SAM outline, and the website's LIME is coarse
(4×4 grid, 16 variations). It stays an explanation only.

**What could still work.** Retraining the models on isolated leaves (same SAM step in training and in the app).
That is a separate, larger experiment with no guaranteed gain, and it would add the ~20 MB SAM download and several
seconds to every scan.

# Tomato field candidate: results (2026-12-03)

**Decision: do not promote.** The candidate is better on some field diseases and on healthy leaves, worse on others,
and not better overall. The production model (`public/models/tomato_mobilenetv3_v2.onnx`, SHA `c1b55ccf…`) was not changed.

## What was done

1. **Leak-free splits** (`scripts/tomato_domain_split.py`): PlantDoc *train* photos (field) and the 560 PlantVillage
   anchors (lab), grouped by exact and near-duplicate fingerprints so no photo or near-copy sits in two splits.
   Train 854 / validation 182 / test 182. The official PlantDoc test split and `data/benchmark/` were never used.
2. **Training** (`scripts/train_tomato_field_candidate.py`): starts from the production weights; lab photos get random
   field-like backgrounds; all photos get phone-camera effects (blur, glare, shadow, noise, JPEG, colour casts).
   The best round was picked on **validation photos only** (round 5 of 11, then early stop).
3. **Finalise** (`scripts/finalize_tomato_field_candidate.py`): confidence calibration fitted on validation only
   (temperature 0.715), exported to `training_artifacts/experiments/phase_d_20261203_tomato_field/tomato_field_candidate.onnx`
   (PyTorch vs ONNX max difference 0.0000076), then **one** evaluation of both models on the 182 sealed test photos
   using the app's own preprocessing (centre square crop, resize to 224).

## Results on the sealed test photos

### Lab photos (PlantVillage style, 84 photos)

Both models: **84/84 correct**. No class dropped. The field training did **not** cost lab accuracy.
(Caveat: the production model was probably trained on PlantVillage, so this is not a strict test for it.)

### Field photos (PlantDoc, 98 photos)

| | Production | Candidate |
|---|---|---|
| Correct | 66 / 98 (67.3%) | 62 / 98 (63.3%) |
| Average F1 over all 8 classes (Healthy counted as 0 when never predicted) | 62.3% | 61.7% |
| Average F1 as the old evaluator reports it (skips Healthy for production) | 71.2% | 61.7% |
| Healthy leaves recognised | **0 / 8** | **4 / 8** |
| Confidence honesty (calibration error, lower is better) | 10.8 points | 5.6 points |
| Wrong answers with more than 90% confidence | 1 | 1 |
| Wrong answers caught by the app's "uncertain" rule (60% / 10 points) | 22 of 32 | 25 of 36 |

Per disease (photos correctly recognised):

| Class | Photos | Production | Candidate |
|---|---|---|---|
| Bacterial Spot | 15 | 7 | **10** |
| Early Blight | 11 | **8** | 6 |
| Late Blight | 15 | 14 | 14 |
| Leaf Mold | 13 | **9** | 8 |
| Septoria Leaf Spot | 20 | **13** | 9 |
| Yellow Leaf Curl Virus | 10 | **10** | 8 |
| Mosaic Virus | 6 | **5** | 3 |
| Healthy | 8 | 0 | **4** |

Spider Mites (2 field photos) and Target Spot (0) could not be tested on field photos.

## What this means, in plain words

- The new training **fixed the "never says healthy" problem partly** (0 → 4 of 8) and made the confidence numbers more honest.
- But it **lost ground on several diseases** (Septoria, Early Blight, Mosaic Virus, Yellow Leaf Curl). Overall it is a tie at best.
- Validation had suggested a bigger gain (field F1 67% vs 59%). The test did not confirm it. With only 98 field test photos
  (6–20 per disease), one or two photos change a class score by 5–15 points, so small gains cannot be trusted.
- The real limit is **data**: only about 470 field training photos for 10 classes, with noisy PlantDoc labels.
  Augmentation helps, but cannot replace real field photos.

## Promotion rule check

| Rule | Result |
|---|---|
| Beat production on field average F1 | **Fail** (61.7% vs 62.3%) |
| Beat production on Healthy recall | Pass (4/8 vs 0/8) |
| No lab class drops more than 5 points | Pass (no drop) |
| User approval | Not requested, because the candidate failed |

## Important: the test set is now used

These 182 test photos have now been looked at once. If more models are tried and judged on them again, the results slowly
become optimistic (we would be picking whatever happens to suit these photos). Any next attempt should be judged on
**new** field photos that were never used here, ideally real phone photos from farms (`data/honest_test/` does not exist yet).

## Suggested next steps

1. **Collect real field photos** (best value): even 20–30 phone photos per disease, labelled by someone who knows tomato diseases,
   kept apart as an independent test set.
2. Add more field training data (for example more public field datasets), if you approve downloads.
3. Smaller, safer change: keep the production model and only fine-tune its last layer for Healthy-vs-diseased,
   then judge it on the new independent photos.

## Files

- `training_artifacts/experiments/phase_d_20261203_tomato_field/splits.json`: the splits
- `…/training_log.json`, `…/training_summary.json`: training rounds
- `…/candidate_best.pth`, `…/tomato_field_candidate.onnx`: the candidate (not used by the website)
- `…/test_results.json`: full test metrics, including confusion matrices

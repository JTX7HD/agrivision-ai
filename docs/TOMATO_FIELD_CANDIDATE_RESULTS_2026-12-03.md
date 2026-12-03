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

## Second check: 323 new field photos from Pakistan (added later the same day)

Source: Mendeley dataset 3mbnb82mxd v2 (CC BY 4.0), only the authors' own phone photos, with every copy of a photo we
already used removed (see `docs/eval/tomato_pakistan_v2_inventory.md`). Labels are the authors' and **not expert-checked**.
Script: `scripts/evaluate_tomato_external_field.py`. Neither model was trained or tuned on these photos.

| | Production | Candidate |
|---|---|---|
| Correct | 109 / 323 (33.7%) | 133 / 323 (41.2%) |
| Average F1 over the 6 classes (Healthy counted as 0 when never predicted) | 29.9% | 36.3% |
| Wrong answers with more than 90% confidence | 18 | 5 |
| Wrong answers caught by the "uncertain" rule | 124 of 214 | 144 of 190 |

| Class | Photos | Production correct | Candidate correct |
|---|---|---|---|
| Early Blight | 50 | 19 | 20 |
| Late Blight | 8 | 2 | 3 |
| Leaf Mold | 146 | **71** | 60 |
| Septoria Leaf Spot | 23 | **9** | 2 |
| Yellow Leaf Curl Virus | 30 | **8** | 5 |
| Healthy | 66 | 0 | **43** |

What it shows:
- Both models are weak on photos from a new place: about 1 in 3 (production) and 2 in 5 (candidate) correct.
- The production model calls 39 of 66 healthy leaves "Bacterial Spot". The candidate's Healthy gain is now seen on two
  separate photo sets (4/8 and 43/66), so it is likely real.
- The candidate is worse on Septoria on both sets (13→9 and 9→2) and on Yellow Leaf Curl Virus.
- The candidate is less over-confident (5 vs 18 confident wrong answers).
- Still not promoted: it wins here but lost on the PlantDoc test, and loses on two diseases on both sets.

## Healthy-leaf fix (added later the same day)

Goal: keep the production model's disease answers and add the candidate's ability to recognise healthy leaves.
Scripts: `scripts/train_tomato_healthy_fix.py`, `scripts/crossfit_tomato_fix_b.py`. Results in
`training_artifacts/experiments/phase_d_20261203_tomato_field/healthy_fix/`.

- **Fix A** (production with only its last layer retrained, one model): rejected. On the PlantDoc test it dropped to 56/98
  and lost several diseases (Mosaic Virus 1/6).
- **Fix B** (two-model rule: if the field candidate gives Healthy >= 35%, answer Healthy; otherwise production's answer).
  The 35% threshold was chosen on validation photos; it came out the same in both cross-check folds.

| | Production | Field candidate | Fix B |
|---|---|---|---|
| PlantDoc field test (98, second look) | 66 | 62 | **67** |
| PlantDoc test average F1 | 62.3% | 61.7% | **67.9%** |
| PlantDoc test Healthy | 0/8 | 4/8 | 4/8 |
| Lab test (84) | 84 | 84 | 83 (one Late Blight leaf called Healthy) |
| Pakistan 323, two-fold cross-check | 109 | 133 | **152** |
| Pakistan average F1 | 29.9% | 36.3% | **43.3%** |
| Pakistan Healthy | 0/66 | 43/66 | 43/66 |
| Pakistan: "Healthy" answers that were right | – | 43 of 60 | 43 of 53 |

On the Pakistan photos Fix B kept every disease answer production got right and added 43 correct Healthy answers.
Its risk: 10 of its 53 "Healthy" answers there were diseased leaves (production had them wrong too, but a wrong
"Healthy" can make a farmer skip treatment). The first Pakistan holdout (77 photos, 2 healthy) was too lopsided to judge
the healthy fix, so the two-fold cross-check above is the main Pakistan result.

Cost for the website: two tomato models instead of one (about 17 MB more to download, about twice the work per photo).
Not promoted: needs the user's decision, and the Pakistan labels are not expert-checked.

## Fix B added to the website, re-measured in the browser

The rule was added to `src/services/pipeline/cropAdapters.ts` (`TomatoClassifierAdapter`); the check model is
`public/models/tomato_field_healthy_check.onnx` (a copy of the field candidate, SHA `cac4c84e…`). The production model
file is unchanged. If the check model cannot load, the app falls back to the main model only.

Re-running every validation, test and Pakistan photo through the website's own code in the browser showed that the
check model reacts more than the main model to how the browser shrinks photos (for example 73.8% healthy in the browser
vs 63.2% in Python for the same photo). At the 35% threshold chosen in Python it said "Healthy" too easily in the browser
(PlantDoc test: right 3 times of 7). The threshold was therefore chosen again on the PlantDoc **validation** photos with
browser numbers: **60%**, also the safer choice. Rule used: check model's top answer is Healthy with at least 60%.

Browser results (6 PlantDoc photos whose file names contain `+` or `,` could not be served by the dev server and are
left out for every model):

| | Main model only | Fix B, 60% |
|---|---|---|
| PlantDoc validation field (94), used to choose 60% | 61 | 67 |
| PlantDoc field test (96) | 62 (avg F1 59.0%) | 63 (avg F1 64.5%) |
| PlantDoc test "Healthy" answers right | – | 3 of 6 |
| Pakistan photos (323) | 105 (avg F1 28.3%) | 121 (avg F1 35.3%) |
| Pakistan "Healthy" answers right | – | 16 of 16 (16 of 66 healthy leaves found) |
| Lab test (84) | 84 | 84 |

On the PlantDoc test, Fix B gained 3 healthy leaves but turned 2 leaves the main model had right into wrong "Healthy"
answers. The result card shows "Looks healthy, but worth a second look" with advice to re-check spots or yellowing.

## Training with the Pakistan photos added (later the same day)

PlantDoc validation photos were used as the judge, so the 323 Pakistan photos could be used for training
(bottom 10% cropped to remove camera date stamps). Same training recipe as the field candidate
(`scripts/train_tomato_field_candidate.py --with-pakistan [--pakistan-skip-classes 3]`).
Selection score on the 98 PlantDoc validation field photos (0.7 × average F1 + 0.3 × healthy found):

| Model | Best round | Field correct | Average F1 | Healthy found | Score |
|---|---|---|---|---|---|
| Main website model | – | 66% | 59% | 0/8 | 0.41 |
| Healthy-check model already on the website | 5 | 68% | 67% | 6/8 | **0.693** |
| + all 323 Pakistan photos | 1 | 63% | 56% | 6/8 | 0.614 |
| + Pakistan without the 146 doubtful Leaf Mold photos | 2 | 65% | 64% | 6/8 | 0.670 |

Neither beat the model already in use, so neither was exported or tested on the test photos (the test photos were not
used). In both runs the deeper training rounds made PlantDoc results worse: photos from one region and season pull the
model away from PlantDoc-style photos. Decision: keep the website as it is; stop retrying on the same validation photos.

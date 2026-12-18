# Banana model check (2026-12-18)

Model: `public/models/banana_field_gradcam.onnx` (MobileNetV3-Large, 3 classes, 16.8 MB, sha256 `f9bbf88f...6303a`). Same weights and
class scores as the trained model, plus a Grad-CAM output (`scripts/add_gradcam_output.py`: logits changed by 0.0, Grad-CAM matches an
autograd reference to 1e-6; PyTorch vs ONNX probabilities differ by 6e-7).
Class order: 0 Black Sigatoka, 1 Fusarium Wilt, 2 Healthy.

## Data (one source only)
Tanzania banana photos, Harvard Dataverse doi:10.7910/DVN/LQUWXW, CC0 1.0 (zips `_1` of each class, 8,056 photos: Samsung phones, 2021).
Splits: `scripts/make_banana_splits.py` (blocks of 25 consecutive file numbers kept together; val/test photos within dHash 1 of a train
photo dropped, 37 of them). Train 5,561 / val 1,217 / test 1,241. Nothing from `data/benchmark/` was used.

## Rule (written in `scripts/train_banana_model.py` before the test)
Test accuracy >= 90%; every class recall >= 85%; wrong answers above 90% confidence <= 3% of photos; accuracy >= 85% on the healthy photos
whose image shape appears in no disease class (a shortcut check). Epoch chosen on validation only (epoch 8). Temperature 1.0 (never sharpened).

## Result (test run once)
| | |
|---|---|
| Accuracy | 1,232 / 1,241 = 99.3% |
| Recall | Black Sigatoka 99.8%, Fusarium Wilt 97.9%, Healthy 100% |
| Wrong above 90% confidence | 2 (0.16%) |
| Wrong answers flagged "uncertain" by the app rule (top < 60% or margin < 10) | 2 of 9 |
| Healthy photos of the shortcut-check shapes | 48 / 48 |
| Confusion (rows = truth) | Sigatoka 419/1/0; Fusarium 5/372/3; Healthy 0/0/441 |

All four rules passed.

## What this does NOT show
- Every photo comes from one source. The test is easier than real use: other farms, cameras, varieties, light, and leaves photographed
  at a distance are not covered. No independent banana photos have been tried.
- Only two diseases are known. Bunchy top, Moko / bacterial wilt, Cordana, nutrient problems and pests are not in the model and would be
  forced into one of the three answers.
- Fusarium wilt is a stem and soil disease. A leaf photo is a weak sign; confirmation needs a cut stem.
- A candidate independent set (Peru, Mendeley hzttvh774g, 2,354 photos: Sigatoka, Cordana, Healthy) is not yet downloaded.

# Potato model check on Tanzania field photos (2026-12-03)

**Data.** "Irish Potato Imagery Dataset for Early Detection of Crop Diseases", Zenodo record 8286529
(Laizer & Mduma, Data in Brief 2025, doi 10.1016/j.dib.2025.111549), CC BY 4.0. Phone photos from smallholder farms in
the Southern Highlands of Tanzania, labels checked by plant pathologists. Full dataset 58,709 photos / 7.2 GB.

A random sample was downloaded with HTTP range requests (`scripts/sample_remote_zip.py`, seed 42): 1,584 photos (213 MB)
into `data/external_field/potato_tanzania_zenodo8286529/raw/` (git-ignored). About half of the randomly picked zip entries were
hidden macOS metadata files (`__MACOSX/._…`), which were skipped. 61 byte-identical copies were removed for the test
(38 groups), leaving 1,523 photos. No photo appeared under two different labels.

Healthy photos are mostly very close-up shots of the leaf surface; diseased photos show whole leaves with soil and weeds.

**Model tested.** `public/models/potato_disease.onnx` (third-party YOLO26s-cls), website preprocessing: centre square crop,
resize to 224, pixels 0–1. Script: `scripts/evaluate_potato_tanzania.py`.

| True class | Photos | Correct | Called Early Blight | Called Healthy | Called Late Blight |
|---|---|---|---|---|---|
| Early Blight | 475 | **343 (72%)** | – | 1 | 131 |
| Healthy | 528 | **418 (79%)** | 39 | – | 71 |
| Late Blight | 520 | **346 (67%)** | 173 | 1 | – |
| **All** | **1,523** | **1,107 (72.7%)** | | | |

- Average F1 73.2%.
- 235 of the 416 wrong answers were given with more than 90% confidence; the app's "uncertain" rule (60% / 10 points)
  caught only 50 of the 416.
- The main weakness is Early Blight vs Late Blight (304 mix-ups). This matters: late blight spreads fast and needs urgent action.
- Caution: the model's training data is not documented. If it was trained on this public dataset, these numbers are flattering.

## Own potato model trained on the Tanzania photos (same day)

Script: `scripts/train_potato_field_model.py`; outputs in `training_artifacts/experiments/phase_e_20261203_potato_field/`.
MobileNetV3-Large started from the local tomato model weights (no download), 3-class head, phone-camera augmentation with
deep zoom-ins. The 1,523 photos were grouped (file numbers within blocks of 25, look-alike photos) and split
train 1,061 / validation 232 / test 230; the best round (10) and confidence calibration were chosen on validation only.

Sealed Tanzania test (230 photos, same farms, phones and season as training):

| | Website potato model | New model |
|---|---|---|
| Correct | 168 (73.0%) | 229 (99.6%) |
| Early / late blight mix-ups | 42 | 1 |
| Healthy recognised | 60/80 | 80/80 |

A zoom-in probe (centre 40% of each test photo) showed no "close-up = healthy" shortcut (4 of 150 diseased crops called healthy).

**Check on photos from other sources**: PlantDoc potato TRAIN-split photos (downloaded 2026-12-03 from
github.com/pratikkayal/PlantDoc-Dataset, 206 files / 58 MB, into `data/external_field/plantdoc_potato_train/`, git-ignored;
PlantDoc has no healthy potato class; the PlantDoc test split was not used). Script: `scripts/evaluate_potato_plantdoc.py`.

| 204 PlantDoc photos | Website potato model | New model |
|---|---|---|
| Correct | 117 (57.4%) | 118 (57.8%) |
| Early Blight correct | 55/108 | 32/108 (76 called Late Blight) |
| Late Blight correct | 62/96 | 86/96 |
| Wrong with > 90% confidence | 59 | 73 |

**Conclusion**: the new model's 99.6% holds only for Tanzania-style photos. On photos from elsewhere it is no better than
the current model and leans heavily towards "Late Blight". Not promoted; the website is unchanged.

## Mixed-source potato model (Tanzania + PlantDoc, same day)

Script: `scripts/train_potato_mixed_model.py`; outputs in `training_artifacts/experiments/phase_e_20261203_potato_field/mixed/`.
PlantDoc potato photos split per class 50 / 25 / 25 (train 100, validation 52, sealed test 52; look-alike photos kept together;
no PlantDoc photo resembles a Tanzania photo, closest dHash 9). Training draws half from each source. Best round (4) chosen on
PlantDoc validation (Early vs Late Blight average F1), gated on Tanzania validation accuracy and healthy recall >= 90%.

| Sealed test | Website potato model | Mixed model |
|---|---|---|
| PlantDoc test (52, many sources) correct | 24 (46.2%) | **35 (67.3%)** |
| PlantDoc test wrong with > 90% confidence | 18 | 4 |
| Tanzania test (230) correct | 168 (73.0%) | **225 (97.8%)** |
| Tanzania test healthy recognised | 60/80 | 80/80 |

Caveats: the PlantDoc test is small (52 photos); healthy leaves were only tested on Tanzania close-up photos;
PlantDoc labels are not expert-checked.

**Browser check and deployment (same day).** The same 282 test photos were run through the website's own code
(`runONNXInference`, Vite dev server, canvas resize) for both models; list in `mixed/browser_test_list.json`:

| Sealed test, measured in the browser | Website potato model | Mixed model |
|---|---|---|
| PlantDoc test correct | 22/52 (42.3%) | **35/52 (67.3%)** |
| PlantDoc wrong with > 90% confidence | 19 | 6 |
| Tanzania test correct | 169/230 (73.5%) | **224/230 (97.4%)** |
| Tanzania wrong with > 90% confidence | 34 | 2 |

The website now uses the mixed model for potato scans: `public/models/potato_field_mixed.onnx`
(SHA-256 c447ceb6…, 16,815,730 bytes; ImageNet normalisation, raw scores, softmax in the app). The old
`public/models/potato_disease.onnx` is kept unchanged but no longer loaded. Potato stays marked "experimental", so
results still show the "still being tested" warning.

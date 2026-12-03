# AgriVision AI — Stage 4: Model evaluation (2026-12-03)

**No production model or dataset was changed in this stage.** One approved line of app code changed (Section 5). `data/benchmark/` was not opened or used.

Labels used below: **Measured** = I ran it and saw the result. **Indicative** = measured, but on too few photos to be sure.
**Not verified** = could not be checked here.

---

## 1. Summary in plain words

1. **There is still no honest test set.** All 217 test photos in the project (`Leaves/`, and `Images/`, which is almost the
   same set) are copies of photos from public datasets. The models may have been trained on some of them. So every number
   below is a *sanity check*, and real field accuracy could be lower. (Measured: duplicate checker.)
2. **Tomato** is right on lab photos (PlantVillage: 66/66) but much weaker on real field photos (PlantDoc: 21/34, 62%).
   Healthy field leaves are the weakest class. (Measured.)
3. **Potato** calls **every healthy leaf "Late Blight", at about 100% confidence**. Changing only the background of the
   photo changes the answer, which suggests the model learned the photo background instead of the leaf. (Indicative.)
4. **Chilli** gets 30 of 81 right. But part of this is a **test-labelling problem**: the 10 "White Spot" test photos are
   actually *anthracnose* photos, and nothing confirms that the model's "White Spot" class means anthracnose. (Measured.)
5. **The browser gives almost the same answers as Python** (209 of 216 photos), but confidence can differ by up to 31
   points on some photos. A one-line fix, now made, brought this to 212 of 216 (Section 5). (Measured.)
6. **The "uncertain" warning misses many mistakes.** For potato it caught **0 of 10** wrong answers; for chilli 13 of 51.
   (Measured.)

---

## 2. What was built

| Tool | What it does |
|---|---|
| `scripts/evaluate_models_per_class.py` | Runs the three production models on any folder of labelled photos. Reports, per class: photos, correct, recall, precision, F1; a confusion table; calibration error; high-confidence mistakes; how well the app's "uncertain" rule catches mistakes; and results per photo source. Read-only (checks model hashes before and after). Refuses `data/benchmark/`. |
| `scripts/check_test_set_duplicates.py` | Checks new test photos for exact copies and near-copies of photos already in the project, and for photos repeated inside the test set. Refuses `data/benchmark/`. |
| `docs/eval/leaves_library_sanity_not_independent_crop.{md,json}` | Full results from the run below, including every photo's prediction. |

Both tools copy the app exactly: centre crop, resize to 224 × 224, tomato ImageNet scaling, potato/chilli 0–1 scaling,
and "uncertain" = confidence below 60% or top two within 10 points.

---

## 3. Results on the `Leaves/` library (sanity check, NOT an independent test)

About 10 photos per class: **one photo moves a class result by about 10 points.**

### Tomato — 90 / 106 correct (84.9%)

| Photo source | Correct |
|---|---|
| PlantVillage (lab photos, plain background) | 66 / 66 (100%) |
| PlantDoc (real field photos) | 21 / 34 (62%) |
| AgriVision field feedback | 2 / 5 |

Weakest classes: Healthy 6/11, Mosaic Virus 8/11. The "uncertain" rule caught 10 of 16 wrong answers; 3 wrong answers
had over 90% confidence.

### Potato — 20 / 30 correct (66.7%)

| Class | Correct | AI answer |
|---|---|---|
| Early Blight | 10 / 10 | |
| Healthy | **0 / 10** | all 10 called **Late Blight**, about 100% confidence |
| Late Blight | 10 / 10 | |

The "uncertain" rule caught **0 of 10** mistakes, because the model is fully confident when wrong.

### Chilli — 30 / 81 correct (37.0%)

| Class | Correct | Note |
|---|---|---|
| Powdery Mildew | 8 / 10 | |
| Others | 7 / 11 | |
| Nutrition Deficiency | 6 / 10 | |
| Curl Virus | 4 / 10 | |
| Healthy | 4 / 10 | often called "Others" |
| Bacterial Spot | 1 / 10 | mostly called Cercospora |
| Cercospora Leaf Spot | 0 / 10 | |
| White Spot | 0 / 10 | **test photos are anthracnose**, mostly called Curl Virus |

25 of the 51 wrong answers had over 90% confidence. The chilli test photos come from five different public datasets, and
each one may define its classes differently from the dataset the model was trained on.

---

## 4. Potato investigation

| Check | Result | Label |
|---|---|---|
| Is the app's potato model the same file the model makers published? | Yes, byte-identical to `quarantined_audit/KrishokTech/potato_disease.onnx` | Measured |
| What was it trained on? | Model metadata: Ultralytics YOLO26s-cls, trained on the Kaggle dataset "agrivision-potato-dataset". That dataset is not in this project. | Measured (metadata) |
| Does the model makers' own healthy test sample work? | No: it is called Late Blight, 100% | Measured |
| Is it a colour-order bug? | No (checked in the earlier audit) | Measured |
| Does cropping matter? | Stretch: still 0/10 healthy. Tighter centre crop: 3/10 | Measured |
| Does the background matter? | Yes (table below) | Indicative |

Same 10 photos per class, with only the background replaced (leaf kept):

| True class | Original grey background | Black | White | Soil-brown |
|---|---|---|---|---|
| Healthy | 0 healthy (10 Late Blight) | 4 healthy | **7 healthy** | 1 healthy |
| Late Blight | 10 correct | 10 | 10 | 10 |
| Early Blight | 10 correct | 10 | **2** (8 Late Blight) | 4 |

**What this suggests:** the model reacts strongly to the background, so it probably learned features of the training
photos' backgrounds as well as the leaf ("shortcut learning"). It is not known how it behaves on real field photos with
soil and other plants behind the leaf. The fix needs the training data (Section 7), not an app change.

---

## 5. Browser vs Python check

The real app code (`imagePreprocessor.ts` + onnxruntime-web) was run inside the browser on the same photos and compared with
the Python evaluator.

| Browser resize setting | Same top answer | Same "uncertain" flag | Median confidence gap | 90% of photos within | Largest gap |
|---|---|---|---|---|---|
| Current app (default smoothing) | 209 / 216 | 206 / 216 | 0.05 pts | 7.3 pts | 31.3 pts |
| `imageSmoothingQuality = 'high'` | 210 / 216 | 212 / 216 | 0.02 pts | 5.1 pts | 16.1 pts |

(One photo, with a `+` in its file name, did not load in the browser test; that is a test-harness URL issue, not an app issue.)

**Change made (approved):** `src/services/onnx/imagePreprocessor.ts` now sets
`ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';` before `drawImage`. Resizing in several steps
gave no further gain. The app already used high quality in `resizeImage.ts`, so the two steps are now consistent.

Re-run with the real, updated app code in the browser (Measured):

| | Same top answer | Same "uncertain" flag | Median gap | 90% within | Largest gap |
|---|---|---|---|---|---|
| After the fix | **212 / 216** | 211 / 216 | 0.03 pts | 5.8 pts | 16.3 pts |

The 4 photos that still differ were all low-confidence or out-of-crop photos. The remaining small gaps come from the
browser and Python decoding JPEGs and resizing slightly differently; they cannot be made exactly identical without
replacing the browser's image decoder.

---

## 6. What could not be checked

- **Real field accuracy** for any crop: no honest field test set exists yet.
- **Overlap with the training data** of the potato and chilli models: their Kaggle datasets are not here.
- **What the chilli "White Spot" class really means**: the model's own README lists a *different* set of 8 classes
  (Late Blight, White Fly, Yellow Virus, ...) from the model file's built-in names (Others, Powdery Mildew, White Spot, ...).
  The app follows the model file, which is correct for the output order, but the meaning of "White Spot" is unconfirmed.
- Running the model makers' original PyTorch file (`potato_disease.pt`) with their own tool: the `ultralytics` package is
  not installed, and installing it means downloading packages, so I did not.

---

## 7. Recommended next steps (in order)

1. **Build the honest test set (needs you).** Put real field photos in `data/honest_test/<Crop>/<Class>/`:
   - Best: your own photos, or photos from a KVK or farmers, each confirmed by an expert. Aim for 30+ per class,
     taken on phones in the field, with different backgrounds and lighting.
   - Then run `scripts/check_test_set_duplicates.py --candidates data/honest_test` and remove anything flagged.
   - Then run `scripts/evaluate_models_per_class.py --root data/honest_test --label "Honest field test v1" --out docs/eval`.
2. Done: the browser resize fix (Section 5).
3. **Potato:** get the "agrivision-potato-dataset" from Kaggle (needs your Kaggle account and your OK to download).
   Check its healthy photos, then train a *candidate* model in a separate experiment folder with background variety
   (field backgrounds, background replacement). Never overwrite the production model. Compare both on the honest test set.
4. **Chilli:** confirm what each class means with the model makers or the "chilli-224" dataset, fix the test labels, then
   re-measure. Until then the app should keep the "experimental" warning (already shown).
5. **Tomato:** more healthy and field photos for training a candidate; re-tune the "uncertain" rule on the honest test set.
6. **Promote a new model only if it beats production on the honest test set, and only with your approval.**

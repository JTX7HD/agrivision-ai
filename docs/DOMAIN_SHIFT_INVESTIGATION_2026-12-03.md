# AgriVision AI — Domain-shift investigation and improvement plan (2026-12-03)

**Status: investigation only. No model was trained, no model or dataset was changed, and `data/benchmark/` was not opened.**
Nothing in the plan (Section 9) will be started until you approve it.

How to read the labels: **Measured** = I ran it in this investigation. **Prior report** = taken from an earlier project report
in `training_artifacts/` or `docs/`, not re-run by me. **Not verified** = could not be checked here.

---

## 1. The short answer (plain language)

The models are not really "bad at field photos". They learned the wrong lesson from lab photos.

- PlantVillage photos show one clean leaf on a plain backdrop. If photos of each disease were taken in similar settings
  (likely, but not verified here), the backdrop, lighting and framing carry information, and a model can score 100% there
  by partly looking at them instead of the disease.
- In a real field photo the backdrop is soil, other leaves, sky or a hand. The shortcut no longer works, so the model guesses.
- The clearest proof: when I keep **exactly the same healthy tomato leaf pixels** and only swap the grey backdrop for white,
  soil or blurry foliage, the model stops calling it healthy (Section 4). Potato behaves the same way (Stage 4 report).
- The other big causes are **too few real field training photos** (zero for some classes) and **training augmentation
  that is much gentler than real phone photos** (Sections 5–6).

The fix is therefore not "train more on PlantVillage". It is: train with field photos plus lab photos whose backgrounds
are deliberately varied, with realistic camera-style augmentation, and judge the result only on field photos the model
has never seen.

---

## 2. What exists today (training pipeline inspection)

| Crop | Production model | Training code / data in this project | What is known |
|---|---|---|---|
| Tomato | `tomato_mobilenetv3_v2.onnx` (MobileNetV3-Large, 10 classes) | PyTorch checkpoint `training_artifacts/baseline_tomato_mobilenetv3_v2.pth`. **The original training script and data are not in the project.** Later fine-tuning scripts are: `scripts/train_domain_adaptation.py`, `scripts/run_controlled_finetune.py`, `scripts/train_mobilenetv3_corrections.py` | Original training data not documented. Given 100% on PlantVillage (Section 3), it was almost certainly trained mainly on PlantVillage. **Not verified.** |
| Potato | `potato_disease.onnx` (Ultralytics YOLO26s-cls, 3 classes) | Only the model file and the makers' `.pt` (in `quarantined_audit/`). No training script or data. | Model metadata: trained on Kaggle "agrivision-potato-dataset" (not in this project). Training augmentation settings are not stored in the file. |
| Chilli | `chilli_disease.onnx` (Ultralytics YOLO26n-cls, 8 classes) | Only the model file. No training script or data. | Model metadata: trained on Kaggle "chilli-224". The makers' README lists a *different* 8-class set from the model file. |

**Earlier tomato domain-adaptation work already exists** (Prior reports, `training_artifacts/experiments/phase_c_*`):
- A leakage-checked PlantDoc tomato pool: 677 photos from the official PlantDoc *train* split, minus 5 that duplicate or
  contradict the protected test set = **672 clean photos** (`data/field_training_audit/`).
- 560 PlantVillage "anchor" photos, hash-checked against the PlantDoc pool and the protected set.
- Two fine-tuned tomato candidates (Oct and Dec 2026). They were trained on 537 of the 672 PlantDoc photos plus 440 anchors,
  and **checkpoints were chosen using the remaining 135 PlantDoc photos**. Their reported field gains (e.g. healthy field
  recall 0% → 64%) are therefore measured on the same photos used to pick the winner, which makes them **optimistic**.
  Neither candidate was promoted, correctly.

---

## 3. Measured: production tomato model, PlantVillage vs PlantDoc

Tool: same preprocessing as the app (centre crop → 224 × 224, ImageNet normalisation). The 5 leaked PlantDoc photos were excluded.
Full numbers: `docs/eval/domain_shift_tomato_production_baseline.json`.

| Set | Photos | Correct | Macro F1 | Wrong answers given with > 90% confidence | "Uncertain" rule caught |
|---|---:|---:|---:|---:|---:|
| PlantVillage anchors (lab) | 560 | **560 (100%)** | 100% | 0 | — |
| PlantDoc train split (field) | 672 | **468 (69.6%)** | 71.2% | 14 | 127 of 204 mistakes |

Per-class on PlantDoc field photos:

| Class | Photos | Recall | Precision | F1 | Main confusion |
|---|---:|---:|---:|---:|---|
| Bacterial Spot | 100 | 55.0% | 56.1% | 55.6% | 27 called Septoria |
| Early Blight | 79 | 70.9% | 72.7% | 71.8% | 11 called Septoria |
| Late Blight | 100 | 93.0% | 78.8% | 85.3% | — |
| Leaf Mold | 85 | 68.2% | 77.3% | 72.5% | 12 called Late Blight |
| Septoria Leaf Spot | 138 | 82.6% | 68.7% | 75.0% | 16 called Bacterial Spot |
| Spider Mites | 2 | 0% | — | — | too few photos to judge |
| Target Spot | 0 | — | — | — | **no field photos exist** |
| Yellow Leaf Curl Virus | 69 | 97.1% | 75.3% | 84.8% | — |
| Mosaic Virus | 44 | 56.8% | 51.0% | 53.8% | 11 called Yellow Leaf Curl |
| **Healthy** | 55 | **0%** | — | — | 19 Mosaic, 10 Bacterial Spot, 8 Yellow Leaf Curl… |

**Important caveats**
- The 100% on PlantVillage is not an independent result: these are PlantVillage photos and the model was very likely trained
  on PlantVillage (possibly on these same photos). The near-perfect confidence (calibration error 0.2 points) fits that.
- The PlantDoc photos here are PlantDoc's *train* split. I cannot prove the production model never saw them. Healthy 0/55
  suggests it did not see the healthy ones.
- A prior report measured **46% (29/63)** on the official PlantDoc *test* split. That set is the protected benchmark,
  which I did not open, so I cannot explain the gap between 46% and 69.6%. It may be small-sample noise (63 photos) or a
  harder test split.
- **The model never says "Healthy" for a field photo** (0 of 55). For a farmer this means a false disease alarm on every
  healthy plant.

---

## 4. Measured: background dependence (tomato)

20 PlantVillage photos per class. The leaf was cut out with a simple colour mask and pasted, **pixel for pixel unchanged**,
onto a new background. Only the background changed. (Indicative: the mask is not perfect around leaf edges.)

| True class | Original backdrop | White | Soil-brown | Blurry foliage |
|---|---|---|---|---|
| Healthy | **20 / 20** | **0 / 20** (19 → Septoria) | 4 / 20 | 6 / 20 |
| Early Blight | 20 / 20 | 5 / 20 | 3 / 20 | 7 / 20 |
| Late Blight | 20 / 20 | 13 / 20 | 15 / 20 | 15 / 20 |
| Septoria Leaf Spot | 20 / 20 | 19 / 20 | 18 / 20 | 18 / 20 |
| Bacterial Spot | 20 / 20 | 3 / 20 | 1 / 20 | 15 / 20 |

**Meaning:** for Healthy, Early Blight and Bacterial Spot the model's answer depends heavily on the background. The
background is acting as a shortcut. Potato showed the same pattern in Stage 4 (healthy 0/10 on grey → 7/10 on white).
Septoria is a "default" answer the model falls back to when the background is unfamiliar, which matches the field
confusion table above.

---

## 5. Preprocessing, resizing and colour normalisation

| Check | Finding | Label |
|---|---|---|
| Colour normalisation (tomato ImageNet mean/std; potato/chilli 0–1) | Matches what each model expects; lab photos score 100% with it, and a colour-order (RGB/BGR) bug was ruled out earlier | Measured |
| App crop | Centre square crop → 224. Matches the newer fine-tuning script (`run_controlled_finetune.py`) | Measured (code) |
| Older fine-tuning script | `train_domain_adaptation.py` **stretched** photos to 224 × 224 while the app crops. The first candidate (Oct) was trained this way: a train/app mismatch. Fixed in the Dec script. | Measured (code) |
| Browser vs Python resize | Fixed in Stage 4 (212/216 same answers). Not a cause of the field gap. | Measured |
| Cropping to the leaf (YOLO) | A prior report found YOLO leaf-cropping gave the same 46% as centre crop on field photos | Prior report |
| Framing | PlantVillage: one centred leaf on a plain backdrop. PlantDoc: natural field and web photos, often with several or partial leaves and busy backgrounds | Not verified photo by photo (general description of the two datasets) |

**Conclusion:** preprocessing is now consistent and is **not** the main cause. The cause is what the model learned.

---

## 6. Augmentation used so far

Both tomato fine-tuning scripts used only: horizontal flip, rotation ±15°, mild brightness/contrast/saturation change
(0.15/0.15/0.1). That is far gentler than real phone photos. Missing completely:

- different **backgrounds** (soil, mulch, other plants, sky, hands)
- **scale and framing** changes (leaf small in frame, partial leaf, several leaves)
- **shadows** and uneven sunlight, over-exposure, colour temperature (morning / noon / shade)
- **blur** (focus and motion), sensor **noise**, **JPEG compression**, low resolution
- perspective / tilted shots and full-circle rotation (a leaf has no "up")

Potato and chilli augmentation settings are unknown (not stored in the model files). **Not verified.**

---

## 7. PlantDoc labels vs our model classes

Read from the official PlantDoc repository file list (`pratikkayal/PlantDoc-Dataset`, master branch). Counts = photos per folder.

### Tomato

| PlantDoc folder | train | test | Our class | Verdict |
|---|---:|---:|---|---|
| Tomato leaf bacterial spot | 101 | 9 | Bacterial Spot | ✅ compatible |
| Tomato Early blight leaf | 79 | 9 | Early Blight | ✅ compatible |
| Tomato leaf late blight | 101 | 10 | Late Blight | ✅ compatible |
| Tomato mold leaf | 85 | 6 | Leaf Mold | ✅ compatible |
| Tomato Septoria leaf spot | 140 | 11 | Septoria Leaf Spot | ✅ compatible (one known label contradiction with the test split, already excluded) |
| Tomato two spotted spider mites leaf | 2 | 0 | Spider Mites | ⚠️ compatible but **far too few** to train or test |
| — | 0 | 0 | Target Spot | ❌ **no PlantDoc data** |
| Tomato leaf yellow virus | 70 | 6 | Yellow Leaf Curl Virus | ✅ compatible (PlantDoc name is less specific; earlier audit accepted it) |
| Tomato leaf mosaic virus | 44 | 10 | Mosaic Virus | ✅ compatible |
| Tomato leaf | 55 | 8 | Healthy | ✅ compatible ("Tomato leaf" = healthy in PlantDoc) |

### Potato

| PlantDoc folder | train | test | Our class | Verdict |
|---|---:|---:|---|---|
| Potato leaf early blight | 109 | 8 | Early Blight | ✅ compatible |
| Potato leaf late blight | 97 | 8 | Late Blight | ✅ compatible |
| — | — | — | **Healthy** | ❌ **PlantDoc has no healthy potato class** — the exact class that fails |

### Chilli

| PlantDoc folder | train | test | Our class | Verdict |
|---|---:|---:|---|---|
| Bell_pepper leaf | 53 | 8 | Healthy (chilli) | ⚠️ Same species (*Capsicum annuum*) but a different crop type. Use only for an extra "does healthy pepper look healthy?" check, **not** for training chilli Healthy without an expert's OK. |
| Bell_pepper leaf spot | 62 | 9 | Bacterial Spot? Cercospora? | ❌ **Do not use.** "Leaf spot" does not say which disease. Forcing it into either class would teach the model wrong labels. |
| — | — | — | Cercospora, Curl Virus, Nutrition Deficiency, Others, Powdery Mildew, White Spot | ❌ no PlantDoc data |

**Note on the official PlantDoc *test* split:** the protected benchmark was built from it. To keep that benchmark
meaningful, the plan below **never downloads or uses the PlantDoc test split**. All PlantDoc training *and* testing in the
plan comes from the PlantDoc *train* split, split by us (Section 9).

---

## 8. Class imbalance and missing real-world examples

| Crop | Field photos available for training (compatible, clean) | Problem |
|---|---|---|
| Tomato | 672 in total: Septoria 138, Bacterial Spot 100, Late Blight 100, Leaf Mold 85, Early Blight 79, Yellow Leaf Curl 69, Healthy 55, Mosaic 44, **Spider Mites 2, Target Spot 0** | 2 classes have no usable field data; healthy and mosaic are small. Biggest/smallest usable class ≈ 3 : 1. |
| Potato | 206 PlantDoc (early 109, late 97), **0 healthy** — and not yet downloaded | No field photos at all for the class that fails |
| Chilli | **0** compatible PlantDoc photos | Needs a different field source with verified labels |

Training-set balance for the original potato/chilli models cannot be measured (their Kaggle data is not here). **Not verified.**

---

## 9. Improvement plan (nothing starts until you approve)

Rules that apply to every step: no test photo is ever used for training or for choosing settings; duplicates and
near-duplicates are kept in the same split; production model files are never overwritten (candidates go to a new
`training_artifacts/experiments/<id>/` folder); `data/benchmark/` is never touched; existing datasets are only read.

### Step 1 — Build leak-free splits (tomato; no training)
- Split the 672 clean PlantDoc tomato photos into **train 70% / validation 15% / internal test 15%**, per class, with a fixed
  seed. Photos that are near-duplicates (same scene, re-saved, cropped) are grouped first and kept together, so the same
  scene can't appear on both sides.
- PlantVillage: keep the 560 anchors as the lab part of train/validation. For a **lab test set**, use PlantVillage photos
  that are not among the anchors, hash-checked against everything else. (Needs a download — your OK required.)
- The internal test sets are evaluated **once**, at the end.
- Output: split lists + a leakage report. You review it before Step 2.

### Step 2 — Tomato candidate training (CPU is enough: a prior run took about 1 minute per training round here)
Start from the existing baseline checkpoint and fine-tune with:
1. **Background randomisation for lab photos:** cut the leaf out of PlantVillage photos and paste it on real field-like
   backgrounds (soil, mulch, foliage, sky, hands). This directly attacks the shortcut found in Section 4. Some original
   lab photos are kept so lab accuracy can be monitored.
2. **Realistic phone augmentation:** random crop and zoom (leaf 40–100% of the frame), full rotation, perspective tilt,
   brightness and gamma, colour temperature, random cast shadows, defocus and motion blur, noise, JPEG compression,
   low-resolution re-sampling, small occlusions.
3. **Balanced sampling:** classes drawn evenly per batch; extra weight on Healthy.
4. **Target Spot and Spider Mites:** no field data exists. They stay lab-trained, and the report and app will say
   "field accuracy unknown" for them. We do not invent field data for them.
5. **Choose the best round using the validation set only.** Then calibrate confidence (temperature scaling) and re-tune
   the 60% / 10-point "uncertain" rule on validation only.

### Step 3 — Evaluation of original vs candidate (separately)
For both models, on each set separately, with the tools from Stage 4:
- **PlantVillage lab test** (Step 1)
- **PlantDoc internal test** (Step 1)
- **Independent real-world field set**: `data/honest_test/` if you provide photos (strongly recommended; nothing else is truly independent)

Each gets a confusion matrix, per-class precision / recall / F1, calibration error, high-confidence mistakes and how many
mistakes the "uncertain" rule catches. A side-by-side table will show, **per class**, whether any field gain cost lab
accuracy. Promotion rule (proposed): the candidate must beat production on field macro-F1 and Healthy recall, must not drop
any class by more than 5 points on the lab test, and needs your approval. The official PlantDoc test benchmark stays
for you to run as a final sealed check if you wish.

### Step 4 — Potato (needs data decisions from you)
- Download PlantDoc potato early/late blight (206 photos; your OK) for field training and testing of those two classes.
- **Healthy field potato photos are the critical gap.** Options: (a) your own photos / KVK photos, (b) another openly
  licensed field dataset, checked by me before use. Background randomisation alone may help but cannot be proven without
  field healthy photos to test on.
- Potato was trained with Ultralytics (AGPL-3.0). Fine-tuning needs the `ultralytics` package (a download; your OK) and has
  licence implications for a closed-source app. A licence check is recommended first.

### Step 5 — Chilli (blocked until labels are confirmed)
- Confirm with the model makers (or the "chilli-224" dataset) what each class means, especially "White Spot" and "Others".
- Find chilli field photos with verified labels. PlantDoc cannot help (Section 7).
- Until then, keep the "experimental" warning already shown in the app.

### What I expect, honestly
- Earlier experiments suggest healthy field recall can move from 0% to roughly 40–65% with this kind of data, but those
  figures were measured on the photos used for selection, so the true gain is unknown until Step 3.
- A small drop on PlantVillage is possible and will be reported per class. Field accuracy is the priority, as you asked.

---

## 10. What I need from you

1. **Approve or change the plan.** Steps 1–3 (tomato) can start right after approval.
2. OK to **download**: PlantVillage tomato photos for a lab test set; PlantDoc potato photos (206); the `ultralytics`
   package (potato/chilli only).
3. **Field photos** for `data/honest_test/` — the only truly independent test. Even 20–30 per class helps.
4. For potato and chilli: any source of healthy potato field photos, and the chilli class definitions.

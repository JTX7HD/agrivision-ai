# Potato model with PlantVillage lab photos added (2026-12-04)

**Why.** The live potato model (`potato_field_mixed.onnx`) called every healthy potato leaf on a plain lab background
"Late Blight" (0 of 10 in `Leaves/Potato`, 90-99% confidence).

**What was done** (`scripts/train_potato_lab_mixed_model.py`): the live model's recipe (Tanzania field + PlantDoc, same splits)
plus PlantVillage potato lab photos (GitHub `spMohanty/PlantVillage-Dataset`, downloaded with the user's approval). The lab photos
were grouped by look-alike (dHash <= 8) and split about 60/20/20. 30 photos matching `Leaves/Potato` were removed, and 151 photos
in mixed-label look-alike groups were dropped. The 30 `Leaves/Potato` photos were kept as an extra test. `Leaves/Potato` holds 30 photos:
28 PlantVillage and 2 of unknown origin (`earlyblightpotato.jpg`, `potato_sample.jpg`). The pass rule was written
before training. Best round 2 (validation), temperature 0.497.

**Sealed test, run once (Python, website preprocessing):**

| Test photos | Live website model | New model |
|---|---|---|
| Tanzania farm (230) | 225 (97.8%) | 223 (97.0%) |
| PlantDoc field (52) | 35 (67.3%) | 36 (69.2%) |
| PlantVillage lab (372) | 261 (70.2%) | **366 (98.4%)** |
| - of which healthy lab (25) | 0 | **25** |
| Leaves/Potato (30) | 16 | **29** |
| - of which healthy (10) | 0 | **10** |
| Wrong with > 90% confidence, field tests | **6** (2 + 4) | 9 (1 + 8) |

**Pass rule:**
- Tanzania at most 2 fewer: passed.
- PlantDoc at most 2 fewer: passed.
- Healthy lab at least 80%: passed.
- Confidently wrong field answers not more: **FAILED** (9 vs 6).

**Not recommended; the website is unchanged.**

**Likely cause (not tested):** the confidence calibration used all three validation sets. The lab set is easy, so the fitted
temperature (0.497) made the model more sure of itself everywhere, including on hard PlantDoc photos. A retry would calibrate on
field validation only. Because these test photos have now been seen once, a retry's PlantDoc result is less trustworthy
(52 photos, and a 3-photo difference is within noise).

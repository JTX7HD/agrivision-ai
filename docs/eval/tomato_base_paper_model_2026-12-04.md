# Base-paper model for tomato: modified MobileNetV3 with multi-scale input, cross-layer connections and ECA (2026-12-04)

**Paper followed.** R. Rashid, W. Aslam, R. Aziz, G. Aldehim, "A Modified MobileNetv3 Coupled With Inverted Residual and
Channel Attention Mechanisms for Detection of Tomato Leaf Diseases", IEEE Access 13, 2025, doi 10.1109/ACCESS.2025.3550205.
The paper reports 98.77% on PlantVillage (5-fold) and 95.02% on 50 of its own farm photos.

**What we built** (`scripts/tomato_paper_model.py`, our reading of the paper; it gives no exact layer table):
1. Two input scales: 224×224 and a 128×128 copy through the same early MobileNetV3 layers (shared weights); the small-scale map is
   resized and added to the large-scale map.
2. ECA (efficient channel attention, adaptive kernel) after the scale fusion and after the cross-layer fusion.
3. Two cross-layer connections from the 28×28×40 stage into the 14×14×112 stage (1×1 → 3×3 or 5×5 stride 2 → 1×1, with BN and Hswish).
4. Head: global average pooling → fully connected 2096 → 1024 → 512 (sizes as printed in the paper) with one dropout → 10 classes.

**Fair comparison.** Same starting weights as the current tomato field model (`baseline_tomato_mobilenetv3_v2.pth`), same 854
training photos (462 PlantDoc field + 392 PlantVillage lab), same augmentation, seed, two-stage recipe and validation selection rule
(`scripts/train_tomato_field_candidate.py`). Every new part starts as a no-op (checked: identical features to the baseline at the
start). Test photos were used once, after the model was chosen.

**Deviations from the paper (stated so the result is not mistaken for a replication of 98.77%):** layer placement is our
interpretation; new parts start as no-ops; cross-entropy with label smoothing instead of the paper's inconsistent loss/optimiser
description; no Gaussian pre-filter; fixed leak-free splits instead of 5-fold cross-validation; only 392 PlantVillage training photos
(the paper used about 18,800); single training run (one seed).

**Training.** Best round 13, validation selection score 0.700 (current field model: 0.693; earlier retries on the same validation
set scored 0.614 and 0.670, so this gap is noise). A first run stopped at round 11 when the computer ran out of memory (logs kept).

**How much the new parts were used** (`paper_model/new_parts_usage.json`): small-scale blend weight 0.003 (practically unused),
cross-layer branches add about 1% to the deep features, ECA gates stayed between about 0.89 and 1.12. Because the recipe keeps the
early layers frozen, the model's behaviour comes mostly from the larger head, not from the paper's architectural ideas.

**Sealed test (Python, app-style preprocessing; temperature calibrated on validation):**

| Test photos | Website main model | Website healthy-check model | Paper model |
|---|---|---|---|
| PlantVillage lab (84) | 84 (100%) | 84 (100%) | 82 (97.6%) |
| PlantDoc field (98) | **66 (67.3%)** | 62 (63.3%) | 57 (58.2%) |
| Pakistan farm photos (323) | 109 (33.7%) | 133 (41.2%) | **142 (44.0%)** |
| Wrong with > 90% confidence (all) | 19 | 6 | 13 |
| ONNX size | 17.1 MB | 16.9 MB | 31.2 MB |
| CPU time per photo | 20 ms | 14 ms | 26 ms |

**Conclusion.** The paper's model does not beat the current website models: it is clearly worse on the PlantDoc field test
(57 vs 66 right), slightly worse on lab photos, nearly twice the size and slower. It is better on the Pakistan photos, but that set is
45% Leaf Mold with labels that are not expert-checked. Not added to the website.

**Possible next experiment** (not run): unfreeze the early layers so the two-scale and cross-layer parts can actually learn, and/or
keep the pretrained head instead of the paper's large head; ideally with more PlantVillage training photos and several seeds.

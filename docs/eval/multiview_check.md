# Multi-view check ("steadier answers"), 2026-12-21

**Idea.** Show the model the photo and flipped copies of it, and average the class probabilities. Flips are exact copies
of the 224×224 input (`src/services/onnx/multiView.ts`), so the Python check runs exactly what the app does.
V2 = photo + left-right flip; V4 = photo + left-right, up-down and both flips.

**Rule (written and committed before any photo was scored, `scripts/evaluate_multiview.py`).**
- Choose V2 or V4 per crop on validation photos only. Also on validation, keep a "views disagree → not sure" rule only if
  it flags more wrong answers than right ones.
- Then score test photos once. Switch multi-view on only if:
  - right answers are not lower than single view by more than max(1, 0.5 %);
  - wrong answers above 90 % confidence are not more than single view.
- Chilli has no fair held-out photos here, so it stays single view, not measured.

**Second look.** These test photos were already scored once for each model's own release; this is a second use. Never
used `data/benchmark/`. Preprocessing: centre square crop, bilinear resize to 224 (PIL), as in earlier checks.

## Validation (choice)
| Crop | Photos | Single right | V2 right | V4 right | Chosen | Disagree rule |
|---|---|---|---|---|---|---|
| Tomato (PlantDoc + lab) | 182 | 156 | 156 | 157 | V4 | no |
| Potato (Tanzania + PlantDoc) | 284 | 261 | 261 | 261 | V4 (fewer wrong >90 %) | no |
| Banana (Tanzania) | 1,217 | 1,210 | 1,210 | 1,209 | V2 | no |
| Maize (same-source check) | 1,195 | 1,158 | 1,157 | 1,158 | V4 | no |

## Test (run once)
| Crop | Photos | Right: single → multi | Wrong above 90 %: single → multi | Right but now "not sure" | Result |
|---|---|---|---|---|---|
| Tomato (98 field + 84 lab) | 182 | 152 → 152 | 1 → 0 | 10 → 13 | **on** (V4) |
| Potato (230 Tanzania + 52 PlantDoc) | 282 | 260 → 262 | 6 → 7 | 5 → 9 | **off** (rule b failed) |
| Banana (Tanzania) | 1,241 | 1,232 → 1,233 | 2 → 2 | 3 → 4 | **on** (V2) |
| Maize (China, 2 known diseases) | 200 | 151 → 152 | 0 → 0 | 59 → 58 | **on** (V4) |

Maize, photos of 4 diseases the model does not know (400): answered above 90 % 15 → 11; marked "not sure" 216 → 212.

## What this shows
- **The effect is small.** Changes are 0–2 photos per crop, within noise for test sets of this size. The models were
  trained with flip augmentation, so they already answer flipped photos almost the same way.
- Small wins: one fewer confident wrong tomato answer, four fewer confident answers on unknown maize diseases.
- Small cost: tomato 3 more right answers are shown as "not sure", and each scan runs the model 2–4 times.
- It does **not** fix the main weakness, photos unlike the training photos. That needs more field training photos.

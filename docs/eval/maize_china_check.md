# Maize model check (2026-12-06)

Model: `public/models/maize_field_gradcam.onnx` (MobileNetV3-Large, 6 classes, 16.8 MB). Same weights and class scores as the
trained model, plus a Grad-CAM output (`scripts/add_gradcam_output.py`: logits changed by 0.0, Grad-CAM matches an autograd reference).
Class order: 0 Common Rust, 1 Gray Leaf Spot, 2 Healthy, 3 Lethal Necrosis, 4 Northern Leaf Blight, 5 Streak Virus.

## Training photos (all shrunk to 512 px)
- PlantDoc-style leaf set (Project-AgML/corn_maize_leaf_disease, 4,188): Northern Leaf Blight, Common Rust, Gray Leaf Spot, Healthy.
  Mostly clean close-ups.
- Tanzania maize photos (Project-AgML/maize_disease_classification, Mduma and Mayo 2024, CC BY 4.0): 6 of 16 chunks, about 1,170 per
  class: Healthy, Maize Lethal Necrosis, Maize Streak Virus.
- 165 photos that looked like a test photo (same file, or near-copy at any rotation) were dropped from training.
- Held-out check photos for choosing the training round: 15% of the leaf set, and every 5th block of 40 consecutive Tanzania photos.
  These come from the same sources as the training photos, so they are easier than real use (about 0.96 average F1).

## Independent test (run once, nothing changed afterwards)
600 field photos from Anhui, China (Bai 2025, CC BY 4.0). Never trained on. Only two of our six classes are in it.
The pass/fail rule was written before training (`training_artifacts` is not committed; the rule is summarised here).

| | Our model | Best ready-made maize model tried |
|---|---|---|
| Right out of 200 known photos | 151 (75.5%) | 101 (50.5%) |
| Common Rust | 67 / 100 | 14 / 100 |
| Northern Leaf Blight | 84 / 100 | 87 / 100 |
| Wrong answers above 90% confidence | 0 / 200 | 0 / 200 |
| Photos of 4 diseases we do not know, answered above 90% | 15 / 400 | 1 to 43 / 400 (depends on the model) |
| Same unknown photos marked uncertain by the app rule | 216 / 400 | 155 to 277 / 400 |

Rule: at least 101 right and 50 per disease; at most 10 wrong above 90%; at most 43 unknown photos above 90%; every class at least 70%
on the held-out check photos. All four were met.

## Not tested independently
Healthy, Gray Leaf Spot, Lethal Necrosis and Streak Virus are not in the China photos. Their results are only checked on photos from the
same sources as the training photos. Healthy leaves are shown in very different styles by the two sources, so this class is the one to trust
least. Unknown maize diseases are mostly called Common Rust (148 of 400) or Northern Leaf Blight (146 of 400).

## Browser check
66 China photos (50 known, 16 unknown-disease) were run through the real app scan (quality check, leaf detector, maize model, Grad-CAM) in
the browser. On the 50 known photos the answers were identical to the Python test (19/25 Common Rust, 21/25 Northern Leaf Blight in this
sample, 50 of 50 same answer). The leaf detector found a leaf in every photo. No unknown-disease photo was answered above 90% in the browser
sample. The uncertainty rule is the default (below 60% confidence or under 10 points ahead of the second answer).

The model is marked experimental, and maize results show a notice that it knows only these 6 problems.

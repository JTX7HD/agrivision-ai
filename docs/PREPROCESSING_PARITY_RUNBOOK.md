# Phase 2A — Tomato preprocessing and class-index parity

**Purpose:** Establish a reproducible **browser-vs-Python INPUT TENSOR** check before trying to fix the tomato model's poor outdoor classification.

## Grounded baseline

The saved 2026-10-22 benchmark (`data/benchmark/results/benchmark_summary.json`) reports:

- PlantVillage sample: 100/100 (100%) tomato top-1.
- PlantDoc field sample: 29/63 (46.03%) tomato top-1.
- Healthy field images: 0/8 correct.
- Class coverage on PlantDoc: 8 of 10 tomato classes; Spider Mites and Target Spot have zero PlantDoc test support.
- Uncertainty rule missed 17 of 34 incorrect PlantDoc predictions.

These results were **not re-evaluated** or improved by this change.

## What this PR provides

1. `scripts/check_tomato_class_contract.py`: asserts ordered exact label agreement among browser `src/services/onnx/classMapper.ts`, saved benchmark metadata, and the validated domain-adaptation protocol (including per-class index breakdown).
2. `scripts/tests/test_tomato_class_contract.py`: tests that swapped indices/labels cause failures.
3. `scripts/check_preprocessing_parity.py`: transpiles the real `preprocessImageToTensor()` TypeScript module with the repository's installed TypeScript compiler, then runs it directly in Chromium without localhost navigation. Independently generates the same input tensors through Python Pillow/Numpy, using the Python evaluator's center crop, bilinear resize, and ImageNet normalization. Compares 224×224, landscape, portrait, odd-dimension, and fine-texture synthetic images.
4. `.github/workflows/tomato-parity.yml`: runs class contract tests, browser-vs-Python input preprocessing comparisons, and synthetic ONNX sensitivity analysis for relevant pull requests and on manual dispatch. Publishes machine-readable differences as a CI artifact.

**Important:** This is an input-tensor parity check, **not** a cross-runtime ONNX output comparison. Browser Canvas and Pillow resampling need not produce byte-identical results when the image is resized. For no-resize 224×224 synthetic images, the test enforces 1e-5 mean absolute error; resized samples are measured but intentionally **not gated** until we have reviewed their observed numerical differences and associated validation impact. An optional explicit threshold can be passed by the operator.

## Verified CI measurement (2026-11-28)

A completed GitHub Actions run on commit `85be3d3` passed the 10-class contract and five associated tests, as well as the synthetic input preprocessing comparison: [view run](https://github.com/JTX7HD/agrivision-ai/actions/runs/46141671719).

| Synthetic input | Tensor mean absolute error (ImageNet-normalized units) |
| --- | ---: |
| 224×224 without resize | 0.00000007 |
| Landscape 640×480 | 0.00862982 |
| Portrait 480×640 | 0.00889249 |
| Odd landscape 401×300 | 0.00430458 |
| Odd portrait 300×401 | 0.00408136 |
| Fine texture 640×480 | **0.04239302** |

The **no-resize check passed**. No numerical acceptance limit was set for resized images; those results are **diagnostic, not a parity pass**. The fine-texture result demonstrates that Canvas and Pillow resizing are not identical. Whether that causes disease-class differences must be measured separately. The synthetic pictures have no disease ground-truth labels.

The workflow now also runs `scripts/check_tomato_preprocess_sensitivity.py` to feed both tensor variants into **the same** production ONNX model using Python ONNX Runtime CPU, measuring probability differences and top-1 disagreements. This is **not cross-runtime inference parity** (the ONNX runtime remains Python for both versions) and **not real-world accuracy**.

A full follow-up [GitHub Actions run](https://github.com/JTX7HD/agrivision-ai/actions/runs/46141899901) **passed** the synthetic ONNX sensitivity task on the existing production tomato ONNX model SHA-256 `c1b55ccfa1dba3212649880a303d30019d4a4b1fa33fc4b822264297a06c5ab5`. Across six synthetic images, **0/6 pairs changed top-1 class** when switched between the browser and Pillow input tensors, but the largest single class probability difference was **0.1643971 (16.44 percentage points)** for the fine-texture sample. That test runs inference through **Python ONNX Runtime for both tensor variants**, so it isolates input preprocessing differences rather than testing browser/Python inference-provider agreement. None of the synthetic images have disease ground truth, so these numbers **do not validate field accuracy** or justify changing the production preprocessing algorithm without real-image validation.

## Reproduce locally

From the repository root:

```bash
npm ci
python -m pip install numpy pillow playwright onnxruntime
python -m playwright install chromium
python scripts/check_tomato_class_contract.py
python -m unittest discover -s scripts/tests -p test_tomato_class_contract.py
python scripts/check_preprocessing_parity.py --json
python scripts/check_tomato_preprocess_sensitivity.py --json
```

In an environment with a system Chromium installation instead of Playwright's managed browser:

```bash
python scripts/check_preprocessing_parity.py --chromium-path /usr/bin/chromium --json
```

For a controlled explicit resized-input threshold, use for example `--max-resized-mae 0.03` **only after** reviewing CI results; a tighter threshold is not automatically scientific evidence of disease accuracy.

## Interpreting results

- **Class contract fails:** Block classifier changes; repair index and label consistency before any experiments.
- **No-resize parity fails:** Investigate PNG handling, RGB/CHW channel order, tensor creation, or normalization differences.
- **Resized MAE is material:** Investigate Canvas/Pillow interpolation and crop quantization differences. Compare model-output impact using independent *training validation* images, not the held-out benchmark.
- **Parities look good:** Major outdoor accuracy problems are less likely to come from label alignment or simple normalization. Investigate *domain shift*, quality of field labels, insufficient outdoor examples, and uncertainty calibration.

## Next safe step

Run full inference-parity on a separate **internal validation** set with matching ONNX model weights, then test controlled tomato domain adaptation using the existing audited 977-train / 255-validation protocol. Do not use the held-out 163 benchmark images for model selection, threshold tuning, or repeated experimentation. A frozen candidate can be evaluated on held-out data after it is finalized.

This PR changes **no runtime classifiers, model files, crop routing, production thresholds, or benchmark images**.

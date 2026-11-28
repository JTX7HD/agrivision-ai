#!/usr/bin/env python3
"""
Measure how much browser Canvas vs Python Pillow preprocessing changes predictions
from the SAME existing tomato ONNX model. Uses synthetic images only.

This is a sensitivity diagnostic, NOT an accuracy benchmark, and cannot establish
which input path is more accurate for real farm photographs. No model modification,
benchmark image reads, training, or threshold tuning.

Requirements:
    npm ci
    python -m pip install numpy pillow playwright onnxruntime
    python -m playwright install chromium
Usage:
    python scripts/check_tomato_preprocess_sensitivity.py
    python scripts/check_tomato_preprocess_sensitivity.py --json
"""
import argparse
import hashlib
import json
import os
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from playwright.sync_api import sync_playwright

from check_preprocessing_parity import (
    REPO_ROOT,
    TENSOR_SIZE,
    BROWSER_PREPROCESS,
    production_module_data_url,
    png_data_url,
    reference_tensor,
    synthetic_image,
)

MODEL_PATH = REPO_ROOT / "public/models/tomato_mobilenetv3_v2.onnx"
CLASS_COUNT = 10


def probability_vector(output):
    raw = np.asarray(output, dtype=np.float64).ravel()
    if raw.size != CLASS_COUNT or not np.isfinite(raw).all():
        raise ValueError("Tomato ONNX output must have 10 finite class values")
    if abs(float(raw.sum()) - 1.0) < 0.05 and np.all(
        (raw >= -0.01) & (raw <= 1.01)
    ):
        result = raw
    else:
        exps = np.exp(raw - np.max(raw))
        result = exps / exps.sum()
    return result


def infer(session, tensor):
    if tensor.shape != (TENSOR_SIZE,):
        raise ValueError("Expected flat float32 [3, 224, 224] tensor")
    inputs = {session.get_inputs()[0].name: tensor.reshape(1, 3, 224, 224)}
    return probability_vector(session.run(None, inputs)[0])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--json", action="store_true")
    parser.add_argument(
        "--chromium-path", default=os.environ.get("CHROMIUM_EXECUTABLE_PATH"),
        help="Optional system Chromium path"
    )
    args = parser.parse_args()
    if not MODEL_PATH.is_file():
        raise FileNotFoundError(
            f"Production ONNX file missing: {MODEL_PATH}. No replacement will be generated."
        )

    model_hash = hashlib.sha256(MODEL_PATH.read_bytes()).hexdigest()
    session = ort.InferenceSession(
        str(MODEL_PATH), providers=["CPUExecutionProvider"]
    )
    if len(session.get_inputs()) != 1 or len(session.get_outputs()) < 1:
        raise ValueError("Unexpected tomato model IO signature")

    cases = [
        ("no-resize-imagenet", 224, 224, "imagenet", False),
        ("landscape", 640, 480, "imagenet", False),
        ("portrait", 480, 640, "imagenet", False),
        ("odd-landscape", 401, 300, "imagenet", False),
        ("odd-portrait", 300, 401, "imagenet", False),
        ("fine-texture", 640, 480, "imagenet", True),
    ]

    module_url = production_module_data_url()
    with sync_playwright() as playwright:
        kwargs = {"headless": True}
        if args.chromium_path:
            kwargs["executable_path"] = args.chromium_path
        browser = playwright.chromium.launch(**kwargs)
        try:
            page = browser.new_page()
            page.goto("about:blank")
            results = []
            for name, width, height, normalization, checker in cases:
                image = synthetic_image(width, height, checker=checker)
                python_tensor = reference_tensor(image, normalization)
                browser_values = page.evaluate(
                    BROWSER_PREPROCESS,
                    {
                        "dataUrl": png_data_url(image),
                        "normalization": normalization,
                        "moduleUrl": module_url
                    },
                )
                browser_tensor = np.asarray(browser_values, dtype=np.float32)
                if browser_tensor.shape != (TENSOR_SIZE,):
                    raise ValueError(f"Browser tensor shape mismatch in {name}")

                python_probs = infer(session, python_tensor)
                browser_probs = infer(session, browser_tensor)
                difference = np.abs(python_probs - browser_probs)
                python_class = int(np.argmax(python_probs))
                browser_class = int(np.argmax(browser_probs))

                results.append({
                    "case": name,
                    "dimensions": [width, height],
                    "same_top1_class": python_class == browser_class,
                    "python_top1_class_index": python_class,
                    "browser_top1_class_index": browser_class,
                    "python_top1_probability": round(float(python_probs[python_class]), 6),
                    "browser_top1_probability": round(float(browser_probs[browser_class]), 6),
                    "probability_mean_abs_difference": round(float(difference.mean()), 7),
                    "probability_max_abs_difference": round(float(difference.max()), 7),
                    "input_mean_abs_difference": round(
                        float(np.abs(python_tensor - browser_tensor).mean()), 7
                    )
                })
        finally:
            browser.close()

    report = {
        "purpose": "Synthetic-image ONNX sensitivity to different preprocessing",
        "model": "tomato_mobilenetv3_v2.onnx",
        "model_sha256": model_hash,
        "uses_heldout_benchmark": False,
        "tests_field_accuracy": False,
        "browser_and_python_inference_provider": "Python onnxruntime CPU (same model)",
        "class_count": CLASS_COUNT,
        "synthetic_images": len(results),
        "top1_disagreements": sum(not x["same_top1_class"] for x in results),
        "max_probability_abs_difference": max(
            x["probability_max_abs_difference"] for x in results
        ),
        "cases": results,
    }

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print("AgriVision tomato ONNX preprocessing sensitivity (SYNTHETIC ONLY)")
        print("Model SHA-256:", model_hash)
        for row in results:
            print(
                f"  {row['case']:22s}: top-1 class "
                f"{row['python_top1_class_index']} vs {row['browser_top1_class_index']}, "
                f"probability max delta {row['probability_max_abs_difference']:.5f}"
            )
        print(f"Top-1 disagreements: {report['top1_disagreements']}/{len(results)}")
        print("This does not measure correctness or prediction accuracy on field images.")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"Sensitivity analysis failed: {exc}", file=sys.stderr)
        sys.exit(1)

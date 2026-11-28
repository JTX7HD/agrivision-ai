#!/usr/bin/env python3
"""
Compare the *actual Vite-served browser preprocessing module* against the
Pillow/Numpy reference used by scripts/evaluate_benchmark.py.

Requires: npm dependencies, Python pillow/numpy/playwright, and Playwright Chromium.
Uses only deterministic synthetic PNGs: NEVER samples or tunes on final benchmark.
Does not load or run ONNX model weights and does not alter production code.

Install:
    npm ci
    python -m pip install numpy pillow playwright
    python -m playwright install chromium
Run:
    python scripts/check_preprocessing_parity.py
    python scripts/check_preprocessing_parity.py --json
    python scripts/check_preprocessing_parity.py --max-resized-mae 0.03
"""
import argparse
import base64
import io
import json
import os
import subprocess
import sys
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

import numpy as np
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SERVER_URL = "http://127.0.0.1:4189"
TENSOR_SIZE = 3 * 224 * 224

# This implementation deliberately matches the current Python evaluation script.
# Keep it independent of browser code to expose rather than hide discrepancies.
def reference_tensor(image, normalization):
    rgb = image.convert("RGB")
    width, height = rgb.size
    if width / height > 1:
        sw, sh = height, height
        sx, sy = (width - height) / 2.0, 0
    else:
        sw, sh = width, width
        sx, sy = 0, (height - width) / 2.0
    crop = rgb.crop((sx, sy, sx + sw, sy + sh))
    resized = crop.resize((224, 224), Image.Resampling.BILINEAR)
    chw = np.transpose(np.asarray(resized, dtype=np.float32) / 255.0, (2, 0, 1))
    if normalization == "imagenet":
        mean = np.asarray([0.485, 0.456, 0.406], dtype=np.float32)[:, None, None]
        std = np.asarray([0.229, 0.224, 0.225], dtype=np.float32)[:, None, None]
        chw = (chw - mean) / std
    elif normalization != "unit":
        raise ValueError("Unsupported normalization: " + normalization)
    return np.asarray(chw, dtype=np.float32).reshape(-1)


def synthetic_image(width, height, checker=False):
    x = np.arange(width, dtype=np.float32)[None, :] / max(1, width - 1)
    y = np.arange(height, dtype=np.float32)[:, None] / max(1, height - 1)
    x = np.broadcast_to(x, (height, width))
    y = np.broadcast_to(y, (height, width))
    r = 16 + 180 * x + 40 * y
    g = 25 + 130 * y + 50 * (1 - x)
    b = 20 + 90 * (1 - x) + 85 * (1 - y)
    if checker:
        pattern = ((np.arange(height)[:, None] // 3
                    + np.arange(width)[None, :] // 3) % 2) * 70
        r = r + pattern
        g = g - pattern / 2
        b = b + pattern / 3
    pixels = np.stack((r, g, b), axis=-1)
    return Image.fromarray(np.clip(pixels, 0, 255).astype(np.uint8), mode="RGB")


def png_data_url(image):
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")


def server_available(url):
    try:
        with urlopen(url, timeout=2) as response:
            return 200 <= response.status < 400
    except (OSError, URLError):
        return False


@contextmanager
def vite_server(url, start):
    if not start:
        if not server_available(url):
            raise RuntimeError("Vite server is not running at " + url)
        yield
        return
    # Strict port avoids accidentally testing another Vite instance or app.
    if server_available(url):
        raise RuntimeError(
            "Port already in use: " + url +
            ". Stop that server or use --no-start-server to test an intentional instance."
        )
    from urllib.parse import urlparse
    parsed = urlparse(url)
    if parsed.hostname not in ("127.0.0.1", "localhost") or parsed.port is None:
        raise RuntimeError("Auto-start mode requires localhost URL with an explicit port")
    command = ["npm", "run", "dev", "--", "--host", parsed.hostname,
               "--port", str(parsed.port), "--strictPort"]
    process = subprocess.Popen(
        command, cwd=REPO_ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT
    )
    try:
        for _ in range(120):
            if process.poll() is not None:
                raise RuntimeError("Vite exited during startup; run 'npm ci' and check npm run dev")
            if server_available(url):
                break
            time.sleep(0.25)
        else:
            raise RuntimeError("Vite did not start within 30 seconds")
        yield
    finally:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)


@contextmanager
def lightweight_parity_page():
    """
    Create a temporary minimal Vite HTML entry page so browser parity testing
    does not wait for the application's heavy React/ONNX imports to finish.
    The page is removed even if Chromium/Vite fails.
    """
    filename = f"__agrivision_parity_harness_{os.getpid()}.html"
    temporary_path = REPO_ROOT / filename
    if temporary_path.exists():
        raise RuntimeError(f"Refusing to replace existing parity page: {temporary_path}")
    temporary_path.write_text(
        "<!doctype html><html lang='en'><head><meta charset='UTF-8'>"
        "<title>AgriVision preprocessing parity harness</title></head>"
        "<body><main>Browser preprocessing parity harness</main></body></html>",
        encoding="utf-8",
    )
    try:
        yield filename
    finally:
        temporary_path.unlink(missing_ok=True)


# This imports the production TypeScript module through Vite. The evaluated
# tensor is from actual Chromium Canvas, NOT a JS reimplementation in this test.
BROWSER_PREPROCESS = """async ({ dataUrl, normalization }) => {
  const module = await import('/src/services/onnx/imagePreprocessor.ts');
  const tensor = await module.preprocessImageToTensor(dataUrl, 224, 224, normalization);
  return Array.from(tensor);
}"""


def compare(browser_page, case, width, height, normalization, checker=False):
    img = synthetic_image(width, height, checker=checker)
    python_tensor = reference_tensor(img, normalization)
    browser_values = browser_page.evaluate(
        BROWSER_PREPROCESS,
        {"dataUrl": png_data_url(img), "normalization": normalization},
    )
    browser_tensor = np.asarray(browser_values, dtype=np.float32)
    if browser_tensor.shape != (TENSOR_SIZE,):
        raise AssertionError(
            f"{case}: incorrect browser tensor length {browser_tensor.shape}"
        )
    if not np.isfinite(browser_tensor).all():
        raise AssertionError(f"{case}: non-finite browser tensor values")
    differences = np.abs(python_tensor - browser_tensor)
    return {
        "case": case,
        "dimensions": [width, height],
        "normalization": normalization,
        "mean_abs_error": round(float(differences.mean()), 8),
        "p95_abs_error": round(float(np.percentile(differences, 95)), 8),
        "max_abs_error": round(float(differences.max()), 8),
        "fraction_above_0_05": round(float((differences > 0.05).mean()), 6),
        "resized": width != 224 or height != 224,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--server-url", default=DEFAULT_SERVER_URL)
    parser.add_argument("--no-start-server", action="store_true",
                        help="Connect to an existing trusted Vite dev server")
    parser.add_argument("--chromium-path", default=os.environ.get("CHROMIUM_EXECUTABLE_PATH"),
                        help="Optional system Chromium path (otherwise Playwright's browser)")
    parser.add_argument("--max-resized-mae", type=float,
                        help="Optional explicit failure threshold for resized-image mean absolute error")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    if args.max_resized_mae is not None and args.max_resized_mae < 0:
        parser.error("--max-resized-mae must be >= 0")

    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        raise SystemExit(
            "Missing playwright: python -m pip install playwright && "
            "python -m playwright install chromium"
        ) from exc

    cases = [
        ("square-no-resize-imagenet", 224, 224, "imagenet", False),
        ("square-no-resize-unit", 224, 224, "unit", False),
        ("landscape", 640, 480, "imagenet", False),
        ("portrait", 480, 640, "imagenet", False),
        ("odd-landscape", 401, 300, "imagenet", False),
        ("odd-portrait", 300, 401, "imagenet", False),
        ("fine-texture-stress", 640, 480, "imagenet", True),
    ]
    with lightweight_parity_page() as page_name:
        with vite_server(args.server_url, start=not args.no_start_server):
            with sync_playwright() as playwright:
                kwargs = {"headless": True}
                if args.chromium_path:
                    kwargs["executable_path"] = args.chromium_path
                browser = playwright.chromium.launch(**kwargs)
                try:
                    page = browser.new_page()
                    # Navigate to an empty Vite-served page rather than the React
                    # application, which may block on unrelated imports/loaders.
                    parity_url = args.server_url.rstrip("/") + "/" + page_name
                    page.goto(parity_url, wait_until="domcontentloaded", timeout=30000)
                    results = [
                        compare(page, name, width, height, normalization, checker)
                        for name, width, height, normalization, checker in cases
                    ]
                finally:
                    browser.close()

    # Direct 224x224 images should agree apart from tiny Float32 rounding;
    # resized images may differ because Canvas and PIL resampling is different.
    identity_pass = all(row["mean_abs_error"] <= 0.00001
                        for row in results if not row["resized"])
    resized_pass = (
        args.max_resized_mae is None or all(
            row["mean_abs_error"] <= args.max_resized_mae
            for row in results if row["resized"]
        )
    )
    report = {
        "kind": "browser_vs_python_input_tensor_parity",
        "uses_production_browser_module": True,
        "uses_heldout_benchmark": False,
        "runs_onnx_inference": False,
        "identity_pass": identity_pass,
        "resized_pass": resized_pass,
        "resized_mae_limit": args.max_resized_mae,
        "cases": results,
    }
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print("AgriVision AI browser/Python preprocessing parity (synthetic PNGs)")
        for row in results:
            print(
                f"  {row['case']:28s} mean_abs={row['mean_abs_error']:.6f} "
                f"p95={row['p95_abs_error']:.6f} max={row['max_abs_error']:.6f}"
            )
        print("No-resize mathematical parity:", "PASS" if identity_pass else "FAIL")
        print("Resized-image parity:",
              ("NOT GATED (diagnostic only)" if args.max_resized_mae is None
               else "PASS" if resized_pass else "FAIL"))
        print("This test does not establish model-output or field-accuracy parity.")
    return 0 if identity_pass and resized_pass else 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as error:
        print(f"Preprocessing parity test could not run: {error}", file=sys.stderr)
        sys.exit(2)

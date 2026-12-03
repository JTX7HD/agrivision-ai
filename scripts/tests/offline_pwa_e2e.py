#!/usr/bin/env python3
"""Browser E2E: first-time PWA setup, genuine cache verification, then an offline leaf scan.

Requires a built Vite preview running at http://127.0.0.1:4173 and Playwright Chromium.
Does not use benchmark images or modify production models.
"""
import os
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
URL = os.environ.get("OFFLINE_E2E_URL", "http://127.0.0.1:4173")
TIMEOUT_MS = 180_000


def wait_for_preview():
    for _ in range(60):
        try:
            with urllib.request.urlopen(URL, timeout=2) as response:
                if response.status == 200:
                    return
        except Exception:
            time.sleep(1)
    raise RuntimeError(f"Vite preview not available at {URL}")


def main():
    wait_for_preview()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True, args=["--disable-dev-shm-usage"])
        context = browser.new_context(viewport={"width": 1280, "height": 900}, service_workers="allow")
        page = context.new_page()
        page.on("pageerror", lambda exc: print(f"PAGE ERROR: {exc}", file=sys.stderr))
        try:
            page.goto(URL, wait_until="domcontentloaded")
            page.wait_for_function("() => navigator.serviceWorker?.controller != null", timeout=45_000)
            page.get_by_role("button", name="Offline", exact=True).click()
            page.get_by_role("heading", name="Download for Offline Use").wait_for()

            packs = page.locator('section[aria-label="Download crop packs"] > div')
            assert packs.count() == 3, "Expected Tomato, Potato and Chilli offline packs"

            # Every crop receives its own classifier, plus the cached shared YOLO detector.
            for index, label in enumerate(("Tomato", "Potato", "Chilli")):
                tile = packs.nth(index)
                print(f"Preparing {label} offline pack...", flush=True)
                tile.get_by_role("button", name="Download offline pack").click()
                tile.get_by_text("Ready offline", exact=True).wait_for(timeout=TIMEOUT_MS)
                tile.get_by_role("button", name=f"Scan {label} leaf").wait_for()
                print(f"  {label}: ready offline", flush=True)

            # Inspect caches before cutting connectivity.
            cache_check = page.evaluate("""async () => {
              const models = await caches.open('agrivision-models-v1');
              const assets = await caches.open('agrivision-assets-v3');
              const shell = await caches.open('agrivision-shell-v3');
              return {
                models: (await models.keys()).map(x => new URL(x.url).pathname),
                assets: (await assets.keys()).map(x => new URL(x.url).pathname),
                shell: !!(await shell.match('/'))
              };
            }""")
            assert cache_check["shell"], "App shell was not cached"
            for model in (
                "tomato_mobilenetv3_v2.onnx", "potato_disease.onnx",
                "chilli_disease.onnx", "yolo11n_leaf_v1_best.onnx"
            ):
                assert any(model in path for path in cache_check["models"]), f"Missing cached {model}"
            assert any(path.endswith(".wasm") for path in cache_check["assets"]), "No offline WASM runtime cached"
            print("Cached app shell, JS/CSS/WASM and all 4 required models.", flush=True)

            # No network after this point, including on navigation and model initialization.
            context.set_offline(True)
            page.reload(wait_until="domcontentloaded", timeout=30_000)
            page.get_by_role("heading", name="Download for Offline Use").wait_for(timeout=30_000)
            packs = page.locator('section[aria-label="Download crop packs"] > div')
            for index in range(3):
                packs.nth(index).get_by_text("Ready offline", exact=True).wait_for(timeout=20_000)
            print("All three packs remain ready after offline hard reload.", flush=True)

            # Genuine offline scan with a repository sample photo, not benchmark data.
            page.get_by_role("button", name="Scan Tomato leaf").click()
            page.locator('input[type="file"]').first.set_input_files(
                str(ROOT / "public" / "samples" / "tomato_sample.jpg")
            )
            page.get_by_role("button", name="Check My Leaf", exact=False).click(timeout=20_000)
            page.wait_for_url("**/#/results", timeout=TIMEOUT_MS)
            print("PASS: real Tomato YOLO + classification scan completed offline.", flush=True)
        finally:
            context.close()
            browser.close()


if __name__ == "__main__":
    main()

# AgriVision AI — Audit: Mobile, Chatbot, Models (2026-12-03)

This is an inspection report only. **No production model, dataset or chatbot code was changed.**
`data/benchmark/` was not opened, listed or used.

How to read the labels:
- **Measured**: I ran it and saw the result.
- **Read in code**: I found it by reading the source, but have not yet tested it on a real phone.
- **Not verified**: a claim in the project that I could find no evidence for.

---

## 1. Summary in plain words

1. **Two of the three models make serious mistakes on simple photos.**
   - The potato model called **all 10 healthy potato leaves "Late Blight"**, at over 90% confidence.
   - The chilli model got only **31 of 81** chilli photos right.
   - The tomato model did well on clean photos but, per earlier project tests, only about **46% on real field photos**.
2. **The app shows accuracy numbers for potato and chilli that nothing in the project backs up.**
3. **The chatbot's knowledge base gives exact pesticide doses with no source**, even though the app says it "does not prescribe chemical dosages".
4. **Offline use does not work.** The service worker is switched off on purpose, but the home page says analysis "runs on your phone".
5. **The camera preview probably shows a black screen the first time** (code bug, not yet tested on a phone).
6. The chatbot accepts the user's language but **always answers in English**.
7. My UI redesign earlier in this session **stopped using 19 translated labels** (most on the results page), so those now show only in English. I will fix this first.

---

## 2. Mobile (Android and iPhone)

| # | Finding | Evidence | Impact |
|---|---|---|---|
| M1 | Camera preview likely black on first open. `startCamera` attaches the camera stream only if the `<video>` element exists, but that element is created only *after* the camera turns on. | Read in code: `src/hooks/useCameraStream.ts` | Farmers can't take a photo in the app and must use upload instead |
| M2 | Camera may stay on after leaving the page (cleanup uses an out-of-date reference) | Read in code: same file | Battery drain; the "camera in use" light stays on |
| M3 | No offline mode: `index.html` actively unregisters service workers; `public/sw.js` is never used | Read in code | Every visit needs internet; in poor-signal fields the app fails |
| M4 | Large first download for one tomato scan: about **47 MB of models** (classifier 17.1, YOLO leaf detector 10.6, SAM 11.0 + 8.7) plus about 13.6 MB of AI runtime | Measured (file sizes) | Slow and expensive on mobile data; may crash low-memory phones |
| M5 | The YOLO leaf detector and SAM run on every scan, but they only feed the diagnostics view. The diagnosis itself uses the full photo. | Read in code: `pipelineOrchestrator.ts` | About 20 MB of extra download and several seconds of extra work per scan, for no change in the answer |
| M6 | The AI runtime files load from an external CDN (jsDelivr), pinned to 1.29.0, while `package.json` allows newer versions | Read in code: `modelLoader.ts` | If the CDN is blocked or the versions drift, analysis fails |
| M7 | No download progress while models load | Read in code | On slow networks the app looks frozen |
| M8 | Full-size phone photos (often 12+ MP) are copied as data URLs several times | Read in code | Memory pressure; iPhones may reload the tab |
| M9 | Home screen install: the manifest has only an SVG icon; no `apple-touch-icon` or iOS PWA tags | Read in code | iPhone home-screen icon is a blank screenshot; some Android launchers show a generic icon |
| M10 | Home page says "Analysis runs on your phone" with an offline icon | Read in code | Misleading until M3 is fixed |

Already good: the layout is responsive (checked at phone width during the redesign), the bottom navigation respects the iPhone safe area, and inference itself is fast: **3–7 ms per image** on this PC's CPU (Measured). Phones will be slower. Model *download* is the real bottleneck.

---

## 3. AgriChat chatbot

How it works today:
1. Your question plus a summary of the latest scan (crop, disease, confidence, "uncertain" flag, runner-up) is sent to `/api/agrichat`.
2. The server picks matching entries from `src/data/diseasesData.ts` by keyword.
3. If a Gemini or OpenAI key is configured, an AI model writes the answer using those entries. Otherwise the entry text is returned directly ("Offline KB" mode).

Good things already in place:
- It is connected to the real scan result.
- It warns when a scan is uncertain.
- It strips image data and limits message size.
- It has a rate limit and falls back to the knowledge base if the AI service fails.

| # | Finding | Evidence | Impact |
|---|---|---|---|
| C1 | **Unsourced pesticide doses in the knowledge base**, e.g. "copper oxychloride (2 g/L)", "carbendazim (1 g/L)", "imidacloprid (0.5 mL/L)", "propiconazole (0.5 mL/L)", "thiram (2 g/kg seed)". All are in chilli entries. | Read in code: `diseasesData.ts` lines ~346–504 | Contradicts the app's own safety promise. The doses are not checked against Indian label approvals (CIB&RC). Wrong doses harm crops, people and soil. |
| C2 | No entry has a real source. Every citation says "AgriVision Curated Pathology Knowledge Base". | Read in code: `knowledgeBase.ts` | Farmers and reviewers can't check the advice |
| C3 | The language is sent to the server but **ignored**. Disease information has **no translations** at all (no locale file contains disease text). | Read in code | Non-English farmers get English answers |
| C4 | Answers contain `**bold**` markers, but the chat shows plain text, so farmers see raw asterisks | Read in code: `api/agrichat.ts` + `AgriChatPanel.tsx` | Looks broken |
| C5 | When an AI key is used, nothing checks the AI's reply for invented doses or chemicals; the rules exist only as instructions to the AI | Read in code | Instructions alone don't guarantee safety |
| C6 | The chatbot never sees the top-3 probabilities or the photo-quality result, so it can't explain *why* the scan is unsure | Read in code | Weaker explanations |
| C7 | The knowledge base covers maize and "pepper", which the app cannot scan | Read in code | Can confuse keyword matching |
| C8 | Kisan Call Centre numbers (1800-180-1551) appear in the data | Not verified by me | Should be confirmed against an official government page before relying on them |

---

## 4. Models: accuracy, data and pipeline

### 4.1 What I ran

`scripts/sanity_eval_images_library.py` runs the three **production** models, read-only, on the local `Images/` library. That library has about 10 photos per class, 217 in total. Preprocessing copies the app: centre-crop then resize to 224. Tomato uses ImageNet normalisation; potato and chilli use 0–1 scaling.

**Important caveats:**
- About 10 photos per class is far too few for reliable percentages; one photo changes a class result by 10 points.
- The README says these photos come from public sets (PlantVillage, PlantDoc, Mendeley). The models may have been **trained on some of the same photos**, so good scores here may be too optimistic.
- This is a **sanity check, not an independent test**.

### 4.2 Results (Measured, app-style centre crop)

**Tomato: 90 / 106 correct (84.9%)**

| Class | Correct | Class | Correct |
|---|---|---|---|
| Bacterial Spot | 10/10 | Spider Mites | 8/10 |
| Early Blight | 8/10 | Target Spot | 10/10 |
| Late Blight | 11/12 | Yellow Leaf Curl | 11/11 |
| Leaf Mold | 8/10 | Mosaic Virus | 8/11 (3 called Yellow Leaf Curl) |
| Septoria | 10/11 | **Healthy** | **6/11** (3 called Mosaic Virus) |

**Potato: 20 / 30 correct (66.7%)**

| Class | Correct |
|---|---|
| Early Blight | 10/10 |
| Late Blight | 10/10 |
| **Healthy** | **0/10: all called Late Blight, all above 90% confidence** |

I checked that this is not a colour-order bug: feeding the colours in BGR order instead of RGB gives the same 0/10. The test photos are clean, single healthy potato leaves.

**Chilli: 31 / 81 correct (38.3%)**

| Class | Correct | Class | Correct |
|---|---|---|---|
| Bacterial Spot | 1/10 | Nutrient Deficiency | 6/10 |
| Cercospora | 0/10 | Others | 9/11 |
| Leaf Curl Virus | 3/10 | Powdery Mildew | 8/10 |
| Healthy | 4/10 (6 called "Others") | White Spot / Anthracnose | 0/10 (7 called Leaf Curl) |

Half of the chilli mistakes (25 of 50) had confidence above 90%. So **confidence alone cannot be trusted to catch errors**.

Stretch-resize instead of centre-crop changed results by only 1–3 photos, so cropping is not the main problem.

### 4.3 Earlier project evidence (from docs, not re-run)

- **Tomato:** `docs/FIELD_ACCURACY_AUDIT_2026-11-15.md` reports:
  - 100/100 on PlantVillage, but **29/63 (46%) on PlantDoc field photos**, and **0/8 healthy field leaves**.
  - The "uncertain" rule caught only 17 of 34 wrong answers.
  - Target Spot and Spider Mites had no field test photos at all.
  - 5 duplicate images were found between a training split and the test set.
- **Tomato candidate model** (`training_artifacts/experiments/phase_c_3_6_4`): 52% field vs 46% baseline, but 98% vs 100% on PlantVillage. It was never promoted, correctly.

### 4.4 Data, training and pipeline findings

| # | Finding | Evidence |
|---|---|---|
| D1 | Displayed accuracy for **potato (98.4% / 96.8%)** and **chilli (95% / 92%)** has no source anywhere in the repo | Not verified; hard-coded in `cropAdapters.ts` |
| D2 | Potato and chilli are third-party models (KrishokTech, Ultralytics YOLO26). There are no training data, scripts or validation reports here, so overfitting or leakage cannot be checked | Measured: read from the model's own metadata |
| D3 | The chilli README lists the classes in the wrong order. The app's order is correct (matches the model's built-in names). | Measured |
| D4 | Model licence metadata says **AGPL-3.0** (Ultralytics) for the potato, chilli and leaf-detector models; the README says Apache-2.0 | Measured. This matters if the app is commercial or closed-source; get proper licence advice. |
| D5 | **Class imbalance:** can't be measured for potato/chilli (no training data). For tomato, earlier docs show field data is tiny and missing whole classes. | Docs |
| D6 | The browser resizes in one step with the canvas's default smoothing, while Python uses PIL bilinear. Earlier project work measured small but real differences. | Docs (phase_c parity experiments) |
| D7 | No "is this the right crop / is this a leaf?" check before classification, apart from the YOLO leaf gate. Chilli's "Others" class partly does this. | Read in code |

---

## 5. Prioritised improvement plan

Each stage is small, can be tested on its own and does not touch production models or datasets. I will do **one stage at a time** and show you the result before moving on.

### Stage 1: Honesty and safety fixes (small, low risk), recommended first
1. Put back the 19 translated labels my redesign dropped, so other languages work fully again.
2. Replace the unsupported potato/chilli accuracy numbers with "Not independently tested yet". Show the tomato field result honestly ("about 46% on field photos").
3. Add a clear warning on potato and chilli results: "This model is still being evaluated. Confirm with an expert."
4. **Remove exact pesticide doses** from the knowledge base. Replace them with "Ask your local KVK/agriculture officer for an approved product and dose". Chemical *names* can stay only once they have a source.
5. Fix the chat's raw `**` asterisks.
6. Change the "runs on your phone / offline" text to match reality.
7. Fix the camera black-screen and camera-stays-on bugs, then test with a real camera.

### Stage 2: Mobile reliability
1. Serve the AI runtime from our own site instead of the CDN.
2. Turn on a proper service worker: cache the app, models and runtime after the first visit, and show "Ready offline" only when that is actually true.
3. Show model download progress ("Downloading tomato model, 9 of 17 MB").
4. Shrink photos to about 1024 px before analysis (less memory, same result for the 224-px classifier).
5. Run SAM only when the user opens the diagnostics view. This saves about 20 MB and several seconds per scan.
6. Add PNG home-screen icons and iPhone tags.
7. Test on one real Android and one real iPhone (needs your help with a phone).

### Stage 3: A trustworthy farmer chatbot
1. Rebuild the knowledge base so every fact has a named source (for example ICAR, TNAU Agritech Portal or state agricultural university guides) with a link and a "last checked" date. Facts without a source are removed.
2. Give the chatbot the top-3 predictions, the uncertainty reason and the photo-quality check, so it can explain "why the AI thinks this" in plain words.
3. Add a safety filter on every AI answer that blocks doses, units and unapproved chemicals before the farmer sees them.
4. Language support:
   - Ask the AI to reply in the farmer's chosen language.
   - For the offline mode, translate the knowledge base, starting with Hindi and a few major languages, and have it checked by a fluent speaker.
5. Add automatic tests: "never outputs a dose", "always mentions uncertainty", "cites a source".

### Stage 4: Model accuracy (evaluation first, no production changes)
1. **Build an honest test set:**
   - Use real field photos with known sources and licences, checked for duplicates against public training sets (exact and near-duplicate hashes).
   - Aim for at least 30 photos per class.
   - Keep it separate from training.
2. Re-run the per-class report (recall, precision, F1, confusion table, calibration) on that set for all three models.
3. **Potato:** investigate the "healthy = late blight" failure. Train a *candidate* model in a separate experiment folder (never overwriting production) and compare side by side.
4. **Chilli:** same approach. The current model should probably be labelled "experimental" in the app until a candidate beats it on the honest test set.
5. **Tomato:**
   - Improve field accuracy (more field photos, especially healthy leaves).
   - Use stronger augmentation.
   - Re-tune the "uncertain" rule so it catches more wrong answers.
6. Make browser and Python preprocessing identical, and add a parity test.
7. Promote any new model only after it beats production on the honest test set, with your approval.

---

## 6. What I could not check

- A real Android or iPhone (camera, install, memory, speed on a phone).
- The live AI chatbot: no API key is configured here, so only the offline knowledge-base mode was observed.
- Potato and chilli training data, so overfitting and leakage cannot be measured for them.
- `data/benchmark/`, deliberately excluded.

# LeafSight

**Plant disease detection that runs in your browser, works offline, and tells you when it is not sure.**

LeafSight (formerly AgriVision AI) is a Progressive Web App for smallholder farmers. Take a close-up photo of a leaf and the app names the likely disease, shows *where on the leaf* it looked (Grad-CAM heatmap), and gives plain-language care steps. The vision models run on the device with ONNX Runtime Web, so a scan needs no server and no data connection once the app is installed.

**Live app:** https://agrivision-sepia.vercel.app

> Built as a final-year B.Tech project (Computer Science & Engineering, Amal Jyothi College of Engineering).

---

## What it does

- **Scans leaves for 5 crops:** tomato, potato, maize, banana and chilli.
- **Refuses photos that are not a leaf.** A small trained leaf-or-not check (MobileNetV3) runs before any disease model, so selfies and scenery are rejected instead of getting a made-up diagnosis. On a held-out test it accepted 99.0% of real leaf photos and refused 99.96% of 2,500 everyday photos.
- **Explains its answer** with Grad-CAM (and LIME) heatmaps, a second-best guess, and an "unclear" result when confidence is low.
- **Diagnosis report:** save a printable PDF of any result (uses the browser's *Save as PDF*, so Hindi and other scripts render correctly).
- **Care-plan reminders:** export the next check to your phone calendar (`.ics`, works offline).
- **Plant diary** to track a plant's scans over time.
- **AgriChat:** a farm-advisor chatbot (Gemini 2.0 Flash with a GPT-4o-mini fallback, served by Vercel serverless functions) with an offline, knowledge-base-grounded fallback and a safety filter.
- **23 interface languages.**

## How a scan works

```
photo ─► quality + colour check ─► leaf-or-not gate ─► YOLO11n leaf detection
      ─► (optional) MobileSAM segmentation ─► MobileNetV3 crop classifier
      ─► Grad-CAM / LIME explanation ─► result, care steps, PDF report
```

| Stage | Model | File |
|---|---|---|
| Leaf-or-not gate | MobileNetV3-Large | `public/models/leaf_gate_v2.onnx` |
| Leaf detection | YOLO11n | `public/models/yolo11n_leaf_v1_best.onnx` |
| Segmentation (optional) | MobileSAM | `public/models/mobile_sam.*.onnx` |
| Disease classifiers | MobileNetV3 (one per crop, Grad-CAM exported) | `public/models/*_gradcam.onnx`, `chilli_disease.onnx` |

Everything above runs client-side. Only AgriChat and optional correction uploads call the serverless API in `api/`.

## Honest accuracy

A model that scores 100% on lab photos can still fail in the field, so this repo measures both and publishes the gap rather than hiding it.

- **Tomato:** 66/66 on PlantVillage (lab photos) but only 21/34 (62%) on PlantDoc (real field photos). That is a small field sample, so treat it as a warning sign, not a precise rate.
- **Banana:** 1,232/1,241 (99.3%) on a single-source test (Tanzania photos only); not yet validated on an independent source.
- Several attempts to improve tomato and potato, and two attempts at a rice model, **did not meet their pre-registered adoption rules and were not shipped**. Rice was removed from the app for that reason.

Evaluation write-ups, with data-leakage checks, per-class F1, confusion matrices and calibration, are in [`docs/`](docs/) (start with [`docs/STAGE4_MODEL_EVALUATION_2026-12-03.md`](docs/STAGE4_MODEL_EVALUATION_2026-12-03.md) and [`docs/DOMAIN_SHIFT_INVESTIGATION_2026-12-03.md`](docs/DOMAIN_SHIFT_INVESTIGATION_2026-12-03.md)). Reproducible training and evaluation scripts are in [`scripts/`](scripts/).

**Limits to know about:** the app is a decision aid, not a diagnosis. It is only as good as its training photos. AgriChat answers any question, including pesticide names and doses, and those answers are not checked; always confirm with a local agriculture officer and follow the product label before treating a crop.

## Tech stack

| Area | Tools |
|---|---|
| Front end | React 19, TypeScript, Vite, Tailwind CSS v4, Three.js (home page) |
| In-browser ML | ONNX Runtime Web (WASM), service-worker model caching |
| Training / evaluation | PyTorch, ONNX export, Grad-CAM, LIME, scikit-learn-style metrics |
| Back end | Vercel serverless functions, Supabase |
| LLM | Gemini 2.0 Flash, GPT-4o-mini fallback |

## Run it locally

```bash
git clone https://github.com/JTX7HD/agrivision-ai.git
cd agrivision-ai
npm install
npm run dev
```

Open the address Vite prints (default `http://localhost:5173`). The first scan downloads the model files for the chosen crop and caches them for offline use.

To use AgriChat's live LLM and the corrections backend locally, copy `.env.example` to `.env.local` and fill in your own keys (`GROQ_API_KEY` and `OPENROUTER_API_KEY` have free plans; also `GEMINI_API_KEY`, `OPENAI_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`). Without them the app still works, and the chat answers from its built-in knowledge base.

```bash
npm run build     # type-check + production build
npm run lint
npx tsx scripts/test_leaf_gate.ts   # example test script (more in scripts/)
```

## Repository map

```
src/            React app, ONNX pipeline, report/diary/chat services, 23 locales
api/            Vercel serverless functions (AgriChat, predict, corrections)
public/models/  ONNX models served to the browser
scripts/        Training, dataset building, evaluation and test scripts
docs/           Evaluation reports and audits
supabase/       Database schema
```

## Credits and licences

- Leaf detector and the tomato base model follow the approach in *"Hierarchical Multi-Stage Framework for Robust and Explainable Tomato Leaf Disease Identification"* (IEEE Access, 2025); see [`LICENSE_KRISHOKTECH.md`](LICENSE_KRISHOKTECH.md).
- MobileSAM weights: see [`LICENSE_MOBILESAM.md`](LICENSE_MOBILESAM.md).
- Training photos come from public datasets (PlantVillage, PlantDoc and others, each under its own licence); see the notes in `docs/` and `scripts/`.
- No licence has been chosen for the project's own code yet.

## Author

**Joel Thomas Jacob**: final-year B.Tech CSE student. [GitHub](https://github.com/JTX7HD) · [LinkedIn](https://www.linkedin.com/in/joel-thomas-64948730b)

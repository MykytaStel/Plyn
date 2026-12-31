# EXP-05 OCR for scanned PDFs

Status: standalone feasibility measured 2026-12-31; local fallback decision candidate, not released · Feeds: after [0.24](../ROADMAP.md#0240--pdfs-and-web-articles-import-well) · Time box: 2 days

## Question

Can offline OCR (for example Tesseract compiled to WebAssembly) read a scanned Ukrainian PDF on a mid-range phone, fast enough and with a download small enough to be worth it?

## Why it matters

Today a scanned PDF fails with `pdf_no_text`. Many school and university materials in Ukraine are scans. But OCR is heavy, and a slow, battery-draining import contradicts a calm experience.

## What we know

- Tesseract has Ukrainian and English trained data. The language data files are megabytes each; the engine WASM is also several megabytes. Exact sizes to be measured.
- Guess: 5–20 s per page on a phone. That makes a 200-page book impractical; a 5-page handout may be fine.
- Plyn invariant 7: OCR must be lazy-loaded only when used. Invariant 6: everything offline, so the data would be cached after first use.

## Plan

1. Measure download size (engine + `ukr` + `eng` data), gzip and brotli.
2. OCR 5 fixture pages (clean scan, phone photo, two-column, mixed Ukrainian/English, low contrast) on a mid-range Android phone and an iPhone.
3. Measure time per page, memory peak, and character accuracy against a hand-typed golden text.
4. Sketch the UI: explicit opt-in ("This is a scan. Recognize text? About N MB, once"), progress, cancel.

## Success criteria

- ≥ 95 % character accuracy on clean scans.
- ≤ 5 s per page on a mid-range phone.
- One-time download ≤ 15 MB, asked for explicitly.
- If any of these fail: decide "no" or "desktop only", and improve the `pdf_no_text` message instead.

## Constraints

- Never in the initial bundle or the precache; downloaded only after the reader agrees.
- Runs in a Web Worker; the UI stays responsive and the import can be cancelled.

## Result

Standalone localhost experiment on x86_64 Ubuntu i7-11800H with Playwright 1.65.1, Tesseract.js/core 7.0.0 and @tesseract.js-data/ukr + eng 1.0.0 (4.0.0_best_int). Five original synthetic 1500×1900 image-only PDF fixtures, rasterized at 150 dpi; pdftotext verified no text. Browser timing is recognition only, after the image was loaded, not PDF rasterization or real phone import time. Pixel 7 Chromium and iPhone 14 WebKit are desktop-driven browser profiles; CPU throttling requested on the Chromium page was not verified for the worker. No physical phone, storage quota, thermal, battery or native voice/device results.

| Synthetic page | Character accuracy | Chromium profile | WebKit profile |
|---|---:|---:|---:|
| Clean Ukrainian | 99.61% | 1.78 s | 1.65 s |
| Photo-like synthetic | 99.72% | 1.81 s | 1.92 s |
| Two-column | 35.38% | 1.56 s | 1.64 s |
| Mixed Ukrainian/English | 99.39% | 2.59 s | 2.70 s |
| Low contrast | 99.61% | 1.40 s | 1.49 s |

Accuracy is whitespace-normalized NFC Levenshtein character accuracy against original golden text. Two-column order interleaved lines from opposite columns despite 95% OCR confidence; PSM AUTO=3 did not improve it. This is a serious reading-order failure. Sampled whole process-tree RSS increment 192–211 MiB includes browser and runner, not exact worker memory. Single-run descriptive measurements only.

One selected local LSTM SIMD engine, wrapper/worker and both already-compressed language files total 9.15 MB raw, 6.57 MB gzip / 6.23 MB Brotli (offline compression measurements, not live bandwidth; other Core variants not loaded). Current Plyn CSP blocked WASM; adding only wasm-unsafe-eval in the separate experiment allowed same-origin worker (no JavaScript unsafe-eval, no blob worker). In a separate asset-only test cache, both emulated browsers reinitialized offline and read a local synthetic Blob at 99.61% without caching document bytes. Explicit caller cancellation plus worker termination worked; not a production cancellation UI.

## Decision

The download and clean single-column accuracy criteria pass this limited feasibility trial. Actual mid-range phone throughput and complete layout reliability remain unproven. **Do not ship general mobile OCR now.** The 0.40 local candidate implements only honest PDF failure feedback and preserves draft metadata; no OCR, WASM CSP change, model files or new dependencies. A future small explicit opt-in OCR experiment must measure real-device PDF rasterization + recognition, memory, cancellation/eviction and harder layout cases, show the results to the owner, then get separate approval. Do not infer mobile performance from these browser timings.

## Local fallback candidate verification

Integrated only the two reviewed local fallback checkpoints onto the exact released 0.39.0 merge, 9b38aa81825eb2b250ad1b050e6d821d7d9272ce (candidate functional tree identical before packaging). Existing package dependencies, data schema, backup schema and strict CSP unchanged; package and lock root versions only. Added an isolated test-helper readiness regression after 0.39 production WCAG exposed an asynchronous title-input setup race. The helper now waits for the existing editor or expand action, without altering app behavior or WCAG assertions.

2026-12-31 local gates: lint, typecheck, 1541/1541 tests in 108 files, existing coverage thresholds (88.16% lines, 81.99% branches, 80.72% functions, 86.49% statements), build and size budgets passed. 86 browser tests passed (2 expected helper skips) across desktop Chromium/WebKit plus Pixel 7 and iPhone 14 browser profiles: PDF error/retry/draft metadata, existing file and contents import, about/privacy, backup, listening and quote behavior. The previously flaky swipe/reload and library text-spacing cases additionally passed 8/8 across all four profiles with no retries. The isolated delayed-library helper contract failed before the synchronization fix and passed afterward. Local validation uses Node 24.23.0; own hosted Node 22 CI and preview have not run yet. No physical device or OCR release claim.

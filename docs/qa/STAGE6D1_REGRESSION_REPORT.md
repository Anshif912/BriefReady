# BriefReady Stage 6D.1 — Full Regression Report

**Branch:** `develop/v2`  
**Protected release:** `v1.0.0` at `ae1b082` (`main` untouched)  
**Date:** 2026-12-31  
**Team:** Supreme Quads

## 1. Uninterrupted Full Test Results

| Suite | Command | Result |
|---|---|---|
| Dependency check | Clean Python `3.11.7` temp venv `pip install -r backend/requirements.txt` + `python -m pip check` (`python-multipart==0.0.31`, `httpx==0.28.1`, `google-genai==1.56.0`, `groq==1.7.0`) | **`No broken requirements found.`** (note: developer global Python has unrelated packages + older `httpx 0.27.2`) |
| Backend full pytest | `python -m pytest -q` | **`85 passed, 2 skipped, 1 warning in 12.19s`** (25 alignment edge cases, audio security, STT mocks, WER, spoken prompt injection, plus all 73 prior tests) |
| Live Groq STT + Align + Gemini smoke (synthetic TTS) | `run_live_stt.py` (`vt01_synthetic_tts.wav`) | **Passed** (`whisper-large-v3-turbo`, `2,320 ms`, `3/3` UTF-16 exact segments, `2/2` negations, `exact=6/6` alignments) |
| Frontend TypeScript strict check | `npm run typecheck` | **Passed** (0 errors) |
| Frontend ESLint | `npm run lint` | **Passed** (0 errors — fixed 1 `react-hooks/set-state-in-effect` warning in `AudioLevelMeter.tsx`) |
| Frontend production build | `npm run build` | **Passed** (`1.01s`; `index-BJKNE6eb.js` = `397.27 kB` / `118.54 kB` gzip; `RequestPage` lazy chunk = `38.53 kB` / `8.88 kB` gzip) |
| **Uninterrupted Playwright E2E (Chrome + Edge)** | `npx playwright test --workers=2` | **`34 passed (2.1m)`** — ALL existing 30 tests + 4 new VoiceTrace tests across Chrome & Edge in one uninterrupted run |
| VoiceTrace A4 PDF visual check | Edge `page.pdf()` + PyMuPDF `fitz` | **4 balanced pages** (`[898, 1177, 1366, 1128]` chars, `blank=False`), crisp `VoiceTrace source provenance` section & non-embedded audio notice |

## 2. Dependency Hygiene

- Added **only** `python-multipart==0.0.31` to `backend/requirements.txt` (already installed in Python `3.11.7` environment; zero PyTorch, CUDA, Whisper weights, or `ffmpeg`).
- Zero new npm packages added to `frontend/package.json`.

## 3. Scope & Release Protection

- `v1.0.0` (`ae1b082`), `main`, and live v1.0.0 Render/Vercel deployments remain untouched.
- `Recommend`, `What-If Lab`, and `ScopeGuard` were **not** implemented during Stage 6D.1.
- Pre-commit secret & forbidden-file scan verified `0` forbidden hits (`no .env`, no keys, no personal voice recordings committed).

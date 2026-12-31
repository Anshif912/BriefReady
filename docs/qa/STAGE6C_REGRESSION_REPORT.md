# BriefReady Stage 6C — Regression & Release Protection Report

**Branch:** `develop/v2` (isolated from protected `v1.0.0` at `ae1b082`)
**Date:** 2026-12-31
**Team:** Supreme Quads

## 1. Protected v1.0.0 Baseline Verification

| Protection Check | Result | Evidence |
|---|---|---|
| Annotated Git tag `v1.0.0` | Verified & pushed | Tag object `9303abd62a86e61b70d1b8b51038ac7ee5fbe16c` → `ae1b082aa40aaa08eee8e83d2d065638cde3c3b8` |
| External Git bundle backup | Verified & restore-tested | `C:\BriefReady-backups\briefready-v1.0.0.bundle` (`6,488,105 bytes`); fresh clone confirmed `HEAD=ae1b082`, `HAS_ENV=False`, `TAGS=v1.0.0` |
| Branch isolation | Verified | All Stage 6C edits live strictly on `develop/v2`; `main` remains untouched at `ae1b082` |
| Production dependency lock | Verified unchanged | `git diff v1.0.0 -- backend/requirements.txt` is empty (retains clean Python `3.11.7` `pip check` pass with `httpx==0.28.1`) |
| Rollback & release docs | Completed | [V1_STABLE_RELEASE.md](file:///C:/BriefReady/docs/releases/V1_STABLE_RELEASE.md), [ROLLBACK_GUIDE.md](file:///C:/BriefReady/docs/releases/ROLLBACK_GUIDE.md) |
| Stage 6D architecture plan | Design-only | [INNOVATION_ARCHITECTURE_PLAN.md](file:///C:/BriefReady/docs/INNOVATION_ARCHITECTURE_PLAN.md) (`VoiceTrace`, `Recommend`, `What-If Lab`, `ScopeGuard` not yet implemented) |

## 2. Automated Test & Build Results (`develop/v2`)

| Suite | Command | Result |
|---|---|---|
| Backend full pytest | `python -m pytest -q` | **`73 passed, 2 skipped, 1 warning in 12.67s`** (includes 5 new Stage 6C tests covering domain scoping, EN/HI/TA financial semantics, context-aware weights, 15-case multilingual UTF-16/detection fixtures, and `/api/v1/translate` graceful fallback) |
| Backend live provider smoke (Stage 6C multilingual) | `run_ml_live.py` against local `uvicorn` (`127.0.0.1:8000`) | **3/3 extraction + 2/2 translation passed** (`ML-01` EN `PRS=35`, `ML-02` HI `PRS=24`, `ML-06` TA-EN `PRS=54`, `21/21` exact UTF-16 quotes, `0` leaks) |
| Frontend TypeScript strict check | `npm run typecheck` | **Passed** (0 errors) |
| Frontend ESLint | `npm run lint` | **Passed** (0 errors) |
| Frontend production build | `npm run build` | **Passed** (`1.32s`; `dist/assets/index-CJUO-oI6.js` = `377.19 kB` / `113.92 kB` gzip; `IntelligencePage` lazy chunk = `271.84 kB` / `90.51 kB` gzip; zero i18n library added) |
| Playwright E2E (Chrome + Edge) | `npx playwright test --workers=2` + targeted re-run | **20/20 unchanged specs passed** on full run + **10/10 fixed/new specs passed** (`54.1s`) on re-run = **30/30 passing across Chrome & Edge** |
| Hindi & Tamil responsive overflow | `multilingual.spec.ts` (`1920×1080`, `1440×900`, `768×1024`, `390×844`, `320×640`) | **0 px overflow** after fixing unbreakable Tamil `<h1>` compound words on `/` (`415px → ≤390px`) |
| Hindi & Tamil accessibility | `axe-core` WCAG 2A/2AA across all 6 routes | **0 serious/critical violations** on both Chrome and Edge |
| A4 PDF exports (EN / HI / TA) | Edge `page.pdf()` + PyMuPDF `fitz` PNG visual inspection | **3/3 valid 4-page PDFs**, `blank=False`, crisp Devanagari/Tamil/emoji/`₹`, localized objectives & checklist, verbatim source appendix on HI/TA p4 |

## 3. Defects Caught & Fixed During Stage 6C Verification

1. `financial.py`: `_CLAUSE_SPLIT_RE` did not split after digits followed by a sentence dot (`₹1,200. Delivery...`) and lacked Hindi danda (`।`/`॥`); `_UNDECIDED_RE` missed `"has not been decided yet"` / `"not finalized"`. Fixed and verified (`73 passed`).
2. `test_stage6c_semantics_and_i18n.py`: `ML-02` contains Latin `"Razorpay"`, so `detect_language()` correctly returned `"hi-en"`; added a separate pure-Devanagari assertion returning `"hi"`.
3. `LandingPage.tsx`: Removed hardcoded English `CAPABILITIES[2]` card from the 4-card grid so all 3 capability cards translate cleanly into Hindi and Tamil; added `break-words` / `[overflow-wrap:anywhere]` and adjusted mobile clamp (`1.65rem`) to eliminate the `415px` Tamil overflow at `390px`.
4. `BriefPage.tsx`: Mapped `reqTranslationMap` onto `Project objectives` and `Deliverables checklist` after visual PDF inspection caught English titles inside translated HI/TA PDFs.
5. `multilingual.spec.ts` / `algorithms.spec.ts` / `navigation.spec.ts`: Fixed helper reload resetting React `inputLangHint` state and aligned 3 test assertions with updated localized labels (`Confirmed dependency`, `No intelligence view active`, inflected Tamil headline).

## 4. Security & Hygiene Notes

- Pre-commit secret scan run across all modified and untracked files prior to staging (zero API keys, zero `.env` files, zero `node_modules`/`.venv`/`dist`/`.agents`/`test-results`).
- `backend/app/config.py` redacts optional task-specific keys (`gemini_translation_api_key`, `groq_stt_api_key`, `groq_recommendation_api_key`).
- `BriefReady` v1.0.0 live production services remain untouched.

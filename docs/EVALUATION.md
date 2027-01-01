# BriefReady V2 — Verification & Evaluation Summary

> Test suites, clean archive builds, live production checks, and the small-scale human voice prototype evaluation are reported separately with exact contexts and commit references. No results from different environments are blended into a synthetic score.

## 1. Automated Suites & Build Integrity
| Suite / Check | Result | Commit / Context |
|---|---|---|
| **Backend `pytest`** | **`154 passed, 2 skipped, 1 warning`** | Post-`45a8e6c` (local Python `3.11.7`; `2` opt-in live tests skipped; accepted Starlette `import multipart` deprecation warning) |
| **Clean `pip check`** | `No broken requirements found.` (`httpx==0.28.1`) | Pristine `git archive` venv |
| **Playwright E2E (Chrome + Edge)** | **`56 passed`** (`5.3m`, `--workers=1`) | At `523984b` (includes `NAV-01`–`NAV-20` route guards, `axe-core`, HI/TA, 7-viewport overflow, security/XSS, PDF) — *not rerun after backend-only `45a8e6c`* |
| **Frontend checks & build** | `0` TS errors · `0` ESLint errors/warnings · `vite build` `884 ms` (`635.23 kB` / `191.84 kB` gz) | Re-verified on `chore/final-repository-cleanup` |
| **Algorithm oracle audit** | **`15 / 15`** brute-force matches (`0.86–1.18 ms`) | What-If planner (`pool ≤ 12` exact bitmask), `WI-01` (`+8.474576 pts`), `WI-02` `DUC`, `SCE` (`9/14 = 64.29%`), diamond `DBR`, `SG-01`–`SG-20` |
| **Secret scan** | **`0` real secrets** | `backend/tests/test_security_and_injection.py` holds synthetic dummy key patterns exclusively for redaction testing |

## 2. Live Production Verification (Jan 1, 2027 · `45a8e6c`)
- **Frontend:** `https://brief-ready-sepia-six.vercel.app/` (`HTTP 200`, `0` login walls, `0` console errors, `0` failed requests, `0` AI calls on landing, `7/7` viewports `1920..320` `0 px` overflow).
- **Backend:** `https://briefready-v2-preview.onrender.com` (`HTTP 200` health, `539 ms` warm, **`37,657 ms`** natural idle wake-up observed during Stage 7D read-only audit; exact CORS, `evil.example.com` `HTTP 400`, malformed payload `HTTP 400` without tracebacks).
- **Resolve & Clarify:** Live bakery run matched independent PRS calculation (`apiPrs: 44 === indepPrs: 44`, `21/48`, `1` excluded mobile app removed from denominator); clarifying `R-07` moved readiness `44% → 55%` with `0` extra `/analyze` calls.
- **VoiceTrace silence fix (`VT-SILENCE-01`):** Pure 1s silent PCM WAV rejected live with **`HTTP 422` (`431 ms`)** (`transcript: null`, zero hallucination).
- **Recommend (`ReRPA`):** `6` validated items (`2,587 ms`, `openai/gpt-oss-20b`); accepting `REC-01` (`80.0`) kept `Current PRS: 55%` unchanged.
- **What-If Lab:** `55.3% → 63.8% (+8.51 pts)`, `0` AI calls; saved scenario automatically invalidated (`Stale — project revision changed`) after ScopeGuard commit.
- **ScopeGuard `V1 → V2 → V3`:** Honest Groq fallback observed live (`2,464 ms` on `/interpret`), `12` changes (`SCE 28.9%`), committed `V2` (`2/10`), restored `V1` as `V3` (`3/10`), `0` extra AI calls on deterministic operations.
- **Multilingual & A4 PDF:** EN/HI/TA UI switches run locally (`0` AI calls). Live `5`-page EN (`267,725 B`) and TA (`498,939 B`) PDFs inspected *(minor P3 note: one mixed-script Gemini glitch appeared once in the sample Tamil PDF)*.

## 3. Small-Scale Real-Human Voice Evaluation (Stage 7C · `BLK-01: PARTIALLY VERIFIED`)

> **Scope disclaimer:** Small-scale prototype evaluation (`15` clips, `5` anonymized speakers `S01`–`S05`, `12` planned scenarios + `3` noisy repeats, `~5.3 min` total) — **not** a large-scale ASR benchmark or universal accent claim. Speaker names, raw files, and private transcripts are strictly excluded from Git.

- **Original-format acceptance (`POST /api/v1/transcribe`):** **`15 / 15` (`100%`) HTTP `200`** across `.mp3` (`mp3`), `.ogg` (`opus`), and `.mp4` (`aac`, audio-only); `0` retries, `0` warnings, `0` WAV fallback needed.
- **Provider latency (`whisper-large-v3-turbo`):** Median **`465 ms`** / P95 **`892.1 ms`** (E2E median `3,352 ms` / P95 `6,159.0 ms`).
- **Provisional ASR metrics** *(references independently drafted from audio — pending final human review on 10 uncertain/deviating phrases)*:
  - Raw WER (micro / macro): **`7.38%` / `7.37%`** *(mostly spoken-number vs. digit formatting)*
  - Semantic-safe normalized WER (micro / macro / median): **`1.73%` / `1.72%` / `1.96%`** (range `0.00%–6.25%`)
  - Micro CER (normalized): **`0.60%`**
  - Critical fact preservation: **`73 / 75` (`97.33%`)**, `0` false requirement insertions (`100%` on budgets `4/4`, quantities `9/9`, dates `2/2`, services `4/4`, exclusions `8/8`, unresolved `15/15`, optional `3/3`). *(Initial strict regex lacking the `Rs.` alias scored `70/75` / `93.33%`.)*
- **Two genuine STT substitutions caught:** `"opening hours"` → `"opening course"` (`S01-03`) and `"Cash on delivery"` → `"Cash and delivery"` (`S04-02`) — reinforcing why mandatory human transcript review is required before extraction.
- **Segment & evidence alignment:** **`15 / 15`** timestamp & UTF-16 integrity checks passed (`4 / 15` smooth clips emitted `1` single segment spanning `16.4–22.8s`); **`6 / 6`** representative E2E clips (`5` speakers, `3` formats) achieved **`34 / 34` (`100%`)** exact quote & segment alignments, `0` fabricated missing-item audio, spoken prompt injection defeated (`S01-02`, `PRS=30`), and `3 / 3` negative alignment checks passed (`reviewer_edited`, repeated phrase blocked, `audio_deleted`).
- **Live browser format QA:** **`3 / 3`** original formats (`.mp3`, `.ogg`, `.mp4`) passed on `brief-ready-sepia-six.vercel.app` (`0` console/network errors, Brief PDF `217,133 B`, Delete ✓, `390×844` `0` overflow).
- **Still pending before `BLK-01 → VERIFIED`:** Human sign-off on the 10 flagged reference phrases and physical desktop/mobile microphone recording checks.

## 4. Read-Only PRS Consistency Audit (Stage 7D)
During Stage 7C, running `POST /api/v1/analyze` twice on the same `S02-01` transcript yielded **`PRS = 50`** on run 1 and **`PRS = 34`** on run 2 (`gemini-3.5-flash-lite`, where run 2 properly classified `R-04` as `excluded` with `excludedFromScore: true`).
- **Deterministic scoring check:** Calling `calculate_readiness()` `50` consecutive times on identical canonical `Requirement` inputs produced the **exact same result `(67, 14, 21, 'Blocked by critical requirement(s)')` every time**.
- **Conclusion:** No defect in `readiness.py`; the observed difference reflects **upstream LLM extraction non-determinism** (different requirement granularity, status classifications, or weights emitted by Gemini on separate runs). *Honesty note:* Full raw per-requirement JSON from run 1 was not persisted, so a field-by-field diff of the two runs could not be performed.

## 5. Remaining Open Items
- **`BLK-01` (`PARTIALLY VERIFIED`):** Human reference phrase review + physical desktop/mobile microphone tests.
- **`BLK-08` (P3):** Optional 1-click GitHub Release UI entry for tag `v1.0.0`.
- **`BLK-09` (P3):** Manual NVDA/VoiceOver screen-reader pass (`axe-core` automated checks show `0` serious/critical).
- **`BLK-10` (P3, accepted):** Upstream Starlette `0.38.6` `import multipart` deprecation warning (`pip check` green).

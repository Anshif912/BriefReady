# Stage 6D.1B — Regression Report

**Branch:** `develop/v2` · **Date:** 2026-12-31

| Suite | Result |
|---|---|
| Backend `pytest -q` (after `"without"` false-negation fix) | **`91 passed, 2 skipped, 1 warning`** (includes all 6 new `test_stage6d1b_hardening.py` suites covering credential routing, all 7 audio format duration checks, HI/TA negation guards, guest-checkout phrasing, uncertainty localization, and alignment duplicate-ID rejection) |
| Live Phase C bounded check (`phase_c_live.py`) | `STT_CRED_SRC=dedicated_task_credential` (`whisper-large-v3-turbo`, `1,423 ms`, `3` segments), `REC_CRED_SRC=dedicated_task_credential`, `ML-02` `PRS=24→34` (`R-01` promoted via `layer_d_batched+supported_concept`), `TR_HI_TIMELINE='पुष्टि शेष'` |
| Clean Python `3.11.7` venv `pip check` | `No broken requirements found.` (zero new deps added in Stage 6D.1B; `requirements.txt` unchanged from `b446c03`) |
| Frontend `npm run typecheck; npm run lint; npm run build` | **Passed** (`619 ms`, `index-AUUYEUdC.js` = `397.27 kB` / `118.55 kB` gzip) |
| Playwright E2E baseline (`b446c03`) | `34 passed (2.1m)` across Chrome & Edge (note: only `BriefPage.tsx` localized uncertainty prefix and `briefready.ts` optional fields changed on frontend since `b446c03`) |
| Secret scan | `FORBIDDEN_HITS=0` (real `backend/.env` preserved untouched and excluded from Git) |

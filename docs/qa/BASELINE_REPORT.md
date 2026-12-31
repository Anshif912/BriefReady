# BriefReady — Stage 5B Baseline Report

**Captured:** December 31, 2026 (prior to any QA fixes)

## 1. Environment & Service Health
- **Backend (`http://127.0.0.1:8000/api/v1/health`):** `HTTP 200`, `status: "ok"`, `schemaVersion: "1.2.0-stage4"`, `fallbackEnabled: true`.
  - `gemini`: `configured: true`, model `gemini-3.5-flash-lite`, `cooldownActive: false`
  - `groq`: `configured: true`, model `openai/gpt-oss-20b`, `cooldownActive: false`
  - `deterministic_rules`: `configured: true`, model `deterministic-rules-v1`
  - Limits: `minRequestChars: 20`, `maxRequestChars: 12000`, `rateLimitRequestsPerMinute: 12`
- **Frontend (`http://localhost:5173/`):** `HTTP 200`.
- **Git state:** `.git/` **not initialized** (working-tree only; no commit hash yet).
- **Available system browsers:** Google Chrome (`chrome.exe`) and Microsoft Edge (`msedge.exe`).

## 2. Installed Versions & Baseline Tests
- **Python:** `3.11.7` (`fastapi==0.115.0`, `uvicorn==0.30.6`, `pydantic==2.9.2`, `pydantic-settings==2.5.2`, `google-genai==1.56.0`, `groq==1.7.0`, `httpx==0.27.2`, `networkx==3.6.1`, `pytest==8.3.3`, `pytest-asyncio==0.24.0`).
- **Node:** `v24.12.0` (`npm 11.6.2`).
- **Baseline backend pytest (`python -m pytest -q`):** **`49 passed, 2 skipped, 1 warning` in `5.54s`**.
  - Prior live provider smoke check: `2 passed` (`gemini-3.5-flash-lite` + `openai/gpt-oss-20b`).

## 3. Baseline Frontend Production Bundle (`frontend/dist/assets`)
- `index-DOiCt3cr.js`: **`314.11 kB`** (`321.64 kB` decimal) — initial landing chunk
- `IntelligencePage-DqXI6DyR.js`: **`265.43 kB`** (`271.80 kB` decimal) — lazy React Flow chunk
- `ReviewPage-JJxcZ3gO.js`: `14.20 kB`
- `RequestPage-Dc73DThU.js`: `12.06 kB`
- `BriefPage-BVm8L5Cz.js`: `11.80 kB`
- `ClarificationPage-ZWGNQl_8.js`: `11.71 kB`
- `index-Djy4jwpo.css`: `36.92 kB`
- `IntelligencePage-BNjmgm1_.css`: `15.66 kB`

## 4. Known Baseline Limitations
- Git repository not initialized (cannot audit historical commits).
- Single-instance in-memory cooldowns, concurrency semaphore, and IP rate limits.
- Stateless client-passed recalculation workspace (`humanConfirmed` is a UI assertion, not authenticated client sign-off).
- Upstream `starlette` `import multipart` warning and `google-genai` `_wait_for_close` GC warning.
- Manual screen-reader audit, axe-core automated audit, Tamil/Unicode PDF rendering, and the 10 complex adversarial cases have **not yet been executed** at baseline.

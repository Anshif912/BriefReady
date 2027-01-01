# BriefReady V2 — Deployment & Operations Guide

## 1. Frozen Production Endpoints (No Login Required)

| Component | Platform | URL | Notes |
|---|---|---|---|
| **Frontend Web App** | Vercel (Static SPA) | https://brief-ready-sepia-six.vercel.app/ | Rewrites via `frontend/vercel.json`, built from `main` |
| **Backend API** | Render Free Tier | https://briefready-v2-preview.onrender.com | FastAPI, `--workers 1`, Python `3.11.7` |
| **Health Check** | Render | https://briefready-v2-preview.onrender.com/api/v1/health | `schemaVersion: "1.2.0-stage4"` |
| **Repository** | GitHub (Public) | https://github.com/Anshif912/BriefReady | Protected tag `v1.0.0` at `ae1b082` |

*(Legacy v1.0.0 backend `briefready-backend-o47a.onrender.com` is no longer linked to the production frontend.)*

## 2. Production Build & Start Commands

**Backend (`render.yaml`):**
- Root directory: `backend`
- Runtime: Python `3.11.7` (`backend/runtime.txt`)
- Build: `pip install -r requirements.txt` *(pins `httpx==0.28.1` required by `google-genai==1.56.0`)*
- Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1` *(single worker keeps in-memory rate limits and cooldowns consistent)*
- Health check path: `/api/v1/health`

**Frontend (`frontend/vercel.json`):**
- Root directory: `frontend`
- Install: `npm ci`
- Build: `npm run build` (`tsc --noEmit && vite build`)
- Output: `dist`

## 3. Environment Variables (Names Only — Never Commit Values)

**Render (Backend):**
- Required secrets: `GEMINI_API_KEY`, `GROQ_API_KEY`
- CORS (exact origin, no wildcard, no trailing slash): `ALLOWED_ORIGINS=https://brief-ready-sepia-six.vercel.app`
- Dedicated optional task keys (independent cooldown buckets): `GROQ_STT_API_KEY`, `GROQ_RECOMMENDATION_API_KEY`, `GEMINI_TRANSLATION_API_KEY`, `GEMINI_VERIFICATION_API_KEY`
- Models & flags: `GEMINI_MODEL` (`gemini-3.5-flash-lite`), `GROQ_MODEL` (`openai/gpt-oss-20b`), `GROQ_STT_MODEL` (`whisper-large-v3-turbo`), `GROQ_RECOMMENDATION_MODEL` (`openai/gpt-oss-20b`), `VOICETRACE_ENABLED` (`true`), `RECOMMEND_ENABLED` (`true`), `AI_FALLBACK_ENABLED` (`true`)
- Limits & timeouts: `PYTHON_VERSION` (`3.11.7`), `TRUST_PROXY_HEADERS` (`true`), `RATE_LIMIT_REQUESTS_PER_MINUTE` (`12`), `MIN_REQUEST_CHARS` (`20`), `MAX_REQUEST_CHARS` (`12000`), `AI_REQUEST_TIMEOUT_SECONDS` (`18`), `AI_TOTAL_TIMEOUT_SECONDS` (`35`), `AI_MAX_RETRIES` (`1`), `AI_PROVIDER_COOLDOWN_SECONDS` (`60`), `AI_MAX_CONCURRENT_REQUESTS` (`4`), `AI_MAX_OUTPUT_TOKENS` (`8192`), `STT_ALLOW_KEY_INHERITANCE` (`true`), `STT_LANGUAGE` (`en`), `STT_MAX_AUDIO_DURATION_SECONDS` (`120`), `STT_MAX_UPLOAD_BYTES` (`10485760`), `STT_REQUEST_TIMEOUT_SECONDS` (`30`), `STT_MAX_RETRIES` (`1`), `STT_MAX_CONCURRENT_REQUESTS` (`2`), `RECOMMEND_ALLOW_KEY_INHERITANCE` (`true`), `RECOMMEND_MAX_CANDIDATES` (`10`), `RECOMMEND_MAX_RESULTS` (`6`), `RECOMMEND_REQUEST_TIMEOUT_SECONDS` (`25`), `RECOMMEND_TOTAL_TIMEOUT_SECONDS` (`40`), `RECOMMEND_MAX_RETRIES` (`1`), `RECOMMEND_MAX_CONCURRENT_REQUESTS` (`2`).

**Vercel (Frontend):**
- `VITE_API_BASE_URL=https://briefready-v2-preview.onrender.com` *(no trailing slash; baked at build time — rebuild after changing)*. Never put AI keys in `VITE_*` variables.

## 4. Dependency Compatibility Note (`httpx`)
An initial Render build failed because `google-genai==1.56.0` requires `httpx>=0.28.1,<1.0.0` while `0.27.2` was pinned. Pinning `httpx==0.28.1` resolved the conflict cleanly (`pip check` green in a fresh Python `3.11.7` venv).

## 5. Free-Tier Behavior & Rollback
- **Cold starts:** Render Free Tier sleeps after idle periods. Natural wake-ups of **`32.8s`** (legacy `o47a`) and **`37.7s`** (authoritative `briefready-v2-preview`) were observed. The frontend warns honestly after `4.5s` and preserves user input + cancel controls. Do not add artificial keep-alive traffic.
- **Stable rollback target (`v1.0.0`):** Annotated tag `v1.0.0` (`9303abd`) points untouched to commit `ae1b082aa40aaa08eee8e83d2d065638cde3c3b8`. To roll back safely: redeploy `v1.0.0` frontend/backend (or revert cleanly on a new commit without force-pushing) and restore matching `VITE_API_BASE_URL` / `ALLOWED_ORIGINS`.

## 6. Local Quick Start
See [README.md](../README.md#local-setup) for exact Python venv and Vite commands. Copy `backend/.env.example` to `backend/.env` for optional live provider keys.

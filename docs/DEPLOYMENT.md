# BriefReady — Production Deployment Guide (Render + Vercel)

**Team:** Supreme Quads  
**Updated:** December 31, 2026  
**Status:** **Deployed and production-verified (Stage 6B — December 31, 2026)**

> **Verified Live:** All three services are publicly accessible without authentication on commit `300e250`. Independent multi-device / separate-network human team verification remains pending.

## 1. Public Endpoints (Verified Live)

| Service | Target Platform | Public URL | Verified Status |
|---|---|---|---|
| **Source Repository** | GitHub (public) | https://github.com/Anshif912/BriefReady | Public (`private: false`), `main` at **`300e250`** |
| **Frontend Web App** | Vercel (Free) | https://brief-ready-sepia-six.vercel.app/ | `HTTP 200` (`450 ms`), SPA rewrites `200`, security headers active |
| **Backend API** | Render (Free Web Service) | https://briefready-backend-o47a.onrender.com | `HTTP 200`, CORS locked to exact Vercel origin |
| **Health Check** | Render | https://briefready-backend-o47a.onrender.com/api/v1/health | `HTTP 200` (`689 ms` first / `228 ms` warm), all 3 providers configured |

## 1b. Production Dependency Fix History (`httpx`)
- **Initial Render build error:** `Cannot install requirements.txt and httpx==0.27.2 because google-genai==1.56.0 requires httpx>=0.28.1,<1.0.0. ERROR: ResolutionImpossible.`
- **Resolution (commit `300e250`):** Pinned `httpx==0.28.1` in `backend/requirements.txt` (updated matching note in `docs/BACKEND_ARCHITECTURE.md`). No other pins loosened; no `--no-deps` used.
- **Reproducibility check:** Clean Python `3.11.7` venv install passed, `python -m pip check` reported `No broken requirements found.`, `67 passed, 2 skipped` backend tests, `2/2` live provider smoke tests passed, and Render deployed cleanly.

## 2. Deployment Architecture

```text
User / Judge Browser (no login required)
   └── HTTPS ──▶ Vercel (frontend/, React + Vite static SPA, vercel.json rewrites)
                    └── HTTPS POST ──▶ Render Free Tier (backend/, FastAPI, --workers 1)
                                          ├── Google Gemini API  (primary, gemini-3.5-flash-lite)
                                          ├── Groq Cloud API     (secondary, openai/gpt-oss-20b)
                                          └── Deterministic Python rules (zero external APIs)
```

- **No AI keys in browser:** `GEMINI_API_KEY` and `GROQ_API_KEY` live **exclusively** in Render server environment variables.
- **No wildcard CORS:** Render's `ALLOWED_ORIGINS` is set to the exact deployed Vercel HTTPS origin (plus `http://localhost:5173` only if needed during testing — remove for strict prod).
- **Single-worker requirement:** Render must run `--workers 1` so in-memory provider cooldowns, concurrency caps, and sliding-window IP rate limits stay consistent.

## 3. Exact Build & Start Commands

### Backend (Render — `render.yaml`)
- **Root Directory:** `backend`
- **Runtime:** Python `3.11.7` (`backend/runtime.txt`)
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`
- **Health Check Path:** `/api/v1/health`

### Frontend (Vercel — `frontend/vercel.json`)
- **Root Directory:** `frontend`
- **Install Command:** `npm ci`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **SPA Rewrites:** All routes rewrite to `/index.html` (`frontend/vercel.json`), with security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`).

## 4. Environment Variables (Names Only — Never Commit Values)

### Render (Backend)
| Variable | Suggested Value |
|---|---|
| `PYTHON_VERSION` | `3.11.7` |
| `GEMINI_API_KEY` | *(secret — set in Render dashboard)* |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `GROQ_API_KEY` | *(secret — set in Render dashboard)* |
| `GROQ_MODEL` | `openai/gpt-oss-20b` |
| `ALLOWED_ORIGINS` | `https://<your-vercel-app>.vercel.app` |
| `TRUST_PROXY_HEADERS` | `true` |
| `AI_REQUEST_TIMEOUT_SECONDS` | `18` |
| `AI_TOTAL_TIMEOUT_SECONDS` | `35` |
| `AI_MAX_RETRIES` | `1` |
| `AI_PROVIDER_COOLDOWN_SECONDS` | `60` |
| `AI_MAX_CONCURRENT_REQUESTS` | `4` |
| `AI_MAX_OUTPUT_TOKENS` | `8192` |
| `AI_FALLBACK_ENABLED` | `true` |
| `RATE_LIMIT_REQUESTS_PER_MINUTE` | `12` |
| `MIN_REQUEST_CHARS` | `20` |
| `MAX_REQUEST_CHARS` | `12000` |
| `VOICETRACE_ENABLED` | `true` *(or `false` if releasing Option B pending `BLK-01`)* |
| `GROQ_STT_API_KEY` | *(dedicated secret — set in Render dashboard; inherits `GROQ_API_KEY` if blank)* |
| `GROQ_STT_MODEL` | `whisper-large-v3-turbo` |
| `STT_ALLOW_KEY_INHERITANCE` | `true` |
| `STT_LANGUAGE` | `en` |
| `STT_MAX_AUDIO_DURATION_SECONDS` | `120` |
| `STT_MAX_UPLOAD_BYTES` | `10485760` |
| `STT_REQUEST_TIMEOUT_SECONDS` | `30` |
| `STT_MAX_RETRIES` | `1` |
| `STT_MAX_CONCURRENT_REQUESTS` | `2` |
| `RECOMMEND_ENABLED` | `true` |
| `GROQ_RECOMMENDATION_API_KEY` | *(dedicated secret — set in Render dashboard; inherits `GROQ_API_KEY` if blank)* |
| `GROQ_RECOMMENDATION_MODEL` | `openai/gpt-oss-20b` |
| `RECOMMEND_ALLOW_KEY_INHERITANCE` | `true` |
| `RECOMMEND_MAX_CANDIDATES` | `10` |
| `RECOMMEND_MAX_RESULTS` | `6` |
| `RECOMMEND_REQUEST_TIMEOUT_SECONDS` | `25` |
| `RECOMMEND_TOTAL_TIMEOUT_SECONDS` | `40` |
| `RECOMMEND_MAX_RETRIES` | `1` |
| `RECOMMEND_MAX_CONCURRENT_REQUESTS` | `2` |
| `GEMINI_TRANSLATION_API_KEY` | *(optional override secret; inherits `GEMINI_API_KEY` if blank)* |
| `GEMINI_TRANSLATION_MODEL` | *(optional override; defaults to `GEMINI_MODEL`)* |
| `GEMINI_VERIFICATION_API_KEY` | *(optional override secret; inherits `GEMINI_API_KEY` if blank)* |
| `GEMINI_VERIFICATION_MODEL` | *(optional override; defaults to `GEMINI_MODEL`)* |

### Vercel (Frontend)
| Variable | Value |
|---|---|
| `VITE_API_BASE_URL` | `https://<your-render-service>.onrender.com` *(no trailing slash)* |

> **Critical:** Never add `GEMINI_API_KEY` or `GROQ_API_KEY` to Vercel. Also ensure **Vercel Deployment Protection** is disabled for Production so hackathon judges can open the URL with no login.

## 5. Step-by-Step Publishing Sequence

1. **Create public GitHub repository** named `BriefReady` (or `briefready-resolve`) under your GitHub account. Do **not** initialize with README or `.gitignore`.
2. **Push local `main` branch** (already initialized and secret-scanned at `C:\BriefReady`):
   ```powershell
   cd C:\BriefReady
   git remote add origin https://github.com/<owner>/BriefReady.git
   git push -u origin main
   ```
3. **Deploy Backend on Render:**
   - In Render Dashboard → **New** → **Blueprint** (or **Web Service**) → select the GitHub repository.
   - Render detects `render.yaml`. Choose **Free** plan.
   - Enter `GEMINI_API_KEY`, `GROQ_API_KEY`, and a temporary `ALLOWED_ORIGINS` (update after Step 4).
   - Verify `https://<service>.onrender.com/api/v1/health` returns `HTTP 200` with `"status": "ok"`.
4. **Deploy Frontend on Vercel:**
   - In Vercel Dashboard → **Add New Project** → import the GitHub repository.
   - Set **Root Directory** to `frontend`.
   - Set environment variable `VITE_API_BASE_URL=https://<service>.onrender.com` (no trailing slash).
   - Deploy and copy the actual production URL `https://<project>.vercel.app`.
5. **Lock Production CORS:**
   - Back on Render → **Environment** → set `ALLOWED_ORIGINS=https://<project>.vercel.app` (exact origin, no trailing slash, no `*`) → save and redeploy.
6. **Verify Public Access & Smoke Test:**
   - Open the Vercel URL in an incognito/fresh browser on a separate device/network (no GitHub/Render/Vercel login).
   - Confirm full 6-stage workflow, direct route refresh (`/review`, `/intelligence`, `/clarification`, `/brief`), PDF export, CORS preflight, zero console errors, and honest cold-start notice.

## 6. Free-Tier Limitations & Troubleshooting

- **Render Free Tier Cold Starts:** Services sleep after ~15 minutes of inactivity; the first request can take 30–60 seconds. BriefReady's frontend uses a 90-second request timeout and displays an honest *"waking up"* message after 4.5 seconds while preserving the user's text and Cancel button. Do **not** run artificial keep-alive pings.
- **Provider Quotas & Retention:** Gemini Free Tier inputs may be used by Google to improve products; Groq standard inference is transient by default unless retention features are enabled. If either provider hits rate limits (`429`) or quota exhaustion, BriefReady retries transiently with jitter, enters a 60s in-memory cooldown, and falls back through Groq → deterministic Python rules with clear UI banners.
- **Single-Worker Limits:** In-memory cooldowns and rate limits reset on container restart/redeploy.
- **Common Troubleshooting:**
  - *CORS error in browser:* Check exact scheme + hostname match between `ALLOWED_ORIGINS` (Render) and browser origin (no trailing slash).
  - *Frontend hits `/api/v1/analyze` on Vercel instead of Render:* Confirm `VITE_API_BASE_URL` is set in Vercel Production env vars and trigger a **fresh rebuild** (`VITE_*` variables are baked in at build time).
  - *Health check fails:* Verify Start Command uses `--host 0.0.0.0 --port $PORT --workers 1` and `rootDir` is `backend`.

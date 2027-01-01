# BriefReady v2.0 — Isolated Preview Environment Specification

**Team:** Supreme Quads  
**Branch:** `develop/v2` (`523984b` — UI frozen on Stage 6E.1C + Stage 6E.1E navigation)  
**Protected stable production (DO NOT MODIFY):**
- Frontend: `https://brief-ready-sepia-six.vercel.app/` (`main` / `v1.0.0` = `ae1b082`)
- Backend: `https://briefready-backend-o47a.onrender.com` (`main` / `v1.0.0` = `ae1b082`)
- Repository: `https://github.com/Anshif912/BriefReady`

> **CRITICAL:** Do **NOT** use Render Blueprint sync against `render.yaml` for the preview service — `render.yaml` declares `name: briefready-backend`, which matches the live stable v1.0.0 backend. Create a **new standalone Web Service** named **`briefready-v2-preview`**.

---

## 1. Backend — New Standalone Render Web Service (`briefready-v2-preview`)

In **Render Dashboard → New + → Web Service**:
- **Repository:** `Anshif912/BriefReady`
- **Name:** `briefready-v2-preview`
- **Branch:** `develop/v2`
- **Region:** Oregon *(or same region as existing)*
- **Root Directory:** `backend`
- **Runtime:** `Python 3` *(pinned via `PYTHON_VERSION=3.11.7` and `backend/runtime.txt`)*
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`
- **Health Check Path:** `/api/v1/health`
- **Instance Type:** `Free` *(if your account does not allow a second free Web Service, stop and report — do **not** overwrite `briefready-backend` or enable paid billing without explicit approval)*

### Exact Preview Environment Variable Manifest (Derived from `backend/app/config.py`)

#### A. Required Secrets *(enter directly in Render dashboard — never paste in chat)*
| Variable | Notes |
|---|---|
| `GEMINI_API_KEY` | Primary extraction, scope-change interpretation, translation & verification (inherits if dedicated keys omitted) |
| `GROQ_API_KEY` | Secondary extraction fallback (and STT/recommendation fallback if inheritance enabled) |

#### B. Optional Dedicated Task Secrets *(already configured locally — enter directly in Render dashboard)*
| Variable | Notes |
|---|---|
| `GROQ_STT_API_KEY` | Dedicated VoiceTrace Whisper key (independent cooldown bucket `groq_stt`) |
| `GROQ_RECOMMENDATION_API_KEY` | Dedicated Recommend key (independent cooldown bucket) |
| `GEMINI_TRANSLATION_API_KEY` | Optional; leave blank to inherit `GEMINI_API_KEY` |
| `GEMINI_VERIFICATION_API_KEY` | Optional; leave blank to inherit `GEMINI_API_KEY` |

#### C. Required Non-Secret Configuration
| Variable | Exact Preview Value |
|---|---|
| `PYTHON_VERSION` | `3.11.7` |
| `ALLOWED_ORIGINS` | `https://<ACTUAL-PREVIEW-FRONTEND>.vercel.app` *(exact origin, no trailing slash, no `*`; set temp value first, update after Vercel deploys)* |
| `TRUST_PROXY_HEADERS` | `true` *(Render single-hop reverse proxy; verified in `backend/app/utils/security.py`)* |

#### D. Provider Model Configuration
| Variable | Exact Preview Value |
|---|---|
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `GROQ_MODEL` | `openai/gpt-oss-20b` |
| `GROQ_STT_MODEL` | `whisper-large-v3-turbo` |
| `GROQ_RECOMMENDATION_MODEL` | `openai/gpt-oss-20b` |
| `GEMINI_TRANSLATION_MODEL` | *(leave blank — defaults to `GEMINI_MODEL`)* |
| `GEMINI_VERIFICATION_MODEL` | *(leave blank — defaults to `GEMINI_MODEL`)* |

#### E. Actual Supported Feature Flags *(no invented flags)*
| Variable | Exact Preview Value |
|---|---|
| `VOICETRACE_ENABLED` | `true` *(enabled in preview for technical verification; human eval `BLK-01` remains pending)* |
| `RECOMMEND_ENABLED` | `true` |
| `AI_FALLBACK_ENABLED` | `true` |
| `STT_ALLOW_KEY_INHERITANCE` | `true` |
| `RECOMMEND_ALLOW_KEY_INHERITANCE` | `true` |

> **Source verification note:** `backend/app/config.py` has **no** separate `SCOPEGUARD_ENABLED`, `WHAT_IF_ENABLED`, or `TRANSLATE_ENABLED` flags. What-If Lab is deterministic zero-AI, ScopeGuard routes interpretation through the active Gateway credentials, and Translation uses `GEMINI_TRANSLATION_API_KEY` (or inherits `GEMINI_API_KEY`).

#### F. Timeout, Reliability & Rate-Limit Configuration
| Variable | Exact Preview Value |
|---|---|
| `AI_REQUEST_TIMEOUT_SECONDS` | `18` |
| `AI_TOTAL_TIMEOUT_SECONDS` | `35` |
| `AI_MAX_RETRIES` | `1` |
| `AI_PROVIDER_COOLDOWN_SECONDS` | `60` |
| `AI_MAX_CONCURRENT_REQUESTS` | `4` |
| `AI_MAX_OUTPUT_TOKENS` | `8192` |
| `MIN_REQUEST_CHARS` | `20` |
| `MAX_REQUEST_CHARS` | `12000` |
| `RATE_LIMIT_REQUESTS_PER_MINUTE` | `12` |
| `STT_LANGUAGE` | `en` |
| `STT_MAX_AUDIO_DURATION_SECONDS` | `120` |
| `STT_MAX_UPLOAD_BYTES` | `10485760` |
| `STT_REQUEST_TIMEOUT_SECONDS` | `30` |
| `STT_MAX_RETRIES` | `1` |
| `STT_MAX_CONCURRENT_REQUESTS` | `2` |
| `RECOMMEND_MAX_CANDIDATES` | `10` |
| `RECOMMEND_MAX_RESULTS` | `6` |
| `RECOMMEND_REQUEST_TIMEOUT_SECONDS` | `25` |
| `RECOMMEND_TOTAL_TIMEOUT_SECONDS` | `40` |
| `RECOMMEND_MAX_RETRIES` | `1` |
| `RECOMMEND_MAX_CONCURRENT_REQUESTS` | `2` |

*(Do **not** manually hardcode `PORT` on Render — Render injects `$PORT` automatically.)*

---

## 2. Frontend — New Separate Vercel Project (`briefready-v2-preview`)

In **Vercel Dashboard → Add New → Project**:
- **Import Repository:** `Anshif912/BriefReady`
- **Project Name:** `briefready-v2-preview`
- **Production Branch:** `develop/v2` *(change inside **this new project only** — leave `brief-ready-sepia-six` on `main`!)*
- **Framework Preset:** `Vite`
- **Root Directory:** `frontend`
- **Install Command:** `npm ci`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:**
  - `VITE_API_BASE_URL` = `https://<ACTUAL-PREVIEW-BACKEND>.onrender.com` *(no trailing slash; **never** `localhost` or `briefready-backend-o47a.onrender.com`; **zero** API keys in any `VITE_*` var)*
- **Deployment Protection:** Verify preview URL is publicly accessible (no Vercel Login wall) or document protection explicitly before final QA.

After Vercel finishes deploying, copy its exact `https://<project>.vercel.app` origin into Render `briefready-v2-preview` → **Environment → `ALLOWED_ORIGINS`** and redeploy the preview backend.

---

## 3. Tear-Down / Disable Preview Without Touching Stable Production
- **Render:** Delete or suspend **only** `briefready-v2-preview` (never `briefready-backend`).
- **Vercel:** Delete or pause **only** `briefready-v2-preview` (never `brief-ready-sepia-six`).
- Stable `main` / `v1.0.0` remains completely untouched at `ae1b082`.

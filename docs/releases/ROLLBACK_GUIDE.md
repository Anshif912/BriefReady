# BriefReady — Production Rollback Guide (v2.0 Live → v1.0.0 Stable)

**Current Production Release (v2.0):** Branch `main` (frozen authoritative URLs below)  
**Protected Fallback Release (v1.0.0):** Tag **`v1.0.0`** (`9303abd`) → Commit **`ae1b082aa40aaa08eee8e83d2d065638cde3c3b8`**

## 1. Frozen Authoritative Production Endpoints (No Secret Values)

### Frontend — Vercel (`brief-ready-sepia-six`)
- **Authoritative URL:** https://brief-ready-sepia-six.vercel.app/
- **Production Branch:** `main`
- **Root Directory:** `frontend` · **Install:** `npm ci` · **Build:** `npm run build` · **Output:** `dist`
- **Environment Variable:** `VITE_API_BASE_URL=https://briefready-v2-preview.onrender.com` *(no trailing slash; zero AI keys)*

### Backend — Render (`briefready-v2-preview`)
- **Authoritative URL:** https://briefready-v2-preview.onrender.com
- **Branch:** `main` *(single worker required)*
- **Root Directory:** `backend` · **Runtime:** Python `3.11.7` (`backend/runtime.txt`)
- **Build:** `pip install -r requirements.txt`
- **Start:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`
- **Health Check Path:** `/api/v1/health`
- **Environment Variable Names:** `PYTHON_VERSION`, `ALLOWED_ORIGINS=https://brief-ready-sepia-six.vercel.app`, `TRUST_PROXY_HEADERS=true`, `GEMINI_API_KEY` *(secret)*, `GEMINI_MODEL`, `GROQ_API_KEY` *(secret)*, `GROQ_MODEL`, `GROQ_STT_API_KEY` *(dedicated secret)*, `GROQ_STT_MODEL`, `GROQ_RECOMMENDATION_API_KEY` *(dedicated secret)*, `GROQ_RECOMMENDATION_MODEL`, `VOICETRACE_ENABLED`, `RECOMMEND_ENABLED`, `AI_FALLBACK_ENABLED`, `STT_ALLOW_KEY_INHERITANCE`, `RECOMMEND_ALLOW_KEY_INHERITANCE`, `GEMINI_TRANSLATION_API_KEY` *(optional)*, `GEMINI_VERIFICATION_API_KEY` *(optional)*, plus timeout/rate-limit variables documented in `docs/releases/V2_PREVIEW_ENVIRONMENT.md`.

### Legacy v1.0.0 Backend Reference (`briefready-backend-o47a`)
- **Legacy URL:** https://briefready-backend-o47a.onrender.com *(no longer linked from `brief-ready-sepia-six.vercel.app`)*
- Retained strictly for historical reference / `v1.0.0` rollback compatibility (`ALLOWED_ORIGINS=https://brief-ready-sepia-six.vercel.app`).

## 2. Verified External Backups (Zero Secrets Stored)
| Bundle Path | Verified State |
|---|---|
| `C:\BriefReady-backups\briefready-v1.0.0.bundle` (`6,488,105 bytes`) | `git bundle verify` OK (`v1.0.0` → `ae1b082`) |
| `C:\BriefReady-backups\briefready-pre-merge-main-f0ee930.bundle` | `git bundle verify` OK (all 7 refs prior to v2 merge) |
| `C:\BriefReady-backups\briefready-v2-pre-preview-523984b.bundle` | `git bundle verify` OK |
| `C:\BriefReady-backups\briefready-v2-pre-6e1e-bf644f8.bundle` | `git bundle verify` OK |

## 3. Non-Destructive Rollback Procedure (Target: `v1.0.0` at `ae1b082`)

> Do **not** force-push `main` and do **not** move or delete tag `v1.0.0`. Always roll back frontend and backend as a compatible pair.

### Step 1 — Git Revert (Universal, Free-Tier Safe)
```powershell
cd C:\BriefReady
git checkout main
git revert --no-commit ae1b082..HEAD
git commit -m "revert: restore BriefReady v1.0.0 stable state (ae1b082)"
git push origin main
```
*(Offline recovery option: `git clone C:\BriefReady-backups\briefready-v1.0.0.bundle C:\BriefReady-recovered` and `git checkout v1.0.0`.)*

### Step 2 — Vercel Rollback (`brief-ready-sepia-six`)
1. Open **Vercel Dashboard → `brief-ready-sepia-six` → Deployments**.
2. Locate the verified `ae1b082` deployment and click **`⋯` → Instant Rollback**.
3. If restoring the legacy `v1.0.0` backend as well, set **`VITE_API_BASE_URL=https://briefready-backend-o47a.onrender.com`** (zero AI keys) and redeploy `ae1b082` so `v1.0.0` frontend points to a compatible `v1.0.0` backend.

### Step 3 — Render Rollback (`briefready-v2-preview` or `briefready-backend-o47a`)
1. On **Render**, roll back `briefready-v2-preview` (or `briefready-backend-o47a`) to commit `ae1b082`, OR allow the non-destructive `git revert` push on `main` to redeploy `ae1b082`.
2. Confirm exact `ALLOWED_ORIGINS=https://brief-ready-sepia-six.vercel.app`, `TRUST_PROXY_HEADERS=true`, `GEMINI_API_KEY`, `GROQ_API_KEY`, and `--workers 1`.

### Step 4 — Post-Rollback Verification
- `https://brief-ready-sepia-six.vercel.app/` returns `HTTP 200` with `0` console errors.
- Active backend `/api/v1/health` returns `HTTP 200` (`status: ok`).
- Exact CORS preflight succeeds for `https://brief-ready-sepia-six.vercel.app` and rejects `https://evil.example.com`.
- Typed `/analyze` → `/review` → `/brief` → PDF workflow completes cleanly.

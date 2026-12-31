# BriefReady — Production Rollback Guide (v1.0.0 Stable)

**Protected Release:** Tag `v1.0.0` → Commit `ae1b082`  
**Development Branch:** `develop/v2` (isolated — **never** auto-deploys to stable Render service)

## 1. Platform Configuration Snapshot (No Secret Values)

### Backend — Render (`briefready-backend`)
- **URL:** https://briefready-backend-o47a.onrender.com
- **Branch:** `main` (manual/auto deploy from `main` ONLY — do **not** change Production Branch to `develop/v2`)
- **Root Directory:** `backend`
- **Runtime:** Python `3.11.7` (`backend/runtime.txt`)
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`
- **Health Check Path:** `/api/v1/health`
- **Environment Variable Names:** `PYTHON_VERSION`, `GEMINI_API_KEY` *(secret)*, `GEMINI_MODEL`, `GROQ_API_KEY` *(secret)*, `GROQ_MODEL`, `ALLOWED_ORIGINS`, `TRUST_PROXY_HEADERS`, `AI_REQUEST_TIMEOUT_SECONDS`, `AI_TOTAL_TIMEOUT_SECONDS`, `AI_MAX_RETRIES`, `AI_PROVIDER_COOLDOWN_SECONDS`, `AI_MAX_CONCURRENT_REQUESTS`, `AI_MAX_OUTPUT_TOKENS`, `AI_FALLBACK_ENABLED`, `RATE_LIMIT_REQUESTS_PER_MINUTE`, `MIN_REQUEST_CHARS`, `MAX_REQUEST_CHARS`.

### Frontend — Vercel (`brief-ready-sepia-six`)
- **URL:** https://brief-ready-sepia-six.vercel.app/
- **Production Branch:** `main`
- **Root Directory:** `frontend`
- **Build Command:** `npm run build` · **Output:** `dist`
- **Environment Variable Names:** `VITE_API_BASE_URL` *(set to `https://briefready-backend-o47a.onrender.com`; zero AI keys)*.
- **Warning for Vercel Preview Deployments:** If Vercel automatically builds previews for `develop/v2`, preview frontends calling the stable v1.0 Render backend **must** stay backward-compatible (e.g., gracefully handle `404` on new v2 endpoints like `/api/v1/translate`, falling back without crashing v1.0!). Do **not** point `main` or production `VITE_API_BASE_URL` at an experimental backend.

## 2. Hosting Rollback Procedures

### A. Vercel Frontend Instant Rollback
1. Open **Vercel Dashboard → `brief-ready-sepia-six` → Deployments**.
2. Locate the verified deployment built from commit **`ae1b082`** (or `9e34a63` if checking code only).
3. Click **`⋯` → Instant Rollback** (promotes that immutable build immediately with zero rebuild wait).
4. Verify `https://brief-ready-sepia-six.vercel.app/` returns `HTTP 200` and `/request` loads cleanly.

### B. Render Backend Rollback
1. Open **Render Dashboard → `briefready-backend` → Events / Deploys**.
2. Locate the last verified live deploy from commit **`ae1b082`** (or `9e34a63`).
3. On Render's web dashboard, click **Rollback to this deploy** (note: **Render Free Tier** does not always retain unlimited historical rollbacks; if unavailable, follow Option C below using Git).
4. Verify `https://briefready-backend-o47a.onrender.com/api/v1/health` returns `HTTP 200` (`status: ok`).

### C. Git Rollback (Universal — Works on Free Plans)
If a bad commit ever reached `main`:
```powershell
cd C:\BriefReady
git checkout main
git revert --no-commit <bad-commit>..HEAD   # Non-destructive revert (never force-push shared history)
git commit -m "revert: restore BriefReady v1.0.0 stable state"
git push origin main
```
Or restore from the verified external local bundle:
```powershell
git clone C:\BriefReady-backups\briefready-v1.0.0.bundle C:\BriefReady-recovered
cd C:\BriefReady-recovered
git checkout v1.0.0
```
*(Remember to re-add `backend/.env` locally from your secure password manager — secrets are never stored in the bundle.)*

## 3. Version 2.0 Isolation Checklist
- All Stage 6C+ work lives strictly on `develop/v2`.
- Never merge `develop/v2` into `main` until regression tests, multilingual QA, and live preview verification pass.
- Never move or delete tag `v1.0.0`.

# Stage 6E — Preview Deployment Report

**Status:** **PENDING — DEPLOYMENT ACCESS / CLI UNAVAILABLE LOCALLY**  
**Date:** December 31, 2026  
**Target Branch:** `develop/v2` *(never `main`)*  
**Protected Production (`v1.0.0` at `ae1b082`):** **UNTOUCHED** — https://brief-ready-sepia-six.vercel.app/ and https://briefready-backend-o47a.onrender.com remain unchanged.

## 1. Why Preview Deployment Was Not Automatically Executed

- Neither `vercel`, `render`, nor `gh` CLI tools are installed or authenticated in this local Windows environment (`Get-Command vercel, render, gh` returned empty).
- In accordance with Stage 6E strict safety rules, **stable v1.0.0 production was NOT silently substituted for preview**, and `develop/v2` was **NOT** merged into `main`.

## 2. Prepared Configuration Files (Verified Ready)

- **[render.yaml](file:///C:/BriefReady/render.yaml):** Updated in Stage 6E to include **all** v2.0 env var names (`VOICETRACE_ENABLED`, `GROQ_STT_API_KEY`, `GROQ_STT_MODEL`, `STT_*`, `RECOMMEND_ENABLED`, `GROQ_RECOMMENDATION_API_KEY`, `GROQ_RECOMMENDATION_MODEL`, `RECOMMEND_*`, `GEMINI_TRANSLATION_*`, `GEMINI_VERIFICATION_*`) with `sync: false` for all secrets and `--workers 1`.
- **[backend/runtime.txt](file:///C:/BriefReady/backend/runtime.txt):** `python-3.11.7` (verified via clean venv install + `pip check` OK).
- **[frontend/vercel.json](file:///C:/BriefReady/frontend/vercel.json):** SPA catch-all rewrite to `/index.html` + `nosniff`, `DENY`, `no-referrer` headers.

## 3. Manual Steps for Team Leader to Spin Up Isolated v2 Preview

1. **Create a separate Render Web Service** (e.g., `briefready-backend-v2-preview`):
   - Connect GitHub repo `Anshif912/BriefReady`, **Branch: `develop/v2`**, **Root Directory: `backend`**, **Plan: Free**.
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`
   - **Health Check Path:** `/api/v1/health`
   - Set environment variables listed in [docs/DEPLOYMENT.md](../DEPLOYMENT.md) (secret values copied privately from local `backend/.env`; never commit values). Set `VOICETRACE_ENABLED=false` if releasing Option B without human voice validation.
2. **Deploy Vercel Preview for `develop/v2`:**
   - In Vercel Project Settings → Environment Variables → **Preview scope only** (branch `develop/v2`), set `VITE_API_BASE_URL=https://<preview-render-url>.onrender.com` (no trailing slash). **Zero AI keys in Vercel!**
   - Trigger preview deploy on `develop/v2` and copy the exact preview origin `https://<preview-slug>.vercel.app`.
3. **Lock Preview CORS:**
   - On `briefready-backend-v2-preview`, set `ALLOWED_ORIGINS=https://<preview-slug>.vercel.app` (exact origin, no `*`, no trailing slash).
4. **Verify Live Preview:**
   - Confirm `/api/v1/health` returns HTTP `200` with all 6 task blocks configured, run the 5-feature smoke flow, and time one genuine idle cold start (`BLK-07`).

*Once executed, update this report with actual preview URLs, deployed commit IDs, HTTP status codes, and cold-start timings.*

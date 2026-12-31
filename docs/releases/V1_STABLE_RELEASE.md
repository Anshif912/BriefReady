# BriefReady v1.0.0 — Stable Production Release

**Release Tag:** `v1.0.0` (annotated tag object `9303abd` → commit **`ae1b082aa40aaa08eee8e83d2d065638cde3c3b8`**)  
**Protected Branch:** `main` (untouched during Version 2.0 development on `develop/v2`)  
**Team:** Supreme Quads (`Anshif H`, `Dhanuja V`, `Jeevanraj S S`, `Gayathri P`)  
**Tagged Date:** December 31, 2026  

## 1. Live Production Endpoints (v1.0.0 Stable)
- **Frontend (Vercel):** https://brief-ready-sepia-six.vercel.app/
- **Backend (Render Free Tier, `--workers 1`):** https://briefready-backend-o47a.onrender.com
- **Health Endpoint:** https://briefready-backend-o47a.onrender.com/api/v1/health
- **Public GitHub Repo:** https://github.com/Anshif912/BriefReady
- **GitHub Tag:** https://github.com/Anshif912/BriefReady/releases/tag/v1.0.0 *(manual GitHub Release draft notes below — `gh` CLI is not installed locally)*

## 2. Release History Included in `v1.0.0`
- `71769d2` — `chore: initial BriefReady release candidate (Stage 1-6 hardened)`
- `300e250` — `fix: resolve production HTTPX dependency conflict` (`httpx==0.27.2 → 0.28.1` for `google-genai==1.56.0`)
- `9e34a63` — `fix: pin rule IDs on recalc, add Client clarified badge, drop blank PDF page`
- `ae1b082` — `docs: record live 9e34a63 post-patch verification results`

## 3. Verified External Local Backup
- **Location:** `C:\BriefReady-backups\briefready-v1.0.0.bundle` (`6,488,105 bytes`)
- **Integrity check:** `git bundle verify` passed (`complete history`, `sha1`, refs: `main`, `origin/main`, `v1.0.0`, `HEAD`).
- **Restoration test:** Fresh `git clone` into `%TEMP%\briefready-v1-restore-check` verified **`RESTORED_HEAD=ae1b082`**, **`HAS_ENV=False`** (zero secrets), **`HAS_REQS=True`**, **`TAGS=v1.0.0`**, then temp folder deleted.
- **Excluded:** `backend/.env`, all real `.env` files, API keys, `node_modules/`, `.venv/`, `dist/`, `.agents/`, browser auth state.

## 4. Verified Production Evidence Summary
- **Backend tests:** `68 passed, 2 skipped, 1 warning` (clean Python `3.11.7` venv `pip check` clean, `2/2` live SDK smoke tests passed).
- **Live E2E (`SC-A/B/C`):** `30/30` exact UTF-16 quotes, `3/3` exact initial Slide 6 PRS (`41`, `40`, `76`), `0` RRPA errors, `3/3` acyclic, `SC-A` recalc verified live (`29/59 = 49%`, `r16_w=4`, `q16_budget=True`, `r13_clarified=True`, `0` extra `/analyze` calls).
- **Live Accessibility & Responsive:** `0` `axe-core` WCAG 2A/2AA violations across all 6 routes; `0 px` overflow across `1920×1080`–`320×640`.
- **Live PDF:** `5 pages, 292,240 bytes`, zero blank trailing page, `Client clarified` badge present.
- **Security:** Exact-origin CORS (`400` on unapproved origin), security headers active, `0` API keys or `localhost` refs in live Vercel bundle.

## 5. Known Limitations at `v1.0.0` (Addressed in v2.0 / Disclosed)
- Cross-domain keyword collisions (`slot capacity` on furniture, `inventory schema` on event export, `₹100` fee suppressing `GEN-BUDGET`).
- Interface language English-only; `prod_brief_c_tamil.pdf` contained English-translated summaries rather than Tamil prose.
- Genuine Render Free Tier idle cold start not yet observed/measured; deployed Gemini→Groq failover not artificially forced.
- Single-worker in-memory rate limits/cooldowns; unauthenticated `humanConfirmed` checkbox.
- GitHub Release UI note: To publish a formatted GitHub Release page for tag `v1.0.0`, open **GitHub → Releases → Draft a new release → Choose tag `v1.0.0` → Title: `BriefReady v1.0.0 — Stable Production Release`**, paste this summary, and click **Publish release**.

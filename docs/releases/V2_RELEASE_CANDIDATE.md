# BriefReady v2.0 — Release Candidate Manifest

**Team:** Supreme Quads (`Anshif H`, `Dhanuja V`, `Jeevanraj S S`, `Gayathri P`)  
**Branch:** `main` *(v2.0 promoted from `develop/v2`; tag `v1.0.0` remains protected at `ae1b082`)*  
**Frozen Production URLs:** https://brief-ready-sepia-six.vercel.app/ ↔ https://briefready-v2-preview.onrender.com  
**Pre-UI Refinement Backup Bundle:** `C:\BriefReady-backups\briefready-v2-pre-ui-e743513.bundle` (`15,818,012 bytes`, `git bundle verify` OK)  
**Pre-6E Backup Bundle:** `C:\BriefReady-backups\briefready-v2-pre6e-17f70a7.bundle` (`13,396,921 bytes`, `git bundle verify` OK)  
**Protected v1.0.0 Bundle:** `C:\BriefReady-backups\briefready-v1.0.0.bundle` (`6,488,105 bytes`, `git bundle verify` OK)  
**Feature Freeze Status:** **FROZEN** (Stage 6E bug/doc/security hardening only; zero new features)  
**Date:** December 31, 2026

## 1. Integrated Scope (Five Intelligence Components)

| Component | Key Endpoints | AI Dependency | Verification State |
|---|---|---|---|
| **Resolve** | `/api/v1/analyze`, `/api/v1/resolve/recalculate` | Extraction only (`recalculate` = **0 AI**) | Live EN/HI/TA verified; `18/18` exact UTF-16 quotes |
| **VoiceTrace** | `/api/v1/transcribe`, `/api/v1/voicetrace/align` | Whisper EN only (`align` = **0 AI**) | Synthetic WAV live smoke passed; **`BLK-01` human voice eval DEFERRED** |
| **Recommend** | `/api/v1/recommendations/{generate,preview-scope,apply-scope}` | `generate` only (`preview`/`apply` = **0 AI**) | Live dedicated-key Groq verified (`2,296 ms`, `6` items) |
| **What-If Lab** | `/api/v1/what-if/{simulate,plan,compare}` | **0 external AI calls** | Verified by provider spy + 15/15 exhaustive oracle fixtures |
| **ScopeGuard** | `/api/v1/scopeguard/{interpret,diff,preview,apply,compare,restore}` | `interpret` only (explicit action; rest = **0 AI**) | Live Gemini native verified (`2,311 ms`, `isFallback: false`) |

## 2. Frozen & Custom Mathematical Definitions

- **PRS (Slide 6 exact):** `100 × SUM(w_i × s_i) / SUM(w_i)`, `s_i = 1` if confirmed, `0` otherwise.
- **RRPA (Slide 6 exact):** `P = 0.4C + 0.35D + 0.25R`; graph convention `A → B` means `B` depends on `A`.
- **ReRPA:** `100 × (0.30V + 0.25F + 0.20R + 0.15D + 0.10(1 − E))`.
- **MRG:** `100 × w_i × (1 − s_i) / W` (fixed scope only).
- **DUC:** Unique active nodes newly unblocked by the selected hypothetical resolution set.
- **SCE:** `100 × SUM(w*_i × c_i) / SUM(w*_i)` over `baseline ∪ proposed` active identities.
- **DBR:** Unique authoritative descendants excluding directly changed IDs (evaluated independently on `baseline_g` and `proposed_g`, then unioned).
- **Readiness Delta:** `PRS_proposed − PRS_baseline`.

## 3. Release Readiness Gates (Stage 6E)

| Gate | Status | Evidence |
|---|---|---|
| Stable `v1.0.0` protected (`ae1b082`, bundle OK) | **Passed** | `V1_STABLE_RELEASE.md`, `git bundle verify` |
| Clean Python `3.11.7` `requirements.txt` + `pip check` | **Passed** | `No broken requirements found.` |
| Backend automated suite | **Passed** | `152 passed, 2 skipped, 2 warnings in 15.95s` |
| Frontend static checks (`tsc`, `eslint`, `vite build`) | **Passed** | `0` errors, `0` warnings, `565ms` build |
| Uninterrupted Playwright E2E (Chrome & Edge) | **Passed** | `44 passed (3.7m)` (`--workers=1`) |
| Bounded live smokes (all 6 AI Gateway tasks) | **Passed** | `STAGE6E_LIVE_PROVIDER_REPORT.md` (0 fallbacks) |
| Secret scan | **Passed** | `0` forbidden hits |
| Stage 6E.1 Premium UI / Typography / Motion / Final Unslop Audit | **Passed** | `STAGE6E1_PREMIUM_UI_REFINEMENT_REPORT.md`, `STAGE6E1_UNSLOP_FINAL_AUDIT.md`, `STAGE6E1_POST_UI_REGRESSION_REPORT.md` |
| Human English voice evaluation (`BLK-01`) | **Deferred — Human Validation Pending** | `STAGE6E_HUMAN_VALIDATION_CHECKLIST.md` |
| Isolated v2 Preview Deployment (Render + Vercel) | **Pending Hosting Access** | `STAGE6E_PREVIEW_DEPLOYMENT_REPORT.md` |
| Genuine Render cold start (`BLK-07`) | **Pending** | `STAGE6E_COLD_START_REPORT.md` |
| Production deployment & approval (`Phase G/H`) | **Awaiting Explicit Team-Leader Authorization** | `STAGE6E_PRODUCTION_SMOKE_REPORT.md` |

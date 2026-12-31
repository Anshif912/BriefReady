# Stage 6D.3B + 6D.4 — Regression Report

**Branch:** `develop/v2`  
**Base Commit:** `6803dc5` (protected `main` and `v1.0.0` untouched at `ae1b082`)  
**Date:** December 31, 2026

## 1. Automated Verification Summary

| Suite | Result | Notes |
|---|---|---|
| **Backend pytest** (`python -m pytest -q`) | **`143 passed, 2 skipped, 1 warning`** (`19.79s`) | `+16` new Stage 6D.3B & 6D.4 tests; 2 opt-in live tests skipped; 1 benign upstream Starlette `import multipart` warning (`BLK-10`). |
| **Frontend TypeScript** (`npm run typecheck`) | **`0 errors`** | Strict mode clean. |
| **Frontend ESLint** (`npm run lint`) | **`0 errors, 0 warnings`** | Clean across all pages, hooks, and components. |
| **Frontend Production Build** (`npm run build`) | **Succeeded (`1.12s`)** | Lazy chunk `ScopeGuardPage` = `24.33 kB` (`6.49 kB` gzip). |
| **Uninterrupted Playwright E2E** (`npx playwright test --workers=1`) | **`44 passed (4.1m)`** across Chrome & Edge | Zero retries, zero skipped specs, zero console errors, zero serious/critical `axe-core` violations, zero overflow at `1024px` & `320px`. |

## 2. Genuine Visual & PDF Evidence (`docs/qa/scopeguard/`)

- `rc01_fresh_exclusion_brief.pdf` + `rc01_fresh_p1..p3.png` — Fresh post-fix `RC-01` A4 folio proving `R-04` (`Excluded mobile application in phase one`) is absent from `Confirmed scope` and `Constraints`, and sits strictly inside **`Out of scope & excluded items`** (`Excluded / Optional`, true active `PRS = 44%`).
- `sg_01_baseline_workspace.png` — Calm editorial baseline `/scopeguard` view (`V1 · rev-1`, partial vs complete mode selector).
- `sg_02_diff_conflict_sce_dbr.png` — Side-by-side `PREVIOUS (V1)` vs `PROPOSED` changes (`modified`, `scope membership changed + conflict`, `added`, `unchanged`), `PRS 44.4% → 45.5% (+1.01 pts)`, `SCE 30.3% (10/33)`, `DBR 0 indirect (3 direct)`.
- `sg_03_committed_v2_timeline.png` — Committed **`V2 — Approved client update`** (`2 / 10`), `V1` preserved with **`Restore as new version`**, and `Compare latest two versions`.
- `sg_04_mobile_390_hi.png` — `390px` Hindi mobile UI (`ScopeGuard संस्करण एवं बदलाव समीक्षा`), crisp Devanagari, zero overflow.

## 3. Defects Discovered & Closed During Regression

1. **Non-additive `DUC` tie-breaking in Planner DP & duplicate blocker questions:** Fixed via exact bitmask branch-and-bound (`pool ≤ 12`) and per-requirement question dedup (`STAGE6D3B_ALGORITHM_CORRECTNESS_REPORT.md`).
2. **Truncated WebM EBML container accepted (`bad.webm`):** Fixed in [audio_validation.py](file:///C:/BriefReady/backend/app/utils/audio_validation.py) by requiring Matroska `Segment` + `Cluster` elements when `Info.Duration` is absent.
3. **`unresolved_membership` safety cap:** Enforced in [engine.py](file:///C:/BriefReady/backend/app/intelligence/engine.py) so uncertain scope membership is capped to `unclear`.

## 4. Open Manual / Stage 6E Items

- `BLK-01` (P1 — Human): 12 real human English recordings (`VT-01`–`VT-12`) & physical mic checks.
- `BLK-07` (P2 — Prod): Render cold-start timing during Stage 6E.
- `BLK-08` (P3): Manual GitHub Release UI entry for `v1.0.0`.
- `BLK-09` (P3): Manual NVDA/VoiceOver screen-reader pass.
- `BLK-10` (P3 — Accepted): Upstream `starlette 0.38.6` `import multipart` deprecation warning.

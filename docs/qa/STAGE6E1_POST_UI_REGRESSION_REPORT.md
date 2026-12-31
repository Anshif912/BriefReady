# Stage 6E.1 — Post-UI Refinement Regression Report

**Date:** December 31, 2026  
**Branch:** `develop/v2` *(base `e743513`; pre-UI bundle `C:\BriefReady-backups\briefready-v2-pre-ui-e743513.bundle` verified OK)*

## 1. Automated Regression Totals (Fresh After Final Unslop Fixes)

| Suite | Command / Environment | Result | Notes |
|---|---|---|---|
| **Backend pytest** | `pytest -q` (clean Python `3.11.7` venv) | **`152 passed, 2 skipped, 2 warnings in 18.84s`** | Zero backend files modified; 2 opt-in live tests skipped; 2 disclosed upstream Starlette warnings (`BLK-10` + `BlockingPortal` alias) |
| **Frontend TypeScript** | `npm run typecheck` (`tsc --noEmit`) | **`TC_EXIT=0`** | Strict mode, zero errors |
| **Frontend ESLint** | `npm run lint` (`eslint .`) | **`LINT_EXIT=0`** | Zero errors, zero warnings |
| **Frontend Production Build** | `npm run build` (`vite build`) | **`BUILD_EXIT=0` (`1.40s`)** | `index-Dkkp0Ifu.js` `437.21 kB` (`128.12 kB` gzip); CSS `51.41 kB` (`9.65 kB` gzip); `0` new npm deps |
| **Uninterrupted Playwright E2E** | `npx playwright test --workers=1 --reporter=list` | **`44 passed (3.8m)`** | **ONE uninterrupted run** across Chrome (`22`) & Edge (`22`) |
| **21 Lang × Viewport Overflow** | `en`/`hi`/`ta` × `1920`, `1440`, `1024`, `768`, `390`, `375`, `320` | **`overflowReport: []`** | `0` overflow across every combination |
| **Reduced-Motion Check** | `reducedMotion: 'reduce'` (`verify_ui_motion_and_pdf.mjs`) | **`opacity: "1", animDuration: "0s", transform: "none"`** | Immediately visible, zero stalled fade |
| **Console Errors (13 Screens)** | `capture_ui_refinement.mjs after` | **`[]`** | Zero console errors |
| **Fresh A4 PDF Export** | `brief_en_ledger.pdf` (`RC-01`) | **`3 pages, 228,273 bytes`** | Visually inspected `p1..p3.png`: zero blank/clipped pages, hairline archival ledger, `R-04` excluded |

## 2. Two Real `axe-core` Defects Caught & Fixed During Regression
1. **`RecommendationsPage.tsx` (`only-dlitems`):** First Playwright run caught `<dl>` holding a 4th `<div>` containing `<span>` children. Replaced with semantic `<div>` grid inside `RecommendationCard`.
2. **`index.css` (`color-contrast` mid-fade):** First Playwright run caught `#5b6652` trust-strip text mid-transition inside `hero-enter` (`3.28:1` during opacity fade on Hindi `/`). Switched `.hero-enter` to **frame-0 `opacity: 1` + compositor `translateY(9px → 0)`** (`5.5:1` from frame 0) and `.route-enter` to `opacity: 0.96 → 1`.

*After both fixes, the fresh uninterrupted 44-test Playwright run passed `44/44` cleanly.*

## 3. Existing Pending Items (Unchanged)
- **`BLK-01`:** Real human English voice evaluation (`VT-01`–`VT-12`) deferred to Jan 1, 2027.
- **`BLK-04`:** Conservative `unclear` fallback when Layer D semantic verifier is unavailable/ambiguous.
- **`BLK-07`:** Genuine idle Render cold start pending preview/prod deployment.
- **`BLK-08`:** Manual `v1.0.0` GitHub Release UI entry.
- **`BLK-09`:** Manual NVDA/VoiceOver screen-reader pass.
- **`BLK-10`:** Disclosed upstream Starlette deprecation warnings.

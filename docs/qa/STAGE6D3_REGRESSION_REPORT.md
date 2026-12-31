# Stage 6D.2B + 6D.3 — Regression Report

**Branch:** `develop/v2`  
**Base Commit:** `f64ab4e` (protected `main` and `v1.0.0` untouched at `ae1b082`)  
**Date:** December 31, 2026

## 1. Automated Verification Summary

| Suite | Result | Notes |
|---|---|---|
| **Backend pytest** (`python -m pytest -q`) | **`127 passed, 2 skipped, 1 warning`** (`16.28s`) | `+32` new tests across Stage 6D.2B closures & Stage 6D.3 What-If Lab; 2 opt-in live tests skipped; 1 benign upstream Starlette `import multipart` warning (`BLK-10`). |
| **Frontend TypeScript** (`npm run typecheck`) | **`0 errors`** | Strict mode clean. |
| **Frontend ESLint** (`npm run lint`) | **`0 errors, 0 warnings`** | Clean across all pages & hooks. |
| **Frontend Production Build** (`npm run build`) | **Succeeded (`779 ms`)** | Lazy chunk `WhatIfPage` = `27.04 kB` (`6.99 kB` gzip). |
| **Uninterrupted Playwright E2E** (`npx playwright test --workers=1`) | **`42 passed (3.6m)`** across Chrome & Edge | Zero retries, zero skipped specs, zero console errors, zero serious/critical `axe-core` violations. |

## 2. Defects Found & Fixed During Final Regression

1. **Missing accessible label on `#what-if-target-num`:** Caught by `axe-core` WCAG 4.1.2 inside `whatIf.spec.ts`; added `aria-label={t.whatIf.targetLabel}` on `#what-if-target-num` and `aria-label="Scenario name"` on the scenario input.
2. **`320px` horizontal overflow in `WhatIfPage.tsx`:** Caught by both Chrome & Edge `whatIf.spec.ts`; fixed with `min-w-0` on `<aside>`, vertical stacking (`flex-col sm:flex-row`) on the scenario-save bar, and `max-w-full` on the recommendation `<select>`.
3. **Zero-AI compute routes sharing tight `12/min` AI rate limiter (`RATE-01`):** Discovered when rapid What-If checkbox toggling + E2E runs hit `HTTP 429` on `/api/v1/resolve/recalculate`; added a dedicated `compute_rate_limiter` (`120/min`) for zero-AI deterministic routes while keeping `12/min` strictly on external AI endpoints.

## 3. Genuine Demo Evidence (`docs/qa/what-if/`)

- `wi_01_baseline_and_mrg.png` — Baseline `50.0%` (`15/30`), MRG selector, Planner, Recommendations, Dependency/Blocker panel.
- `wi_02_selected_and_planner.png` — Hypothetical `76.7%` (`+26.67 pts`, dashed card) alongside unchanged `Actual PRS: 50.0%` + `Exact minimum · 3 Q · 0.5 ms`.
- `wi_03_rec_impact_and_scenarios.png` — Adding `REC-01` unresolved lowers hypothetical PRS to **`46.9% (−3.13 pts)`** with explicit denominator-expansion warning; saved scenarios A & B side by side.
- `wi_04_mobile_390_hi.png` — `390px` Hindi UI (`What-If तैयारी प्रयोगशाला`), crisp Devanagari, zero overflow.
- `wi_05_unchanged_actual_brief.png` — Actual `BriefPage` unchanged (`R-05`/`R-06`/`R-07`/`R-08` remain `To be confirmed`, `REC-01` outside approved scope).

## 4. Open Items

- **`BLK-01` (P1 — Human Validation Required):** 12 real human English voice recordings (`VT-01`–`VT-12`) and physical desktop/mobile microphone checks remain pending (team leader authorized proceeding while openly tracked).
- **`BLK-07` / `BLK-08` / `BLK-09`:** Production cold-start timing (Stage 6E), manual `v1.0.0` GitHub Release UI entry, manual NVDA/VoiceOver screen-reader pass.

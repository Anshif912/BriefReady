# Stage 6E — Final Regression Report

**Date:** December 31, 2026  
**Branch:** `develop/v2` *(base `17f70a7`; pre-6E backup bundle verified)*

## 1. Clean Environment & Automated Verification Totals

| Suite | Command / Environment | Result | Notes |
|---|---|---|---|
| **Clean Python `3.11.7` Install** | `py -3.11 -m venv` + `pip install -r backend/requirements.txt` | **`PIP_INSTALL_EXIT=0`** | Matches Render `runtime.txt` (`python-3.11.7`) |
| **Dependency Integrity** | `python -m pip check` | **`No broken requirements found.`** | `httpx==0.28.1`, `python-multipart==0.0.31` verified |
| **Backend pytest (full)** | `pytest -q` (in clean Python `3.11.7` venv) | **`152 passed, 2 skipped, 2 warnings in 15.95s`** | `+9` new Stage 6E tests over `143` baseline; 2 opt-in live tests skipped |
| **Warnings disclosure** | Upstream Starlette `0.38.6` | 2 benign upstream warnings | `import multipart` `PendingDeprecationWarning` (`BLK-10`) + `anyio.abc.BlockingPortal` alias in `starlette/testclient.py` |
| **Frontend TypeScript** | `npm run typecheck` (`tsc --noEmit`) | **`TC_EXIT=0`** | Strict mode, zero errors |
| **Frontend ESLint** | `npm run lint` (`eslint .`) | **`LINT_EXIT=0`** | Zero errors, zero warnings |
| **Frontend Production Build** | `npm run build` (`vite build`) | **`BUILD_EXIT=0` (`565ms`)** | `index-BzQ4voz5.js` `428.58 kB` (`126.04 kB` gzip); lazy `IntelligencePage` `271.88 kB` (`90.52 kB` gzip); `ScopeGuardPage` `25.00 kB` (`6.69 kB` gzip); `WhatIfPage` `26.75 kB` (`6.85 kB` gzip) |
| **Playwright E2E (uninterrupted)** | `npx playwright test --workers=1 --reporter=list` | **`44 passed (3.7m)`** | **ONE uninterrupted run** across Chromium Chrome (`22`) & Edge (`22`); zero retries/reruns |
| **Secret Scan** | `secret_scan.py` | **`FILES_CHECKED=16 FORBIDDEN_HITS=0`** | Zero keys or `.env` values leaked |

## 2. Playwright Coverage Breakdown (`44/44` Green on Chrome & Edge)
- `accessibility.spec.ts` (3×2): `axe-core` WCAG A/AA, 7 viewports (`1920×1080`–`320×640`) zero overflow, reduced motion & skip link.
- `algorithms.spec.ts` (1×2): exact Slide 6 PRS, blocker override, RRPA factors.
- `clarification.spec.ts` (1×2): vague → unconfirmed → verified → reprioritized → zero AI calls on recalc.
- `export.spec.ts` (1×2): brief integrity, copy buttons, edit/reset provenance, A4 PDF export with Tamil text.
- `multilingual.spec.ts` (3×2): EN/HI/TA zero-AI switch, zero overflow & zero serious `axe`, verbatim appendix & translate fallback.
- `navigation.spec.ts` (1×2): full nav, back/forward, direct refresh, opt-in draft save/delete.
- `recommend.spec.ts` (2×2): explicit generate, ReRPA, accept keeps PRS unchanged, preview/apply/withdraw, failure safety.
- `requirements.spec.ts` (1×2): extracted requirements, highlights, filters, zero fabricated missing quotes.
- `resilience.spec.ts` (2×2): HTTP 429/500/503, network drop, input preserved, cancellation, honest fallback badge.
- `scopeGuard.spec.ts` (1×2): partial update, conflict review, diff/preview/apply/restore, What-If stale, i18n, `320px` overflow & `axe`.
- `security.spec.ts` (2×2): XSS inert plain text, zero cross-project state leakage.
- `voicetrace.spec.ts` (2×2): upload validation, consent gate, 429 retry, review, edited warning, delete audio, PDF, EN/HI/TA notice, mic error, overflow & `axe`.
- `whatIf.spec.ts` (2×2): MRG/DUC simulation, excluded guard, Planner (`exact`/`unreachable`/`already achieved`), scenarios, stale detection, Brief unchanged, `320px` overflow & `axe`.

*Note: All live provider smoke results are tracked separately in [STAGE6E_LIVE_PROVIDER_REPORT.md](STAGE6E_LIVE_PROVIDER_REPORT.md).*

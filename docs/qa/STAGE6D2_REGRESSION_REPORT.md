# Stage 6D.2 — Regression Report

**Branch:** `develop/v2`  
**Protected stable release:** `v1.0.0` at `ae1b082` (`main` untouched)  
**Date:** December 31, 2026

## 1. Automated Test Summary

| Suite | Result | Notes |
|---|---|---|
| **Backend pytest** (`python -m pytest -q`) | **`95 passed, 2 skipped, 1 warning`** | 2 live smoke tests opted out (`RUN_LIVE_PROVIDER_TESTS=1`); 1 benign upstream Starlette `import multipart` deprecation warning (`BLK-10`). |
| **Frontend TypeScript** (`npm run typecheck`) | **`0 errors`** | Strict mode clean. |
| **Frontend ESLint** (`npm run lint`) | **`0 errors, 0 warnings`** | Fixed `clearRecommendationsState` `useCallback` deps in `WorkspaceProvider.tsx`. |
| **Frontend Production Build** (`npm run build`) | **Succeeded (`698 ms`)** | Lazy route chunk `RecommendationsPage` = `17.65 kB` (`4.52 kB` gzip). |
| **Full Uninterrupted Playwright E2E** (`npx playwright test --workers=2`) | **`38 passed (1.5m)`** across Chrome & Edge | Zero retries, zero skipped specs, zero console/page errors. |

## 2. E2E Coverage Matrix (Both `chromium-chrome` & `chromium-edge`)

- `algorithms.spec.ts` — Exact Slide-6 `PRS` (`s_i ∈ {1,0}`), blocker override, `RRPA` factors.
- `clarification.spec.ts` — Vague → unconfirmed → verified → reprioritised, zero AI calls on recalc.
- `export.spec.ts` — Brief integrity, copy buttons, edit/reset provenance, A4 Tamil PDF export.
- `multilingual.spec.ts` — EN/HI/TA switch (0 AI calls), zero overflow, zero serious `axe-core` violations, `inputLanguage` hint, translate fallback.
- `accessibility.spec.ts` — `axe-core` WCAG A/AA across primary routes, 7 responsive viewports (`1920px`–`320px`), reduced motion, skip link.
- `navigation.spec.ts` — Back/forward, direct route refresh, opt-in draft save/delete.
- `recommend.spec.ts` — Empty state, zero auto-calls on mount, explicit generate, expandable `ReRPA` breakdown, `axe-core`, Accept/Defer/Undo keeping `PRS` unchanged, Brief unapproved section, **real backend `preview-scope` / `apply-scope` / `withdraw`** (0 extra AI calls), HI/TA UI switch (0 AI calls), `320px` overflow, workspace reset clearing state, provider failure recovery.
- `requirements.spec.ts` — Exact UTF-16 highlights, filters, zero fabricated missing quotes.
- `resilience.spec.ts` — HTTP 429/500/503, network failure, cancellation, honest fallback badge.
- `security.spec.ts` — Plain-text XSS rendering, zero cross-project leakage.
- `voicetrace.spec.ts` — Upload validation, consent gate, 429 retry, mandatory review, edited warning, audio delete, PDF provenance, EN/HI/TA mic error & `axe`.

## 3. Visual & PDF Inspection (`docs/qa/recommend/`)

- `rec_01_ranked_rerpa.png` — Live `RC-01` (`groq / openai/gpt-oss-20b`, `2,265 ms`, 6/6 validated) + expanded `ReRPA` breakdown.
- `rec_02_accept_preview_unchanged_prs.png` — `REC-01` Accepted (unapproved) + `REC-02` Deferred + preview **`50% → 47% (−3.1 pts)`** while **`Current PRS: 50%`** remains unchanged.
- `rec_03_brief_unapproved_and_preview.png` — Unapproved suggestions separated under **`Suggested additions — not approved scope`**.
- `rec_04_applied_approved_scope.png` — Explicit approval applied cleanly (`Current PRS: 47%`, **`Approved addition`**, **`Withdraw addition`**).
- `rec_05_mobile_390_hi.png` — `390px` Hindi UI (`आवश्यकता सुझाव`, Devanagari crisp, zero overflow).
- `rec_brief_with_recommendations.pdf` (`rec_pdf_p1.png`–`rec_pdf_p4.png`) — 4-page A4 folio visually verified; fixed `Q-R-ADD-01` rule-template hijack caught during review (`questions.py`).

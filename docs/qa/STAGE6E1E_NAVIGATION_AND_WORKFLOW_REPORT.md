# BriefReady v2.0 — Stage 6E.1E Navigation Architecture, Workflow Guards & Landing Scroll Animations Report

**Team:** Supreme Quads  
**Branch:** `develop/v2`  
**Protected baseline checkpoint:** `bf644f8` (frontend/backend identical to `44c2a9d`), backed up externally to `C:\BriefReady-backups\briefready-v2-pre-6e1e-bf644f8.bundle` (`git bundle verify` passed)  
**Protected stable release:** `main` = `v1.0.0` = `ae1b082` (untouched)  
**Live local review:** http://localhost:5173/ (backend health: http://127.0.0.1:8000/api/v1/health)

## 1. Original Observed Navigation Issue
The restored Stage 6E.1C landing page exposed all eight application workspace routes (`Request`, `Review`, `Resolve`, `Clarify`, `Recommend`, `What-If`, `ScopeGuard`, `Brief`) directly inside the public header capsule. Visitors could enter `/request` without submitting anything and immediately click into empty workspace screens (`/review`, `/intelligence`, `/scopeguard`, `/brief`), briefly triggering lazy-route loading skeletons despite having no active project. In addition, the six-stage workflow strip marked earlier stages as reached and rendered a route-index percentage bar simply based on the active URL path (e.g., visiting `/brief` displayed 100%).

## 2. Implemented Corrections (Stage 6E.1C Visual Design Strictly Preserved)
Zero visual redesign was performed. Gallery Alabaster, Obsidian, Signal Spruce, `Geist` / `Instrument Serif` / `Geist Mono`, floating capsule geometry, hero headline, supporting copy, rounded buttons, studio backdrop, `HeroWorkbench`, and `ModulesBento` remain intact.

1. **Separated Public vs Workspace Navigation (`AppLayout.tsx`):**
   - **Public landing (`/`):** Floating capsule shows only three same-page section links — `Product` (`#product`), `Intelligence` (`#intelligence`), `How it works` (`#how-it-works`) — paired with the existing `LanguageSelector` and `Review a request` CTA. Mobile menu mirrors only these three anchors plus the CTA.
   - **Smooth anchor navigation & scroll-spy:** Respects `prefers-reduced-motion` (`auto` vs `smooth`), applies `scroll-mt-[88px]` / `scroll-mt-[76px]`, uses a `requestAnimationFrame`-throttled reading-line check (`Math.max(220, Math.round(window.innerHeight * 0.3))`) with a timeout-backed programmatic scroll lock so mid-animation highlights never flicker, and calls `window.history.replaceState` without polluting Back/Forward history.
   - **Application workspace (`/request`..`/brief`):** Preserves the existing eight-item pill capsule with `Request` always accessible and project-dependent routes governed by canonical state and backend capability flags.
2. **Canonical Workspace State Model & Feature Flags (`utils/workflowState.ts`, `WorkspaceProvider.tsx`, `voiceTraceService.ts`):**
   - Derives `WorkspaceLogicalState` (`empty | draft | analyzing | ready | error`) and `hasValidAnalysis` strictly from `WorkspaceProvider`'s canonical `analysis` contract.
   - Draft text, project names, audio uploads, transcripts, active analysis calls, and URL edits never unlock project-dependent modules.
   - Loads `/api/v1/health` capabilities once upon entering the workspace (`speechToText`, `recommendation`, `scopeGuard`) so feature-disabled modules stay locked honestly even with an active project.
3. **State-Aware Direct URL Route Guards (`components/WorkspaceRouteGuard.tsx`, `App.tsx`, `pages/RequestPage.tsx`):**
   - Wraps `<Suspense>` **outside** lazy page imports for all seven project-dependent routes, so direct URL visits without a valid project redirect synchronously via `<Navigate to="/request" replace state={{ guardReason, blockedPath }} />` with **zero loading skeleton flash** and **zero redirect loops**.
   - Displays a polite, dismissible localized notice (`role="status"`): `"Submit a project request to unlock this workspace."` (or `"This module is disabled on the current server."` for server-disabled flags). Existing `WorkspaceEmptyState` fallbacks remain in place defensively.
4. **Honest Six-Stage Workflow Progress Indicators (`AppLayout.tsx`, `utils/workflowState.ts`):**
   - Replaced the route-index percentage bar with per-stage statuses (`completed | current | available | pending`) derived strictly from real project data (`hasValidAnalysis`, `isAnalyzing`, requirement statuses, remaining questions, and Slide-6 readiness blockers). Visiting a route never falsely marks it or prior stages completed.
   - Removed `transition-colors duration-200` from stage pills after `axe-core` caught a transient mid-fade `2.33:1` blend on redirect.
5. **Coordinated Landing-Page Scroll Animations (`LandingPage.tsx`, `HeroWorkbench.tsx`, `ModulesBento.tsx`):**
   - Uses existing `framer-motion` only (zero new dependencies), gentle compositor-only `y` / `scale` / `opacity` (`0.92 → 1`) with `viewport={{ once: true, amount: 0.15..0.25 }}`, `440–560 ms` durations, and `50–60 ms` staggers.
   - Gated `HeroWorkbench` backdrop/sheet parallax behind `!useReducedMotion()`.
6. **Favicon 404 Fix (`frontend/public/favicon.svg`, `frontend/index.html`):**
   - Exported the exact existing geometric `BriefReadyLogo` SVG mark (zero logo redesign) as `/favicon.svg`. Live telemetry confirms `consoleErrors: []` and `failed404s: []`.
7. **Responsive Indic Navigation Fix (`AppLayout.tsx`):**
   - Extended the public landing drawer breakpoint for Hindi and Tamil (`lg:` instead of `md:`), resolving a `768px` Tamil header overflow caught by `multilingual.spec.ts` (`ta768: 768/768`).
8. **Localization (`i18n/{types,en,hi,ta}.ts`):**
   - Added full EN, HI, and TA translations for public section labels, locked-route guard notices, feature-disabled notices, and accessible stage status labels.

## 3. Focused Unslop Review
Audited rendered screenshots (`01`–`09`) strictly on changed elements without redesigning Stage 6E.1C:
- Spacing/alignment sit cleanly on the 4px rhythm inside the `1440px` shell.
- Disabled workspace pills maintain `#5d666d` on `#ffffff` (`5.8:1` WCAG AA contrast) with `cursor-not-allowed` and zero lock-icon spam.
- Calm, plain sentence-case guard copy with zero exclamation marks or hype wording; standard `lucide-react` stroke `1.75` icons only.
- Single easing curve `[0.16, 1, 0.3, 1]`, zero loops/scroll-jacking, and reduced motion disables parallax and smooth scrolling.

## 4. Verification Results
| Check | Result |
| --- | --- |
| TypeScript (`tsc --noEmit`) | `0` errors |
| ESLint (`eslint .`) | `0` errors, `0` warnings |
| Vite production build | `✓ built in 1.42s` (`index.js` `635.23 kB` / `191.84 kB` gzip) |
| Backend `pytest -q` | **`152 passed, 2 skipped, 1 warning in 38.45s`** |
| Full uninterrupted Playwright E2E (Chrome + Edge) | **`56 passed (5.3m)`** — includes all 20 `NAV-01`..`NAV-20` cases, plus populated SPA `axe-core` WCAG A/AA and 7-viewport overflow checks (`accessibility.spec.ts` & `multilingual.spec.ts` upgraded to navigate client-side) |
| Source secret scan (`frontend/src` + `backend/app`) | `FILES_SCANNED=113 FORBIDDEN_HITS=0` |
| Landing console errors / 404s / AI calls | `consoleErrors: []`, `failed404s: []`, `aiCalls: []` |
| `#how-it-works` anchor landing offset | `top: 184px` (`aria-current="location"`) — completely clear of sticky `68px` header |
| A4 PDF export | `brief_en_stage6e1e.pdf` (`183,552 bytes`) |
| Tamil `768×1024` landing check | `scrollWidth: 768 === innerWidth: 768` (`0` overflow) |

## 5. Visual Evidence (`docs/qa/v2-release/stage6e1e/`)
- Before: [01_landing_before.png](v2-release/stage6e1e/before/01_landing_before.png), [02_request_before.png](v2-release/stage6e1e/before/02_request_before.png), [03_review_empty_before.png](v2-release/stage6e1e/before/03_review_empty_before.png)
- After: [01_landing_after.png](v2-release/stage6e1e/after/01_landing_after.png), [02_landing_intelligence_scrollspy.png](v2-release/stage6e1e/after/02_landing_intelligence_scrollspy.png), [03_landing_how_it_works_scrollspy.png](v2-release/stage6e1e/after/03_landing_how_it_works_scrollspy.png), [04_request_locked_nav.png](v2-release/stage6e1e/after/04_request_locked_nav.png), [05_request_guard_redirect.png](v2-release/stage6e1e/after/05_request_guard_redirect.png), [06_review_unlocked_sample.png](v2-release/stage6e1e/after/06_review_unlocked_sample.png), [07_brief_truthful_stages.png](v2-release/stage6e1e/after/07_brief_truthful_stages.png), [08_mobile_public_drawer_390.png](v2-release/stage6e1e/after/08_mobile_public_drawer_390.png), [09_tamil_landing_768.png](v2-release/stage6e1e/after/09_tamil_landing_768.png)
- PDF: [brief_en_stage6e1e.pdf](v2-release/stage6e1e/after/brief_en_stage6e1e.pdf)
- Demo walkthrough video: [stage6e1e_navigation_demo.mp4](v2-release/stage6e1e/video/stage6e1e_navigation_demo.mp4)

## 6. Remaining Limitations (Unchanged)
- **`BLK-01` (deferred manual item):** Real human English / Indian-English voice evaluation remains pending.
- Route guards are client-side workflow/usability protections, not authentication or server-side access controls.

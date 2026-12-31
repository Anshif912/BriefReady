# BriefReady — Implementation Plan

**Team:** Supreme Quads  
**Final Submission Deadline:** January 2, 2027, 10:00 AM IST

## Stage 1 — Frontend Foundation & Design System (Current Stage)

- [x] Inspect workspace, Node/npm/Python/Git tooling, and upstream repositories.
- [x] Install `unslop` (`.agents/skills/unslop/`) and `ui-ux-pro-max` (`.agents/skills/ui-ux-pro-max/`) locally.
- [x] Record product, design, API contract (`1.0.0-provisional`), and roadmap documentation.
- [ ] Scaffold `frontend/` with Vite, React 19, TypeScript (strict), Tailwind CSS v4, React Router, Lucide React, and `@xyflow/react`.
- [ ] Implement fixed editorial design tokens, typography (`Newsreader` + `Manrope`), print styles, and original SVG logo.
- [ ] Create strict TypeScript domain types and provider-agnostic `analysisService`.
- [ ] Author internally consistent *Briar & Crumb Bakery* sample request with exact UTF-16 evidence offsets verified programmatically.
- [ ] Build all six screens: Landing (`/`), Request Workspace (`/request`), Requirement Review (`/review`), Readiness & Dependency Intelligence (`/intelligence`), Adaptive Clarification (`/clarification`), Final Editable Project Brief (`/brief`).
- [ ] Add opt-in LocalStorage draft persistence with explicit remove action, copy utilities, and print-to-PDF styling.
- [ ] Run typecheck, ESLint, production build, multi-viewport browser verification (`1440px`, `768px`, `375px`), and Unslop audit.
- [ ] Stop and report Stage 1 completion before proceeding.

## Stage 2 — Backend API & Provider-Independent AI Extraction (Next)

- Scaffold FastAPI + Pydantic v2 in `backend/` matching `docs/API_CONTRACT.md`.
- Implement provider abstraction:
  1. Primary: Google Gen AI SDK (free-tier-compatible Gemini Flash model).
  2. Secondary: Groq Python SDK (verified structured-output model, e.g., GPT-OSS 20B if available).
  3. Emergency Fallback: deterministic Python rules, regex ambiguity detection, and domain checklists.
- Validate exact quote offset alignment server-side and emit explicit `analysisMode` (`ai_assisted` vs `rule_based`).
- Add Pytest suite covering contract validation, offset integrity, and fallback transitions.

## Stage 3 — BriefReady Resolve Engine

- Finalise and document exact formulas, weights, and graph logic for:
  - Requirement Resolution Priority Algorithm (RRPA).
  - Weighted Project Readiness Score.
  - Dependency Intelligence & critical blocker detection (NetworkX or lightweight DAG traversal).
  - Domain-aware missing-requirement rulesets (e-commerce, SaaS, mobile app, marketing site, internal tool).
  - Adaptive clarification recalculation endpoint.
- Add unit tests proving deterministic, explainable outputs.

## Stage 4 — Integration, Hardening & Polish

- Swap `analysisService` to live FastAPI endpoint via `VITE_API_BASE_URL`.
- Verify degraded-analysis banner, rate-limit handling, network retry states, and empty/error UX.
- Execute approved Unslop polish refinements and full WCAG keyboard/contrast check.
- Run end-to-end tests with both sample and unseen client requests.

## Stage 5 — Deployment & Submission Prep

- Deploy frontend to Vercel and backend to Render with server-side environment variables only.
- Confirm zero API keys in bundle or repository history.
- Prepare demo script and verify judge access without login before January 2, 2027, 10:00 AM IST.

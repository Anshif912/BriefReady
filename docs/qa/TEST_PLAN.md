# BriefReady — Stage 5B Independent Adversarial QA Test Plan

**System Under Test:** BriefReady (Frontend `http://localhost:5173`, Backend `http://127.0.0.1:8000`)  
**Team:** Supreme Quads  
**Mandate:** Actively try to break BriefReady before BuildWithBold Hackathon Round 2 (Final) judges evaluate it on January 2, 2027, at 10:00 AM IST.

## 1. Frozen Official Formulas (Slide 6, `docs/BuildWithBold.pdf`)
- **PRS:** `100 × SUM(w_i × s_i) / SUM(w_i)`, `s_i = 1` if confirmed, `0` otherwise.
- **RRPA:** `P = 0.4C + 0.35D + 0.25R`, `C, D, R ∈ [0, 1]`.
- **Graph Convention:** `A → B` means `B` depends on `A`.

## 2. Test Layers & Suites

| Suite | File | Scope | Live AI Quota? |
|---|---|---|---|
| **Independent Algorithm Reference** | `backend/tests/test_qa_reference_math.py` | Zero-import reference PRS/RRPA math + 10 controlled graph stress fixtures + 18 edge cases | No (pure Python) |
| **Controlled Concurrency & Resource** | `backend/tests/test_qa_concurrency.py` | Simultaneous local requests at `n = 1, 3, 5, 10`, rate-limit & semaphore behavior, recovery | No (deterministic rules) |
| **Complex Cases (10 live sequential)** | `backend/tests/fixtures/` + `frontend/e2e/fixtures/complexCases.json` + browser runner | Enterprise e-comm, hospital, contradictory LMS, minimal portfolio, ambiguous Uber, Tamil+English+emoji, conditional restaurant, dependency inventory, prompt injection, library negation | Conservative sequential live Gemini (max 10 calls) + 2 Groq spot checks |
| **Playwright E2E: Requirements & Math** | `frontend/e2e/requirements.spec.ts`, `algorithms.spec.ts` | Actual browser UI typing/clicking/highlighting/PRS/RRPA checks vs independent expected fixtures | Mocked routes + real backend |
| **Playwright E2E: Adaptive Clarification** | `frontend/e2e/clarification.spec.ts` | 23-step torture test (vague answer → unconfirmed specific → verified → reprioritise → edit → contradiction → refresh → draft → new project → zero AI calls on recalc) | Real deterministic `/resolve/recalculate` |
| **Playwright E2E: Resilience** | `frontend/e2e/resilience.spec.ts` | HTTP 429, quota, timeout, malformed JSON, 500, 503, backend down, slow/interrupted network, cancel, retry, double submit, fallback badges | Route interception & backend stubs |
| **Playwright E2E: Security & Privacy** | `frontend/e2e/security.spec.ts` | XSS/script plain-text rendering, tampered scores/RRPA/edges, prompt injection, secret scan, cross-project leak, spoofed `X-Forwarded-For` | No |
| **Playwright E2E: Navigation & State** | `frontend/e2e/navigation.spec.ts` | Full flow, back/forward, direct routes, refresh, draft save/delete, fresh context | No |
| **Playwright E2E: Accessibility & 7 Viewports** | `frontend/e2e/accessibility.spec.ts` | `axe-core` audit across routes + 7 viewports (`1920×1080`, `1440×900`, `1024×768`, `768×1024`, `390×844`, `375×812`, `320×640`) + keyboard focus + reduced motion + Chrome & Edge | No |
| **Playwright E2E: Export & Tamil PDF** | `frontend/e2e/export.spec.ts` | Complex multi-phase brief + Tamil/Unicode A4 PDF export rendered & inspected page by page | No |

## 3. Defect Severity Definitions
- **P0 (Critical):** Unusable app, secret exposure, severe data corruption, or unsafe execution.
- **P1 (Major):** Wrong confirmed scope, wrong PRS/RRPA math, misleading/false blockers, broken clarification workflow, or broken core flow.
- **P2 (Moderate):** Significant usability, accessibility, misleading copy, or performance defects.
- **P3 (Minor):** Cosmetic spacing or minor visual inconsistency.

## 4. Acceptance Gate
Deployment is **NOT RECOMMENDED** if any **P0** or **P1** defect remains unresolved, if core workflows/PDF/math/security checks fail, or if any of the three promised Round 1 improvements lacks execution evidence.

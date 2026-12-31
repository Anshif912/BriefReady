# Stage 6D.3 — BriefReady What-If Lab Implementation Report

**Team:** Supreme Quads  
**Branch:** `develop/v2`  
**Base Commit:** `f64ab4e` (protected `main` and `v1.0.0` untouched at `ae1b082`)

## 1. Delivered Scope

- **Deterministic simulation engine (`zero` external AI calls):** [what_if.py (engine)](file:///C:/BriefReady/backend/app/intelligence/what_if.py) and [what_if.py (schemas)](file:///C:/BriefReady/backend/app/schemas/what_if.py).
- **Algorithms preserved unchanged:** Frozen Slide 6 `PRS` (`s_i ∈ {1,0}`), `RRPA = 0.4C + 0.35D + 0.25R`, `A → B` (`B` depends on `A`), and Stage 6D.2 `ReRPA`.
- **New custom metrics:**
  - **MRG (`Marginal Readiness Gain`):** `100 × w_i × (1 − s_i) / W` (fixed scope only; excluded/optional/future-phase items marked `not applicable`).
  - **DUC (`Dependency Unlock Count`):** counts unique active nodes whose unresolved direct authoritative prerequisites drop from `> 0` to `0` without auto-confirming downstream requirements.
- **Smart Clarification Planner:** Exact rational ceiling `ceil(Fraction(target) × W / 100)`, `minimum_questions` and `blocker_first` (policy-guided) modes. *Stage 6D.3B update:* replaced the original single-weight DP (`≤ 18` candidates) after audit `PLN-DUC-01` — now uses exact bitmask branch-and-bound (`pool ≤ 12` evaluating true union `DUC(S)`), bounded DP (`12 < pool ≤ 18`, `G ≤ 250`, `25,000` states / `0.50 s`, approximate `DUC` tie-breaking), and honest `greedy_heuristic` fallback. See [SMART_CLARIFICATION_PLANNER.md](../SMART_CLARIFICATION_PLANNER.md) and [STAGE6D3B_ALGORITHM_CORRECTNESS_REPORT.md](STAGE6D3B_ALGORITHM_CORRECTNESS_REPORT.md).
- **Recommendation impact simulation:** Pure deep-copy hypothetical additions using temporary `SIM-ADD-xx` IDs (never creates real `R-ADD-*`, never alters Recommend acceptance states or canonical PRS).
- **Scenario comparison & stale tracking:** Session-memory-only comparison (up to 3 scenarios, zero `localStorage` persistence of hypothetical scenarios), automatic `scopeRevisionId` bump on real clarification recalculations in [recalculate.py](file:///C:/BriefReady/backend/app/intelligence/recalculate.py), explicit stale badges.
- **REST API:** `POST /api/v1/what-if/simulate`, `POST /api/v1/what-if/plan`, `POST /api/v1/what-if/compare` with strict Pydantic validation, rate limiting, and server-side recomputation ignoring client-supplied scores.
- **Frontend `/what-if` workspace:** [WhatIfPage.tsx](file:///C:/BriefReady/frontend/src/pages/WhatIfPage.tsx) with `AbortSignal` cancellation, editorial olive/cream/sage layout, accessible keyboard checkboxes and textual dependency overlay, EN/HI/TA localization, copyable hypothetical report, and zero mutation of `BriefPage`.
- **Future ScopeGuard interfaces:** Typed `ProjectSnapshot` and `ScopeChangeSummary` contracts defined cleanly (ScopeGuard logic **not** implemented yet).

## 2. Verification Highlights

- **Backend pytest:** `127 passed, 2 skipped, 1 warning in 14.94s` (`+32` new tests across Stage 6D.2B closures & Stage 6D.3 What-If Lab).
- **Zero external AI calls:** Explicitly verified by monkeypatching `AsyncGroq` and `genai.Client` to fail on invocation during simulate, plan, compare, recommendation impact, and reset.
- **Frontend build:** `tsc --noEmit` green, `eslint .` **0 errors, 0 warnings**, `vite build` **`1.81s`** (`WhatIfPage`: `26.94 kB` / `6.97 kB` gzip).

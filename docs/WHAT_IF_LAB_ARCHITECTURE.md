# BriefReady What-If Lab — Architecture

**Branch:** `develop/v2`  
**Stage:** Stage 6D.3 (Signature Innovation #3)  
**Protected stable release:** `v1.0.0` at `ae1b082` (`main` untouched)

## 1. Design Principle

BriefReady What-If Lab is a **zero-AI-call**, **immutable**, deterministic decision-support workspace that helps reviewers answer:
- Which unresolved active requirement yields the highest **Marginal Readiness Gain (`MRG`)**?
- How many unique blocked requirements unlock (**Dependency Unlock Count, `DUC`**) after resolving a set `S`?
- What is the minimum set of validated clarification questions to reach a target readiness score?
- What happens when an optional **BriefReady Recommend** suggestion is hypothetically added (expanding the denominator)?

## 2. Backend Architecture

| File | Responsibility |
|---|---|
| [what_if.py (schemas)](file:///C:/BriefReady/backend/app/schemas/what_if.py) | Strict Pydantic v2 models (`SimulationAssumption`, `RequirementMarginalGain`, `DependencyImpactSummary`, `WhatIfSimulationRequest`/`Result`, `ClarificationPlanRequest`/`Result`, `SimulationScenario`, `ScenarioComparisonResult`) plus reusable ScopeGuard-prep interfaces (`ProjectSnapshot`, `ScopeChangeSummary`). |
| [what_if.py (engine)](file:///C:/BriefReady/backend/app/intelligence/what_if.py) | Pure deep-copy `simulate_what_if()`, `compute_marginal_gains()`, `_compute_dependency_impact()`, `plan_clarifications()`, and `compare_scenarios()`. Reuses `ResolveEngine.run(..., add_domain_gaps=False, preserve_existing_weights=True)` and `build_requirement_from_recommendation()`. |
| [routes.py](file:///C:/BriefReady/backend/app/api/routes.py) | `POST /api/v1/what-if/simulate`, `POST /api/v1/what-if/plan`, `POST /api/v1/what-if/compare`. Recomputes all scores server-side; rejects unknown IDs (`HTTP 400`), enforces rate limiting and request-size caps. |
| [recalculate.py](file:///C:/BriefReady/backend/app/intelligence/recalculate.py) | Bumps `scopeRevisionId` whenever an actual clarification changes a requirement's status or answer so saved What-If scenarios are accurately detected as stale. |

## 3. Frontend Architecture

| File | Responsibility |
|---|---|
| [whatIf.ts (types)](file:///C:/BriefReady/frontend/src/types/whatIf.ts) | Strict TypeScript mirrors of backend Pydantic contracts. |
| [whatIfService.ts](file:///C:/BriefReady/frontend/src/services/whatIfService.ts) | Typed client with `AbortSignal` cancellation so superseded requests never overwrite newer state. |
| [WhatIfPage.tsx](file:///C:/BriefReady/frontend/src/pages/WhatIfPage.tsx) | Editorial `/what-if` workspace with simulation-only disclosure, Actual vs Simulated readiness strip, MRG requirement selector, read-only excluded-scope list, optional recommendation impact selector, accessible dependency/blocker impact overlay, Smart Clarification Planner, session-only scenario comparison (max 3), copyable hypothetical scenario report, and EN/HI/TA localization. |
| [WorkspaceProvider.tsx](file:///C:/BriefReady/frontend/src/hooks/WorkspaceProvider.tsx) | Holds `whatIfScenarios` strictly in **session memory** (never persisted to `localStorage`) and wipes cleanly on workspace reset or new analysis. |

## 4. State Integrity, Security & Stateless Trust Note

- Every simulation runs on `analysis.model_copy(deep=True)` and sets `isSimulation = true`.
- Never modifies `rawText`, original `evidence`, VoiceTrace `audioEvidence`, Recommend states, `BriefPage`, or canonical `scopeRevisionId`.
- Never creates fake `R-ADD-*` items; hypothetical additions use temporary `SIM-ADD-xx` IDs only.
- **Stateless trust limitation:** Because BriefReady stores no project database, a client-submitted JSON snapshot can technically be edited client-side before sending; `expectedRevisionId` detects accidental staleness rather than providing cryptographically authenticated server state. Server always ignores client-supplied readiness scores and recomputes everything from requirement weights and statuses.

# BriefReady ScopeGuard — Architecture

**Branch:** `develop/v2`  
**Stage:** Stage 6D.4 (Signature Innovation #4 — Final Innovation Module)  
**Protected stable release:** `v1.0.0` at `ae1b082` (`main` untouched; live Vercel/Render untouched)

## 1. Purpose

BriefReady ScopeGuard transforms follow-up client messages and revised specifications into **versioned, evidence-grounded change impact assessments** without silently overwriting canonical scope, losing historical evidence, or misinterpreting omitted items inside partial updates as removals.

## 2. Backend Modules

| File | Responsibility |
|---|---|
| [scopeguard.py (schemas)](file:///C:/BriefReady/backend/app/schemas/scopeguard.py) | Strict Pydantic v2 contracts (`ScopeSourceDocument`, `VersionedEvidenceRef`, `ExtractedUpdateClause`, `ScopeChangeCandidate`, `ScopeImpactMetrics`, `ProjectVersionSnapshot`, `ScopeInterpret`/`Diff`/`Preview`/`Approval`/`Compare`/`Restore` payloads). |
| [scopeguard.py (engine)](file:///C:/BriefReady/backend/app/intelligence/scopeguard.py) | Pure deterministic 6-stage requirement matcher, conflict detector, `compute_sce()`, `compute_dbr()`, `compute_scope_diff()`, `preview_scope_changes()`, `apply_scope_changes()`, `compare_snapshots()`, and `restore_snapshot_as_new_version()`. |
| [scopeguard_provider.py](file:///C:/BriefReady/backend/app/providers/scopeguard_provider.py) | Explicit-trigger `scope_change_interpretation` provider (`Gemini → Groq → deterministic rules`). Sends ONLY new client text + minimal requirement metadata (`id`, `title`, `category`, `scopeMembership`). |
| [ai_gateway.py](file:///C:/BriefReady/backend/app/providers/ai_gateway.py) | Activates `scope_change_interpretation` task metadata and exposes `scopeGuard` non-secret capability info inside `/api/v1/health`. |
| [routes.py](file:///C:/BriefReady/backend/app/api/routes.py) | 6 REST routes: `POST /api/v1/scopeguard/interpret` (`rate_limiter` `12/min`) and zero-AI `diff`, `preview`, `apply`, `compare`, `restore` (`compute_rate_limiter` `120/min`). |

## 3. Frontend Modules

| File | Responsibility |
|---|---|
| [scopeguard.ts (types)](file:///C:/BriefReady/frontend/src/types/scopeguard.ts) | Strict TypeScript mirrors of Pydantic contracts. |
| [scopeguardService.ts](file:///C:/BriefReady/frontend/src/services/scopeguardService.ts) | Typed client calling `/api/v1/scopeguard/*`. |
| [ScopeGuardPage.tsx](file:///C:/BriefReady/frontend/src/pages/ScopeGuardPage.tsx) | Editorial `/scopeguard` workspace with Partial vs Complete mode toggle, Impact Dashboard (`ΔPRS`, `SCE`, `DBR`, blockers), filterable Side-by-Side / Stacked review cards, Preview & Approval rail, Version Timeline (`max 10`), Restore, Compare, Copyable Report, and EN/HI/TA localization. |
| [WorkspaceProvider.tsx](file:///C:/BriefReady/frontend/src/hooks/WorkspaceProvider.tsx) | Session-memory-only `versionSnapshots` (zero automatic `localStorage` persistence of version history or confidential text) cleared cleanly on workspace reset. |

## 4. Connected Five-Innovation Architecture

All five BriefReady v2.0 intelligence components share one canonical `AnalysisResult` contract:
1. **VoiceTrace** — English voice → reviewed transcript → timestamped `audioEvidence`.
2. **Resolve** — evidence-backed requirements, Slide 6 `PRS` & `RRPA`, NetworkX DAG.
3. **Recommend** — optional suggestions ranked with `ReRPA`, explicit human scope approval (`R-ADD-*`).
4. **What-If Lab** — zero-AI simulation (`MRG`, `DUC`, exact/bounded-heuristic Planner), stale detection via `scopeRevisionId`.
5. **ScopeGuard** — versioned diffs (`SCE`, `DBR`, `ΔPRS`), immutable snapshots, human-gated version commits & restoration.

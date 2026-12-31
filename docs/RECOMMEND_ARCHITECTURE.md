# BriefReady Recommend — Architecture & Data Flow

**Branch:** `develop/v2`  
**Stage:** Stage 6D.2 (Signature Innovation #2)  
**Protected stable release:** `v1.0.0` at `ae1b082` (`main` untouched)

## 1. Purpose

BriefReady Recommend suggests **optional, context-aware requirement additions** that are NOT already requested, NOT already listed as unclear/missing requirements, and DO NOT violate explicit exclusions, phase boundaries, or tight budget/technology constraints.

Unlike generic AI brainstorming widgets, Recommend enforces strict separation between:
- **AI candidate generation** (optional, quota-bounded, routed via the dedicated task credential in `TaskGateway`),
- **Deterministic hard validation & ranking** (`validate_candidate()`, `compute_rerpa()`),
- **Explicit human review & scope mutation** (zero mutation of canonical scope or PRS until the reviewer explicitly previews, ticks approval confirmation, and applies).

## 2. Backend Module Layout

| File | Responsibility |
|---|---|
| [recommendations.py](file:///C:/BriefReady/backend/app/schemas/recommendations.py) | Strict Pydantic v2 contracts (`ReRPAFactors`, `ReRPABreakdown`, `RecommendationItem`, `GenerateRecommendationsResponse`, `DecisionHistoryEntry`, `ScopeImpactSummary`, `ScopeApplyPayload`). |
| [recommendation_provider.py](file:///C:/BriefReady/backend/app/providers/recommendation_provider.py) | Primary dedicated `GROQ_RECOMMENDATION_API_KEY` (`openai/gpt-oss-20b`, `reasoning_effort="low"`) → secondary Gemini (`gemini-3.5-flash-lite`) → deterministic domain `_RULE_CATALOG` fallback. Includes defensive literal normalizers on `_RawCandidate` so synonym drift (`"moderate"`, `"short"`, `"minimal"`) maps cleanly into canonical tiers. |
| [recommendations.py](file:///C:/BriefReady/backend/app/intelligence/recommendations.py) | Frozen `compute_rerpa()` formula (rejects `NaN`/`Inf`/out-of-range) + hard deterministic `validate_candidate()` filter (exclusions, duplicates, nonexistent IDs, prompt injection, unsupported legal/security/revenue guarantees, previously rejected titles, diversity overlap). |
| [recommendation_scope.py](file:///C:/BriefReady/backend/app/intelligence/recommendation_scope.py) | Pure deep-copy `simulate_scope_addition()` (also reusable by Stage 6D.3 What-If Lab), `build_requirement_from_recommendation()` (zero fabricated source quotes or VoiceTrace audio evidence), and `withdraw_approved_additions()` (protects original `R-xx` requirements). |
| [routes.py](file:///C:/BriefReady/backend/app/api/routes.py) | Three endpoints: `POST /api/v1/recommendations/generate`, `POST /api/v1/recommendations/preview-scope` (0 AI calls), `POST /api/v1/recommendations/apply-scope` (0 AI calls, optimistic `expectedRevisionId` `409` check, explicit approval gate, idempotency). |

## 3. Frontend Module Layout

| File | Responsibility |
|---|---|
| [recommendations.ts](file:///C:/BriefReady/frontend/src/types/recommendations.ts) | Strict TypeScript mirrors of backend Pydantic contracts. |
| [recommendationService.ts](file:///C:/BriefReady/frontend/src/services/recommendationService.ts) | HTTP client calling `/api/v1/recommendations/{generate,preview-scope,apply-scope}`. |
| [RecommendationsPage.tsx](file:///C:/BriefReady/frontend/src/pages/RecommendationsPage.tsx) | Editorial cards, progressive-disclosure `ReRPA` breakdown, `Accept`/`Defer`/`Reject`/`Undo`, `Proposed scope additions` rail with unchanged PRS, `Preview scope impact`, explicit approval + client-auth-asserted + mark-confirmed checkboxes, `Apply approved scope`, `Withdraw addition`. |
| [WorkspaceProvider.tsx](file:///C:/BriefReady/frontend/src/hooks/WorkspaceProvider.tsx) | In-memory recommendation state, previous-state undo map, optimistic preview/apply/withdraw actions, and full cleanup on new analysis or workspace reset. |
| [BriefPage.tsx](file:///C:/BriefReady/frontend/src/pages/BriefPage.tsx) | Displays `"Suggested additions — not approved scope"` separately from canonical scope; tags approved additions (`R-ADD-*`) with the localized `Approved addition` provenance badge in both UI and PDF. |

## 4. Provider Routing & Security Safeguards

- **Dedicated credential routing:** Uses `GROQ_RECOMMENDATION_API_KEY` (`dedicated_task_credential`) via `TaskGateway` (`groq_recommend` cooldown bucket isolated from `groq` and `groq_stt`).
- **Explicit user trigger only:** Opening `/recommendations` NEVER triggers an automatic API call — preserving free-tier quotas.
- **No fabricated authentication or client sign-off:** Approval records `approvalActor: "reviewer_approved_addition"` or `"client_authorization_asserted_by_reviewer"` — explicitly labelled as local reviewer action, not cryptographic client signature.
- **Zero fake evidence:** Approved additions (`R-ADD-xx`) are created with `evidence=[]`, `audioEvidence=[]`, and `origin="user_edit"`, preserving exact verbatim traceability for original client requirements (`R-xx`).
- **Frozen Slide 6 formulas untouched:** `ResolveEngine.run(..., preserve_existing_weights=True)` keeps existing `R-xx` importance weights and `excludedFromScore` flags unchanged across recommendation preview, apply, and withdrawal.

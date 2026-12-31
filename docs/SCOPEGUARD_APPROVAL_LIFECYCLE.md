# ScopeGuard Human-Controlled Approval Lifecycle

**Implementation:** [scopeguard.py](file:///C:/BriefReady/backend/app/intelligence/scopeguard.py) · [ScopeGuardPage.tsx](file:///C:/BriefReady/frontend/src/pages/ScopeGuardPage.tsx)

## 1. Review States

`pending` · `approved` · `rejected` · `deferred` · `requires_clarification`

## 2. Two-Step Preview → Commit Gate

1. **`POST /api/v1/scopeguard/preview` (0 AI calls, pure):** Computes added/modified/removed/scope-change counts, unresolved conflicts, `SCE`, `DBR`, baseline vs proposed `PRS`, checklist impact, and recommendation staleness without mutating canonical state.
2. **`POST /api/v1/scopeguard/apply` (0 AI calls, atomic):**
   - Rejects `explicitApprovalConfirmed = false` (`HTTP 400`).
   - Rejects stale `expectedRevisionId` (`HTTP 409 Conflict`).
   - Blocks simultaneous contradictions unless `retainUnresolvedConflicts = true`.
   - Enforces `MAX_WORKSPACE_VERSIONS = 10`.
   - Skips already-applied `changeId`s to prevent duplicate application.
   - Allocates new `scopeRevisionId` and appends `DecisionHistoryEntry` with `actor="reviewer_local"` (explicitly non-authenticated local reviewer approval).
   - Preserves historical requirement IDs, moves removed items to `excluded` (retaining evidence), and rebuilds `ProjectBrief`.

## 3. Cross-Innovation Effects on Approval

- **Recommend:** Marks impacted recommendations as stale, satisfied (when independently requested by client without creating duplicates), or conflicting (when newly excluded). Never auto-approves or calls the recommendation provider.
- **What-If Lab:** New `scopeRevisionId` automatically flags earlier What-If scenarios as stale.
- **Brief / PDF:** Remains unchanged before approval; updates cleanly after commit while preserving original client evidence and exclusions.

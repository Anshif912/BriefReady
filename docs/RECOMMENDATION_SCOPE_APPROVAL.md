# BriefReady Recommend — Human-Controlled Scope Approval Lifecycle

**Branch:** `develop/v2`  
**Implementation:** [recommendation_scope.py](file:///C:/BriefReady/backend/app/intelligence/recommendation_scope.py) · [routes.py](file:///C:/BriefReady/backend/app/api/routes.py)

## 1. Decision Lifecycle States

| State | Meaning | Enters Canonical Scope? | Affects PRS? |
|---|---|---|---|
| `pending` | Newly generated suggestion awaiting review | No | **No** |
| `accepted` | Reviewer marked candidate as worth considering & previewing | No | **No** |
| `deferred` | Parked for later discussion | No | **No** |
| `rejected` | Explicitly declined; filtered out of subsequent regenerations in session | No | **No** |
| `approved_for_scope` | Reviewer ticked explicit approval confirmation and applied revision | **Yes** (`R-ADD-xx`) | **Yes** |
| `withdrawn` | Previously approved addition removed via **Withdraw addition** | No (removed from `R-ADD-*`) | Restores prior PRS |

## 2. Explicit Two-Step Scope Mutation Protocol

1. **Preview (`POST /api/v1/recommendations/preview-scope`, 0 AI calls)**
   - Clones `AnalysisResult` via pure `copy.deepcopy`.
   - Builds proposed `R-ADD-xx` items (`origin="user_edit"`, `evidence=[]`, `audioEvidence=[]`).
   - Runs `ResolveEngine.run(..., add_domain_gaps=False, preserve_existing_weights=True)` so existing `R-xx` weights and exclusions remain 100% frozen.
   - Returns `ScopeImpactSummary` (`currentPrs`, `projectedPrs`, `prsDelta`, `currentTotalWeight`, `projectedTotalWeight`, `addedDependenciesCount`, `additionalQuestionCount`, `budgetImpactSummary`, `timelineImpactSummary`).
   - **Never mutates live project state or `scopeRevisionId`.**

2. **Apply / Withdraw (`POST /api/v1/recommendations/apply-scope`, 0 AI calls)**
   - **Optimistic revision lock:** Rejects stale `expectedRevisionId` with `HTTP 409 Conflict`.
   - **Explicit approval gate:** `ScopeApplyPayload` validator rejects `action="approve"` when `explicitApprovalConfirmed=False` (`HTTP 422`).
   - **Idempotency:** Duplicate approval of an already-applied recommendation ID returns current state unchanged without creating `R-ADD-02`.
   - **Original-requirement protection:** `withdraw_approved_additions()` ignores any attempt to withdraw original client requirements (`R-01`, `R-02`, ...); only `R-ADD-*` additions can be withdrawn.
   - **Audit trail:** Appends a timestamped `DecisionHistoryEntry` to `analysis.decisionHistory` and increments `scopeRevisionId`.

## 3. Worked PRS Effect Example

Suppose a project has `totalWeight = 20` and `confirmedWeight = 12` (`PRS = 12 / 20 = 60%`):
- Accepting a `w=3` recommendation (`decisionState="accepted"`): **`PRS` remains `60%` (`12/20`)**.
- Approving it **without** marking details confirmed (`status="unclear"`): **`PRS = 12 / 23 = 52%`** (honestly reflects new unresolved scope!).
- Approving it **with** `"Mark details sufficiently confirmed"` (`status="confirmed"`): **`PRS = 15 / 23 = 65%`**.
- Withdrawing `R-ADD-01`: **`PRS` returns cleanly to `12 / 20 = 60%`**.

## 4. Document & PDF Honesty Rules

- Unapproved suggestions (`pending`, `accepted`, `deferred`) appear ONLY inside a clearly dashed section titled **`Suggested additions — not approved scope`**.
- Approved additions (`R-ADD-*`) carry the **`Approved addition`** provenance badge so readers never confuse reviewer-approved additions with verbatim client-stated requirements.
- Local approval is explicitly documented as **non-authenticated reviewer action** — not cryptographic client sign-off or legal agreement.

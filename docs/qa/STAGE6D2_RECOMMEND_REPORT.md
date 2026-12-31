# Stage 6D.2 — BriefReady Recommend Implementation Report

**Team:** Supreme Quads  
**Branch:** `develop/v2`  
**Protected stable release:** `v1.0.0` at `ae1b082` (`main` untouched)  
**Authorization note:** Team leader explicitly instructed `proceed to phase D` while `BLK-01` (human English voice recordings & physical device mic tests) remains openly tracked in [V2_OPEN_BLOCKERS.md](V2_OPEN_BLOCKERS.md).

## 1. Summary of Delivered Scope

BriefReady Recommend (Signature Innovation #2) is fully implemented end-to-end across backend, frontend, API gateway, i18n, Brief/PDF provenance, unit tests, live dedicated-key smoke verification, and browser E2E testing.

- **Algorithm:** `ReRPA = 100 × (0.30V + 0.25F + 0.20R + 0.15D + 0.10(1 − E))` strictly separated from frozen Slide 6 formulas (`PRS` with `s_i ∈ {1,0}`, `RRPA = 0.4C + 0.35D + 0.25R`, `A → B` means `B` depends on `A`).
- **Provider chain:** Dedicated `GROQ_RECOMMENDATION_API_KEY` (`openai/gpt-oss-20b`, `reasoning_effort="low"`) → Gemini fallback (`gemini-3.5-flash-lite`) → deterministic domain `_RULE_CATALOG` fallback.
- **Hard validation:** Prompt-injection filter, unsupported compliance/revenue guarantee filter, verbatim requirement-ID integrity check, exclusion/phase-boundary conflict guard, semantic deduplication, reviewer rejection memory, and batch diversity check.
- **Zero-mutation human gate:** Accepting a recommendation keeps canonical scope and PRS **100% unchanged**. Preview (`POST /api/v1/recommendations/preview-scope`) and Apply/Withdraw (`POST /api/v1/recommendations/apply-scope`) run with **zero external AI calls**, optimistic revision locking (`HTTP 409`), explicit approval confirmation (`HTTP 422` when unchecked), idempotency, and original-requirement (`R-xx`) withdrawal protection.
- **Document honesty:** Approved additions (`R-ADD-*`) carry `evidence=[]`, `audioEvidence=[]`, `origin="user_edit"`, and the localized **`Approved addition`** badge; unapproved suggestions stay in a dashed **`Suggested additions — not approved scope`** section in both UI and A4 PDF.

## 2. Live Defect Discovered & Fixed During Implementation

1. **Frozen-weight regression during scope preview (`ResolveEngine.run()`):** Re-running `ResolveEngine` with `add_domain_gaps=False` still re-scored existing requirements and changed worked-example `totalWeight` from `20 → 32` instead of `20 → 23`. Fixed via `preserve_existing_weights=True`.
2. **Synonym literal drift from live LLMs:** Both Groq (`"moderate"`, `"short"`) and Gemini (`"small"`, `"minimal"`) emitted valid JSON with non-canonical qualitative tier labels, causing strict Pydantic rejection and silent fallback to rules. Fixed via explicit enum instructions in `_RECOMMEND_SYSTEM_PROMPT` plus defensive Pydantic `mode="before"` tier/category/dependency normalizers on `_RawCandidate`.
   - **After fix:** Live Groq `openai/gpt-oss-20b` (`dedicated_task_credential`) succeeded consistently in **`1,968–2,265 ms`** (`fallback=False`, `5–6` validated candidates, zero mobile-app/login/database violations).
3. **`BriefPage.tsx` duplicate-match cleanup & ESLint warning cleanup:** Reverted an accidental multi-match edit cleanly and applied targeted edits; added `clearRecommendationsState` dependency in `WorkspaceProvider.tsx` (`0` ESLint errors, `0` warnings).

## 3. Verification Highlights

- **Backend pytest:** `95 passed, 2 skipped, 1 warning in 9.20s` (including ReRPA math/NaN/Inf rejection, hard exclusion/duplicate filters, worked `60% → 52% / 65% → 60%` PRS lifecycle, `409` stale revision, approval gate, idempotency, withdrawal protection, rule fallback, and disabled flag).
- **Frontend:** `tsc --noEmit` green, `eslint .` **`0 errors, 0 warnings`**, `vite build` **`698 ms`**.
- **Not yet built (future stages):** Complete `What-If Lab` (Stage 6D.3), `ScopeGuard` (Stage 6D.4), and final Stage 7 submission PDF.

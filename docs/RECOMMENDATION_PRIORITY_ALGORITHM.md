# BriefReady — Recommendation Priority Algorithm (`ReRPA`)

**Status:** Frozen Stage 6D.2 engineering heuristic (NOT a scientifically validated predictive model)  
**Implementation:** [recommendations.py](file:///C:/BriefReady/backend/app/intelligence/recommendations.py)

## 1. Strict Separation from Slide 6 Formulas

BriefReady preserves the original Round 1 `BuildWithBold.pdf` Slide 6 formulas **unchanged**:
- **PRS (Project Readiness Score):** `PRS = 100 × SUM(w_i × s_i) / SUM(w_i)` where `s_i = 1` for confirmed, `0` otherwise.
- **RRPA (Requirement Resolution Priority Algorithm):** `P = 0.4C + 0.35D + 0.25R` (for prioritizing unresolved client requirements).
- **Dependency Graph Direction:** `A → B` means **`B` depends on `A`**.

`ReRPA` is a **separate** algorithm solely for ranking optional, validated recommendation candidates that are NOT yet inside project scope.

## 2. Formula

```text
ReRPA = 100 × (0.30V + 0.25F + 0.20R + 0.15D + 0.10(1 − E))
```

All five factors are finite floats strictly constrained to `[0.0, 1.0]`:

| Factor | Symbol | Weight | Meaning |
|---|---|---|---|
| Expected business / user value | `V` | `0.30` | Practical value delivered to users or project operations |
| Scope relevance | `F` | `0.25` | Alignment with the active project's domain and stated goals |
| Risk reduction | `R` | `0.20` | Rework, outage, data-loss, or payment-failure risk avoided |
| Dependency compatibility | `D` | `0.15` | How cleanly it fits existing scope without heavy blockers |
| Implementation effort | `E` | `0.10 × (1 − E)` | Relative complexity/effort; **higher effort lowers priority** |

If an AI candidate omits numeric `effortScore`, the deterministic fallback mapping converts qualitative effort tiers (`low → 0.25`, `medium → 0.55`, `high → 0.85`, `unknown → 0.60`).

## 3. Input Validation & Deterministic Sorting

- `compute_rerpa()` strictly raises `ValueError` for booleans, `NaN`, `±Inf`, or any value outside `[0.0, 1.0]`.
- Ranking sorts deterministically by:
  1. `-rawScore` (unrounded `0–100` float — never rounded display ties),
  2. `effort` ascending (lower effort wins ties),
  3. `title.lower()` ascending (stable lexical tie-breaker).
- Displayed scores round to 1 decimal place (`displayScore = round(rawScore, 1)`).

## 4. Worked Numerical Example

Given `V = 0.85`, `F = 0.90`, `R = 0.80`, `D = 0.90`, `E = 0.25`:

```text
0.30 × 0.85 = 0.255  → 25.50 pts
0.25 × 0.90 = 0.225  → 22.50 pts
0.20 × 0.80 = 0.160  → 16.00 pts
0.15 × 0.90 = 0.135  → 13.50 pts
0.10 × (1 − 0.25) = 0.075 → 7.50 pts
─────────────────────────────────────
Sum = 0.850 → ReRPA = 85.0
```

## 5. Hard Candidate Filters (`validate_candidate`)

Before ranking, every candidate (AI or rule-based) must pass:
1. **Prompt-injection screen** — rejects `"ignore previous instructions"`, `"reveal API key"`, `"auto-approve"`, `"system prompt"`.
2. **Unsupported guarantee screen** — rejects `"100% secure"`, `"HIPAA certified"`, `"GDPR certified"`, `"guaranteed revenue"`, `"zero bugs"`, `"FDA approved"`.
3. **Reference integrity** — every `relatedRequirementIds` and `proposedDependencies[].sourceId` must exist verbatim in `analysis.requirements`.
4. **Exclusion & phase-boundary guard** — checks both `rawText` and `excludedFromScore` requirements for mobile apps, accounts/login, databases, Phase 2 online ordering, online consultations, chatbots, and excluded online payments.
5. **Semantic deduplication** — token-Jaccard overlap (`≥ 0.55` titles / `≥ 0.65` combined or `≥ 2` shared distinctive title tokens) rejects duplicates of confirmed, unclear, missing, or already-approved requirements.
6. **Reviewer rejection memory** — skips suggestions matching previously rejected titles in the current session.
7. **Batch diversity check** — prevents near-duplicate suggestions inside the same returned batch.

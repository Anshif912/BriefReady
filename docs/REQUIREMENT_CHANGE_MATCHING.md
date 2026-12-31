# Requirement Change Matching (`ScopeGuard`)

**Implementation:** [scopeguard.py](file:///C:/BriefReady/backend/app/intelligence/scopeguard.py)

## 1. Six-Stage Deterministic Pipeline

1. **Canonical ID reference validation:** Checks `suggestedMatchReqId` against baseline `analysis.requirements` (rejecting nonexistent IDs).
2. **Exact normalized identity:** Lowercase/punctuation-normalized title equality (`score = 1.0`).
3. **Domain-aware topic & category matching:** Uses `infer_topic_key()` and category compatibility.
4. **Lexical & cross-script concept similarity:** Token-Jaccard overlap + `extract_concepts()` (supports EN/HI/TA cross-script concept overlap) + action/object title stem overlap.
5. **Hard incompatibility overrides (force `score = 0.0`):**
   - Development budget ↔ registration fee.
   - Customer/patient/buyer accounts ↔ admin/staff/manager authentication.
   - Native mobile application ↔ mobile-responsive website.
   - Restaurant table capacity ↔ warehouse inventory capacity.
6. **Conservative ambiguity & conflict checks:** Scores in `[0.42, 0.62)` or narrow margin (`top − second < 0.08`) emit **`uncertain_match`** requiring explicit human selection (never auto-merges or auto-splits).

## 2. Heuristic Matching Score

```text
M(i, j) = 0.35T + 0.25L + 0.20C + 0.20A
```

| Factor | Weight | Description |
|---|---|---|
| `T` | `0.35` | Domain-aware topic similarity (or cross-script concept Jaccard) |
| `L` | `0.25` | Normalized content-word lexical Jaccard |
| `C` | `0.20` | Category compatibility (`1.0` exact, `0.5` compatible technical/feature/deliverable, `0.0` otherwise) |
| `A` | `0.20` | Action/object title token overlap |

Thresholds: `M ≥ 0.62` (with margin `≥ 0.08`) → match candidate; `0.42 ≤ M < 0.62` → `uncertain_match`; `< 0.42` → unmatched addition.

> *Disclaimer:* `M(i, j)` is a transparent engineering heuristic, not a calibrated probability or globally optimal semantic matcher.

## 3. Update Mode Semantics

- **`partial_update` (safe default):** Unmentioned existing requirements stay **`unchanged`** (omission ≠ removal).
- **`complete_revision`:** Unmentioned active existing requirements become **`potentially_removed`** requiring explicit human review.

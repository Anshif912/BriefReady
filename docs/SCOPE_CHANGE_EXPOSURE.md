# Scope Change Exposure (`SCE`)

**Implementation:** [scopeguard.py](file:///C:/BriefReady/backend/app/intelligence/scopeguard.py) (`compute_sce()`)

## 1. Formula

Let `U` be the union of baseline active requirement identities and proposed active requirement identities. For each identity `i ∈ U`:

```text
w*_i = max(baseline_active_weight_i, proposed_active_weight_i)
c_i  = 1 if identity i has a substantive direct change, else 0

SCE  = 100 × SUM(w*_i × c_i) / SUM(w*_i)
```

*(Absent or excluded sides contribute weight `0`.)*

## 2. Counting Rules

- Added active, explicitly removed, potentially removed, substantively modified, active→excluded, and excluded→active changes all set `c_i = 1`.
- Unchanged items, cosmetic wording-only changes, and translation-only changes set `c_i = 0`.
- Duplicate change records referencing the same requirement identity are collapsed via a `set` so no weight is double-counted.
- Empty union (`SUM(w*_i) == 0`) returns `sceExact = None`, `sceHasInsufficientData = true`.

## 3. Worked Fixture Verification

- Baseline active: `A` (`w=5`, confirmed), `B` (`w=4`, unclear), `C` (`w=3`, confirmed) → total `12`.
- Proposed: `A` unchanged (`5`), `B` modified (`4`), `C` explicitly removed, `D` added (`2`).
- Union weight: `5 + 4 + 3 + 2 = 14`.
- Direct changed weight: `4 + 3 + 2 = 9`.
- **Expected & measured:** `SCE = 100 × 9 / 14 = 64.285714...%`.

> *Disclaimer:* `SCE` measures weighted direct scope exposure only — not cost, schedule slip, or probability of delivery failure.

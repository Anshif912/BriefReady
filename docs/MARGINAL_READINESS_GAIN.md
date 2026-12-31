# Marginal Readiness Gain (`MRG`)

**Status:** Stage 6D.3 deterministic metric (separate from frozen Slide 6 `PRS`, `RRPA`, and `ReRPA`)  
**Implementation:** [what_if.py](file:///C:/BriefReady/backend/app/intelligence/what_if.py)

## 1. Frozen Proposal Baseline

From `docs/BuildWithBold.pdf` Slide 6:

```text
PRS = 100 × SUM(w_i × s_i) / SUM(w_i)
```

where `w_i ∈ {1..5}` and `s_i = 1` for confirmed active requirements, `0` for unclear or missing active requirements.

## 2. MRG Formula (Fixed Scope Only)

```text
MRG_i = 100 × w_i × (1 − s_i) / W
```

where `W = SUM(w_i)` across **active** (`excludedFromScore == false`) requirements.

For a distinct set `S` of unresolved active requirements under **fixed scope**:

```text
MRG(S) = 100 × SUM(w_i for i ∈ S) / W
```

When scope changes (e.g. hypothetically adding a recommendation), BriefReady **never** uses the additive formula; it recalculates the complete `PRS = 100 × C_proj / W_proj`.

## 3. Edge-Case Rules

- Confirmed requirements (`s_i = 1`): `MRG_i = 0.0`, `isApplicable = true`.
- Excluded, optional-unapproved, and future-phase requirements: `MRG_i = null`, `isApplicable = false`.
- Empty active scope (`W = 0`): `MRG_i = null`, `hasInsufficientData = true` (no division by zero).
- Duplicate IDs in `S`: deduplicated via `dict.fromkeys` so weights are never double-counted.
- Internal arithmetic stays unrounded IEEE-754 float; rounding happens strictly in display labels.

## 4. Worked Verification (`W = 59`, `C = 24`)

- Baseline: `100 × 24 / 59 = 40.677966...%`
- Resolve `A` (`w = 5`): `100 × 29 / 59 = 49.152542...%` (`MRG_A = +8.474576... pts`)
- Resolve `A` + `B` (`w = 4`): `100 × 33 / 59 = 55.932203...%`
- Resolve `A` + `B` + `C` (`w = 5`): `100 × 38 / 59 = 64.406779...%`

## 5. Scope Expansion Example (`W = 20`, `C = 12`, `PRS = 60%`)

- Add unresolved `w = 3`: `100 × 12 / 23 = 52.173913...%` (honestly drops because denominator expands!)
- Add confirmed `w = 3`: `100 × 15 / 23 = 65.217391...%`
- Resolve existing `w = 4` + add unresolved `w = 3`: `100 × 16 / 23 = 69.565217...%`

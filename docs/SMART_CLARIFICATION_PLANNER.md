# Smart Clarification Planner

**Implementation:** [what_if.py](file:///C:/BriefReady/backend/app/intelligence/what_if.py) (`POST /api/v1/what-if/plan`)

## 1. Exact Target Readiness Arithmetic

Using Python's `fractions.Fraction` (zero floating-point ceiling errors):

```text
C_target = ceil(Fraction(str(targetPrs)) × W / 100)
G        = max(0, C_target − C)
```

Example (`W = 59`, `C = 24`, `targetPrs = 80`):
- `80 × 59 / 100 = 47.2`
- `C_target = ceil(47.2) = 48`
- `G = 48 − 24 = 24` additional confirmed weight required.

## 2. Planning Modes

1. **`minimum_questions`** — Minimizes the count of distinct clarification questions needed to cover at least `G` additional weight. Deterministic tie-breaking tuple: `(question_count, -blockers_cleared, -sum_rrpa, -sum_duc, sorted_qids)`.
2. **`blocker_first`** — Selects all eligible questions covering critical blockers first, then solves the remaining weight gap `max(0, G − forced_weight)` with the same tie-breaking.

## 3. Exact vs Bounded Heuristic Strategy

| Condition | Reported `strategy` | `isOptimalGuaranteed` | UI Label |
|---|---|---|---|
| `W = 0` | `insufficient_data` | `false` | Insufficient data |
| `max_add_w < G` | `unreachable` | `true` | Unreachable |
| `G = 0` | `exact` | `true` | Already achieved |
| `pool ≤ 18` & `G ≤ 250` & within bounds (`25,000` states / `0.50 s`) | `exact` | `true` | Exact minimum / Exact blocker-first |
| `pool > 18` or state/time cap reached | `greedy_heuristic` | `false` | Suggested heuristic (non-optimal) |

**Worst-case complexity:**
- Exact DP (`pool ≤ 18`, `G ≤ 250`): `O(n · G)` bounded by `MAX_SEARCH_STATES = 25,000` and `MAX_PLANNER_SECONDS = 0.50 s`.
- Deterministic greedy fallback: `O(n log n)`.

## 4. Honesty Guarantees

- Reuses existing validated clarification questions only (**zero AI calls**).
- Clearly separates **max fixed-scope PRS** (`100%` when `W > 0`) from **max reachable PRS with available mapped questions**.
- Flags `targetReachedWithBlockersRemaining = true` whenever the numeric target is met while critical blockers remain unresolved.
- Never applies planned questions or hypothetical confirmations to canonical project scope.

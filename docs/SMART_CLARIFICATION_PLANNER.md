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

## 3. Exact vs Bounded vs Heuristic Strategy

The planner matches actual completed search behavior and **never** claims global optimality for bounded or heuristic runs:

| Condition | Reported `strategy` | `isOptimalGuaranteed` | UI / Explanation Label |
|---|---|---|---|
| `W = 0` | `insufficient_data` | `false` | Insufficient data |
| `max_add_w < G` | `unreachable` | `true` | Unreachable |
| `G = 0` | `exact` | `true` | Already achieved |
| `pool ≤ 12`, `mode = minimum_questions`, completes within `25,000` states / `0.50 s` | `exact` | `true` | Exact minimum-question plan (bitmask branch-and-bound evaluating true union `DUC(S)`) |
| `pool ≤ 12`, `mode = blocker_first`, completes within bounds | `bounded_exact` | `false` | Policy-guided blocker-first plan (no global optimality guarantee) |
| `12 < pool ≤ 18` & `G ≤ 250` & completes within `25,000` states / `0.50 s` | `bounded_exact` | `true` for `minimum_questions` count only (`false` for `blocker_first`) | Bounded DP (minimum question count on disjoint single-req items; `DUC` tie-break approximate on multi-prerequisite graphs) |
| `pool > 18` or state/time cap exceeded | `greedy_heuristic` | `false` | Suggested heuristic plan (optimality not guaranteed) |

**Worst-case complexity:**
- Exact branch-and-bound (`pool ≤ 12`): bounded by `MAX_SEARCH_STATES = 25,000` and `MAX_PLANNER_SECONDS = 0.50 s`; evaluates true union `DUC(S)` and deduplicates per requirement so redundant blocker questions are never double-counted.
- Bounded DP (`12 < pool ≤ 18`, `G ≤ 250`): `O(n · G)` bounded by the same state/time caps.
- Deterministic greedy fallback: `O(n log n)`.

## 4. Honesty Guarantees

- Reuses existing validated clarification questions only (**zero AI calls**).
- Clearly separates **max fixed-scope PRS** (`100%` when `W > 0`) from **max reachable PRS with available mapped questions**.
- Flags `targetReachedWithBlockersRemaining = true` whenever the numeric target is met while critical blockers remain unresolved.
- Never applies planned questions or hypothetical confirmations to canonical project scope.

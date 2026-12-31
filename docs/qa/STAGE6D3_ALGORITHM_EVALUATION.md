# Stage 6D.3 — Algorithm Evaluation (`WI-01`–`WI-12`) & Performance Benchmarks

**Branch:** `develop/v2`  
**Zero external AI calls:** Yes (verified by provider-spy tests in [test_what_if.py](file:///C:/BriefReady/backend/tests/test_what_if.py)).

## 1. Worked Mathematical Fixture Verification

### Section 17 — Fixed-Scope MRG (`W = 59`, `C = 24`, `A = 5`, `B = 4`, `C_req = 5`)
| Step | Expected Exact Formula | Measured Backend Result | Pass |
|---|---|---|---|
| Baseline | `100 × 24 / 59 = 40.677966...%` | `40.677966%` (`24/59`) | **PASS** |
| Resolve `A` (`+5`, dup `["R-A","R-A"]`) | `100 × 29 / 59 = 49.152542...%` (`MRG_A = 8.474576`) | `49.152542%`, `MRG_A = 8.474576` | **PASS** |
| Resolve `A + B` | `100 × 33 / 59 = 55.932203...%` | `55.932203%` | **PASS** |
| Resolve `A + B + C` | `100 × 38 / 59 = 64.406779...%` | `64.406779%` | **PASS** |
| Canonical state unchanged | `C = 24`, `W = 59`, identical dump | Unchanged | **PASS** |

### Section 27 — Scope Expansion (`W = 20`, `C = 12`, `PRS = 60%`)
| Scenario | Expected Exact Formula | Measured Result | Pass |
|---|---|---|---|
| Add unresolved `w = 3` | `100 × 12 / 23 = 52.173913...%` | `52.173913%` (`12/23`) | **PASS** |
| Add confirmed `w = 3` | `100 × 15 / 23 = 65.217391...%` | `65.217391%` (`15/23`) | **PASS** |
| Resolve `w = 4` + add unresolved `w = 3` | `100 × 16 / 23 = 69.565217...%` | `69.565217%` (`16/23`) | **PASS** |

## 2. Representative Evaluation Matrix (`WI-01`–`WI-12`)

| ID | Scenario | Measured Output | Result |
|---|---|---|---|
| **WI-01** | E-commerce (`W=59`, resolve `R-A`) | `40.6780% → 49.1525%`, `MRG = 8.4746 pts`, `DUC = 1` | **PASS** |
| **WI-02** | Multi-prerequisite (`A→C, B→C, C→D`) | `A` alone `DUC=0`; `B` alone `DUC=0`; `A+B` `DUC=1` (`['C']`); `A+B+C` `DUC=2` (`['C','D']`) | **PASS** |
| **WI-03** | Inventory dependency chain (`I1→I2→I3`) | `I1` unlocks `['I2']` (`unique_desc=2`, `I3` NOT auto-confirmed) | **PASS** |
| **WI-04** | Clinic w/ excluded online consultation | `base=55.56% (5/9)`, attempting to resolve excluded `H3` rejected (`sel=[]`, warning emitted) | **PASS** |
| **WI-05** | Education access + payment (`blocker_first`) | `target=80%`, `strategy=exact`, `q=2`, `blockers_cleared=['E2']` | **PASS** |
| **WI-06** | Minimal portfolio (`85.71%`) | `target=85%`, `strategy=exact`, `q=0` (already achieved) | **PASS** |
| **WI-07** | Target already achieved (`40%`) | `reach=True`, `q=0`, `blockers_rem=2` | **PASS** |
| **WI-08** | Target unreachable (no mapped questions) | `strategy=unreachable`, `max_reach=40.68%` | **PASS** |
| **WI-09** | Score target hit w/ critical blockers | `targetReachedWithBlockersRemaining=True`, `rem=['R-A', 'R-C']` | **PASS** |
| **WI-10** | Recommendation scope expansion (`12/20`) | Verified in `test_section_27_scope_expansion_mathematics`: `60.00% → 52.1739%` unresolved (`12/23`); actual PRS stays `60%` | **PASS** |
| **WI-11** | Hindi/Tamil text project | `50.0% → 100.0%` (`ऑनलाइन स्टोर` / `भुगतान विधि`) | **PASS** |
| **WI-12** | VoiceTrace audio evidence immutability | `50.0% → 100.0%`, `audioEvidence` timestamps strictly untouched (`1.2–3.4s` / `0.5–2.1s`) | **PASS** |

## 3. Smart Clarification Planner Performance Benchmarks

| Requirements (`n`) | Active `W` | Confirmed `C` | Target | Strategy | Optimal Guaranteed? | Questions | States Explored | Runtime |
|---|---|---|---|---|---|---|---|---|
| `10` | `30` | `9` | `85%` | `exact` | **Yes** | `5` | `78` | **`0.86 ms`** |
| `20` | `60` | `15` | `85%` | `exact` | **Yes** | `9` | `316` | **`0.92 ms`** |
| `40` | `120` | `30` | `85%` | `greedy_heuristic` | **No** *(honestly labelled)* | `18` | `30` | **`0.68 ms`** |
| `60` | `180` | `45` | `85%` | `greedy_heuristic` | **No** *(honestly labelled)* | `27` | `45` | **`1.18 ms`** |

*Exact worst-case bounds:* `MAX_EXACT_CANDIDATES = 18`, `MAX_SEARCH_STATES = 25,000`, `MAX_PLANNER_SECONDS = 0.50 s`. When any bound is exceeded, the planner falls back cleanly to `greedy_heuristic` (`O(n log n)`) and explicitly sets `isOptimalGuaranteed = false`.

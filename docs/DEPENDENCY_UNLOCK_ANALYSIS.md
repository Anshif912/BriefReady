# Dependency Unlock Analysis (`DUC`)

**Implementation:** [what_if.py](file:///C:/BriefReady/backend/app/intelligence/what_if.py) (reusing NetworkX conventions from [dependency_engine.py](file:///C:/BriefReady/backend/app/intelligence/dependency_engine.py))

## 1. Convention

Frozen from `docs/BuildWithBold.pdf` Slide 6: directed edge **`A → B`** means **`B` depends on `A`** (`A` is a prerequisite/blocker for `B`).

## 2. Definition of Dependency Unlock Count (`DUC`)

```text
DUC(S) = |{ v ∈ V_active : (baseline_auth_prereqs(v) ≠ ∅) ∧ (simulated_auth_prereqs(v) = ∅) }|
```

where `auth_prereqs(v)` contains all unresolved direct **authoritative** prerequisites `u` (`u → v`, `provenance ∈ {"explicit_client", "domain_rule"}`).

- **Inferred candidate edges** (`provenance == "inferred_candidate"`) **never** block a requirement; they are reported separately inside `inferredCandidateImpacts`.
- **Distinct from descendant count:** `transitiveDownstreamUniqueCount` reports unique descendants of `S` in the full graph, whereas `DUC(S)` measures **actual blocker clearance**.
- **No automatic confirmation:** Unblocking `v` does NOT mark `v` confirmed and does NOT increase `PRS` until `v` itself is clarified.
- **Non-additive:** Individual `DUC({A})` and `DUC({B})` cannot be summed blindly when both block `C`.

## 3. Multi-Prerequisite Example (`A → C`, `B → C`, `C → D`)

| Resolved Set `S` | `C` Prerequisites Left | `C` Unblocked? | `D` Unblocked? | `DUC(S)` |
|---|---|---|---|---|
| `{A}` | `["B"]` | No | No | `0` |
| `{B}` | `["A"]` | No | No | `0` |
| `{A, B}` | `[]` | **Yes** | No (`C` still unresolved!) | `1` |
| `{A, B, C}` | `[]` | **Yes** | **Yes** | `2` |

## 4. Graph Edge Cases Handled

- Linear chains, diamond graphs, multiple prerequisites, disconnected components.
- Duplicate edges collapsed by `(sourceId, targetId)` preserving highest provenance rank.
- Cycles and strongly connected components preserved conservatively (`isAcyclic=false`, bounded reporting via `dependency_engine.py`).

# Dependency Blast Radius (`DBR`)

**Implementation:** [scopeguard.py](file:///C:/BriefReady/backend/app/intelligence/scopeguard.py) (`compute_dbr()`)

## 1. Definition

Let `C` be the set of directly changed active requirement identities, and `D` be the union of unique downstream descendants of `C` across the **baseline ∪ proposed authoritative** dependency graphs (`provenance ∈ {"explicit_client", "domain_rule"}`, convention `A → B` means `B` depends on `A`):

```text
indirect = D \ C
DBR_count = |indirect|
DBR_percent = 100 × |indirect ∩ active_ids| / |active_ids \ C|   (if denominator > 0)
```

- **Inferred candidate edges** (`provenance == "inferred_candidate"`) never inflate `DBR_count`; they are reported separately inside `inferredCandidateImpacts`.
- **No double-counting:** Diamond descendants (like `D` reached via both `B` and `C`) count strictly once.
- **Potential impact only:** Downstream nodes are never silently converted to `unclear` or confirmed as rework without reviewer inspection.

## 2. Diamond Graph Verification (`A→B, A→C, B→D, C→D`, disconnected `E`)

| Directly Changed `C` | Unique Indirect Impact | `DBR_count` | Disconnected `E` Included? |
|---|---|---|---|
| `{A}` | `{B, C, D}` | `3` | No |
| `{A, B}` | `{C, D}` | `2` | No |

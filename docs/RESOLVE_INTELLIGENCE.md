# BriefReady Resolve — Deterministic Requirement Intelligence Engine

**Team:** Supreme Quads  
**Schema Version:** `1.2.0-stage4`  
**Proposal Source:** [docs/BuildWithBold.pdf](BuildWithBold.pdf) (Slide 6 & Slide 10)  
**Implementation Package:** `backend/app/intelligence/`

## 1. Architectural Separation (AI Extraction vs. Deterministic Engineering)

BriefReady separates **language extraction** from **decision intelligence**:

- **External AI (Gemini / Groq) or Rule Fallback** extracts raw structured statements, verbatim source quotes, ambiguity wording, and candidate relationships. It **never** sets authoritative importance weights, readiness scores, blocker flags, or RRPA priority ranks.
- **BriefReady Resolve (pure Python + NetworkX)** performs every gap check, deduplication, weight assignment, dependency graph traversal, cycle detection, Project Readiness Score, RRPA ranking, question generation, and adaptive recalculation deterministically — with **zero additional AI calls**.

This avoids asking an LLM to invent percentages or hallucinate risk scores, ensures identical outputs for identical validated inputs, and stays 100% functional even if external AI providers are unavailable.

## 2. Exact Proposal Formulas & Parameter Disclosures

Both top-level formulas implement **Slide 6 of `docs/BuildWithBold.pdf` verbatim**:

### A. Project Readiness Score (`proposal_prs_v1`)
$$\text{Readiness (\%)} = 100 \times \frac{\sum_{i \in \mathcal{R}} (w_i \times s_i)}{\sum_{i \in \mathcal{R}} w_i}$$

- $w_i \in \{1, 2, 3, 4, 5\}$: deterministic importance weight (Section 3).
- $s_i = 1.0$ if `status == "confirmed"`, and **$s_i = 0.0$ otherwise (`unclear` or `missing`)** — matching Slide 6 strictly.
- $\mathcal{R}$: relevant, non-duplicate, non-optional requirements.
- If $|\mathcal{R}| = 0$ or $\sum w_i = 0$, returns `score: null` (`status: "insufficient_data"`) instead of dividing by zero or fabricating readiness.
- **Provisional qualitative thresholds:** `0–39` *Not ready* · `40–69` *Needs clarification* · `70–89` *Nearly ready* · `90–100` *Ready for review*.
- **Critical Blocker Override:** If any critical unresolved blocker exists, the numeric score is **unchanged**, while `assessment` is capped at `"Blocked by critical requirement(s)"` and `readyAllowed = false`.
- *Note on Stage 4 prompt fallback vs. Proposal:* The Stage 4 prompt proposed `s_i = 0.5` for `unclear` only if the original proposal did not specify otherwise. Because Slide 6 explicitly defines `s_i = 1 if confirmed, 0 otherwise`, BriefReady strictly follows Slide 6 while also returning `weightedUnclear` separately for transparency.

### B. Requirement Resolution Priority Algorithm (`proposal_rrpa_v1`)
$$P = 0.40 C + 0.35 D + 0.25 R \quad (P \in [0, 1],\ \text{UI displays } 100 \times P)$$

Slide 6 specifies the three factors and weights `(0.4, 0.35, 0.25)` but leaves the sub-factor normalisation formulas open. We define them explicitly as **provisional deterministic heuristics**:

- **$C$ — Criticality (`[0, 1]`):** `importance_weight / 5.0`
- **$D$ — Dependency Impact (`[0, 1]`):** `unique_downstream_count / max(1, |R| - 1)` computed via NetworkX `nx.descendants(G, v)` (each direct and transitive dependent counted **once**).
- **$R$ — Rework Risk (`[0, 1]`):** `0.0` for `confirmed`; for unresolved requirements:
  $$R = \text{clamp}(0.60 U + 0.25 K_{\text{cat}} + 0.15 T,\ 0,\ 1)$$
  where:
  - $U = 1.0$ (`missing`), $0.5$ (`unclear`), $0.0$ (`confirmed`).
  - $K_{\text{cat}}$ (provisional rework blast radius): `1.0` (`commercial`/`operations`/`technical`), `0.95` (`constraint`), `0.90` (`timeline`), `0.85` (`deliverable`/`feature`), `0.75` (`responsibility`), `0.65` (`design`).
  - $T$ (explicit deadline sensitivity): `1.0` (explicit date ≤14 days away), `0.85` (urgent cues like `ASAP`/`விரைவில்`), `0.75` (explicit date 15–35 days), `0.70` (relative `few weeks`/`next month`/`soon`), `0.40` (explicit date >35 days), **`0.50` neutral default when deadline is unknown** (`deadlineState = "unknown"`, never fabricating urgency!).
- **Provisional Priority Thresholds (`100 × P`):** `75–100` *Critical* · `50–74` *High* · `25–49` *Medium* · `0–24` *Low*.
- **Precedence & Tie-Breaking:** Critical unresolved blockers first → descending unrounded `P` → descending `unique_downstream_count` → descending `importance_weight` → ascending stable `id`.
- *Disclaimer:* RRPA is a project-specific deterministic heuristic, **not** a scientifically validated predictive model, patent claim, or guarantee of delivery success.

## 3. Importance Weight Scale (`1–5`)

| Weight | Meaning | Examples |
|---:|---|---|
| **5** | Critical project decision / prerequisite | Payment method, fulfilment rules, table capacity, LMS roles, inventory SKU/locations, mobile platform |
| **4** | Major deliverable or key constraint | Catalogue, order notifications, allergen compliance, deadline, budget, mobile offline/reminders |
| **3** | Standard functional or ownership requirement | Standard feature, domain/hosting ownership, tax rules, low-stock alerts |
| **2** | Secondary supporting requirement | Visual styling preferences |
| **1** | Minor low-impact preference | External social media link, favicon |

## 4. Conditional Domain-Aware Rules (`domain_rules.py`)

Seven supported domains plus fallback: `ecommerce`, `restaurant_booking`, `education_platform`, `portfolio`, `inventory_management`, `mobile_app`, and `general_software`.

Conditional activation prevents inflating the readiness denominator with irrelevant questions (e.g., `ECO-PAY` activates only when ordering/checkout/buy/store cues appear; `ECO-ALLERGEN` activates only when food/bakery/menu cues appear). Deduplication merges overlapping requirements via canonical topic keys and token Jaccard similarity (`>= 0.62`), and excludes optional/future-phase suggestions (`excludedFromScore = true`).

## 5. Dependency Graph Semantics (`dependency_engine.py`, NetworkX 3.6.1)

- Edge **`A → B`** means **`B` depends on `A`** (`A` is a prerequisite for `B`) — matching Slide 6 verbatim.
- Edge provenance tracked explicitly: `explicit_client`, `domain_rule`, `inferred_candidate`.
- Bounds: `MAX_GRAPH_NODES = 60`, `MAX_GRAPH_EDGES = 120`. Self-loops ignored with warning; duplicate `(source, target)` edges keep highest-trust provenance.
- **Cycle handling:** `nx.simple_cycles` + `nx.strongly_connected_components`. Cycles are **never silently deleted** — they are flagged as conflicts requiring client clarification, and `topologicalOrder` returns `null`.
- **Critical blockers:** Unresolved (`missing`/`unclear`) items with `weight == 5` connected downstream or flagged as missing critical domain gates.

## 6. Worked Numerical Examples

### Worked Readiness Example (4 Requirements)
| ID | Requirement | Weight ($w_i$) | Status | $s_i$ (Slide 6) | $w_i \times s_i$ |
|---|---|---:|---|---:|---:|
| R-01 | Menu catalogue | 4 | `confirmed` | 1.0 | 4.0 |
| R-02 | Launch date | 4 | `unclear` | 0.0 | 0.0 |
| R-03 | Payment method (critical gate) | 5 | `missing` | 0.0 | 0.0 |
| R-04 | Instagram link | 1 | `confirmed` | 1.0 | 1.0 |

- Total weight: $4 + 4 + 5 + 1 = 14$
- Confirmed weight: $4 + 1 = 5$
- **Readiness (%)** = $100 \times \frac{5}{14} = 35.71\% \rightarrow \mathbf{36\%}$ (*Not ready*, additionally capped by critical blocker `R-03`).

### Worked RRPA Example for `R-03` (missing, blocks `R-01`, `R-02` → 2 of 3 others)
- $C = 5 / 5 = 1.00$ → $0.40C = 0.400$
- $D = 2 / \max(1, 4 - 1) = 0.667$ → $0.35D = 0.233$
- $R = 0.60(1.0) + 0.25(1.0) + 0.15(0.5) = 0.925$ (unknown deadline `T = 0.5`) → $0.25R = 0.231$
- **$P$** = $0.400 + 0.233 + 0.231 = \mathbf{0.865}$ (**`86.5 / 100`**, tier: **`critical`**).

### Worked Recalculation (After Client Answers `R-03`)
Client answers `"Pay in person on pickup only; no online gateway for launch."` with `humanConfirmed = true`:
- Specificity check passes (`≥ 10` chars, no vague hedging).
- `R-03` transitions `missing → confirmed` (answer stored separately in `clarificationAnswer`, original `rawText` untouched).
- Critical blocker count drops `1 → 0`.
- **New Readiness (%)** = $100 \times \frac{5 + 5}{14} = 71.43\% \rightarrow \mathbf{71\%}$ (*Nearly ready*, `readyAllowed = false` until `R-02` is confirmed).

## 7. Computational Complexity

With bounded $V \le 60$ nodes and $E \le 120$ edges:
- Deduplication: $O(V^2 \cdot \bar{t})$ where $\bar{t}$ is tokens per title/description.
- Graph construction, SCC, topological sort: $O(V + E)$.
- Transitive descendants (`nx.descendants` per node): $O(V(V + E))$.
- Simple cycles: bounded safely by $V \le 60, E \le 120$. *(Worst-case exponential on dense arbitrary graphs — noted as a known limitation if limits are ever raised.)*
- Readiness + RRPA + question generation: $O(V \log V)$.

## 8. Known Limitations

- Sub-factor formulas for $C, D, R$ and thresholds (`39/69/89`, `24/49/74`) are provisional engineering heuristics, not externally benchmarked standards.
- Dense client-submitted dependency cycles could increase `simple_cycles` runtime if `MAX_GRAPH_NODES` is raised above 60.
- Specificity guard for clarification answers uses deterministic length/hedging rules; reviewers remain responsible for confirming real-world accuracy.
- Server-side recalculation is stateless (no server DB persistence); clients pass current workspace state and receive recomputed authoritative results.

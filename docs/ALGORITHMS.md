# BriefReady V2 — Algorithms & Exact Implemented Formulas

> **Honesty Disclaimer:** Every scoring, priority, matching, and simulation equation below is a **transparent, deterministic engineering heuristic** implemented in pure Python. None of these formulas are trained machine-learning models, statistically calibrated predictors, or guarantees of project delivery success. Exact UTF-16 offset matching proves cited substrings exist verbatim in the source text — it does not guarantee 100% semantic recall across arbitrary documents.

---

## 1. Project Readiness Score (`PRS`) — Frozen Round 1 Formula
- **Source:** `backend/app/intelligence/readiness.py` (from `docs/BuildWithBold.pdf`, Slide 6)
- **Equation:**
  ```text
  PRS = 100 × SUM(w_i × s_i) / SUM(w_i)
  ```
- **Variables:** `w_i ∈ {1..5}` importance weight; `s_i = 1.0` if `status == "confirmed"`, `0.0` otherwise (`unclear` or `missing`). Excluded, optional, future-phase, and duplicate items stay **outside** `SUM(w_i)`.
- **Readiness bands:** `≤ 39.9999` Not ready · `≤ 69.9999` Needs clarification · `≤ 89.9999` Nearly ready · `> 89.9999` Ready for review.
- **Blocker override:** Any unresolved critical blocker overrides the qualitative label to `"Blocked by critical requirement(s)"` (`readyAllowed = false`) without altering the numeric score.
- **Worked live example (Specialty Bakery):** `21` confirmed weight / `48` active weight (`13` unclear + `14` missing, `1` excluded mobile app removed) → `43.75% → 44%` (blocked by `R-07`). Clarifying `R-07` deterministically raised readiness to `55%` with zero AI calls.

## 2. Requirement Resolution Priority Algorithm (`RRPA`) — Frozen Round 1 Formula
- **Source:** `backend/app/intelligence/rrpa.py` (from `docs/BuildWithBold.pdf`, Slide 6)
- **Equation:**
  ```text
  P = 0.4C + 0.35D + 0.25R
  ```
- **Variables (all normalized in `[0, 1]`):** `C` = criticality (`w_i / 5`), `D` = unique transitive downstream impact in the NetworkX DiGraph, `R` = rework risk.
- **Ordering:** Questions sort by **unrounded `P`** (UI displays `100 × P`), paired with stable `Q-R-xx` IDs.

## 3. Dependency Graph & Blocker Detection
- **Source:** `backend/app/intelligence/dependency_graph.py`
- **Convention (frozen Slide 6):** Directed edge **`A → B`** means **`B` depends on `A`** (`A` is a prerequisite/blocker for `B`).
- Uses `networkx.DiGraph` (`3.6.1`) with strongly connected component (SCC) cycle detection so circular dependencies never hang traversal or inflate scores.

## 4. Adaptive Clarification Recalculation
- **Source:** `backend/app/intelligence/recalculate.py` (`POST /api/v1/resolve/recalculate`)
- Re-evaluates requirement statuses, rejects vague answers, records separate `client_clarification` provenance (distinct from verbatim quotes and user edits), updates blocker states, re-runs `PRS`/`RRPA`, and removes resolved questions — **zero external AI calls**.

## 5. Recommendation Priority Algorithm (`ReRPA`)
- **Source:** `backend/app/intelligence/recommendations.py`
- **Equation:**
  ```text
  ReRPA = 100 × (0.30V + 0.25F + 0.20R + 0.15D + 0.10(1 − E))
  ```
- **Factors (validated finite in `[0, 1]`):** `V` value, `F` scope relevance/fit, `R` risk reduction, `D` dependency compatibility, `E` effort (`1 − E` favors low effort). NaN, Infinity, or out-of-range values raise `ValueError`.
- Hard filtering drops duplicates and anything colliding with excluded scope. Accepting a recommendation stages it in the approval rail without modifying `PRS`.

## 6. Marginal Readiness Gain (`MRG`)
- **Source:** `backend/app/intelligence/what_if.py`
- **Equation (fixed active scope `W`):**
  ```text
  MRG_i = 100 × w_i × (1 − s_i) / W
  ```
- **Worked fixture (`WI-01`):** `W = 59`, confirmed `C = 24`, resolving `w_A = 5`: `24/59 = 40.677966% → 29/59 = 49.152542%` (**`MRG_A = +8.474576 pts`**).

## 7. Dependency Unlock Count (`DUC`)
- **Source:** `backend/app/intelligence/what_if.py`
- Measures exact **union** unlock count: the number of previously blocked requirements whose *entire* unresolved prerequisite set becomes satisfied by set `S`.
- **Worked multi-prerequisite fixture (`WI-02`, `A → C, B → C, C → D`):**
  - `DUC({A}) = 0` · `DUC({B}) = 0` · `DUC({A, B}) = 1` (`C`) · `DUC({A, B, C}) = 2` (`C, D`).

## 8. Smart Clarification Planner
- **Source:** `backend/app/intelligence/what_if.py`
- Optimizes question subsets to hit a target readiness `%` under modes `minimum_questions`, `balanced`, or `risk_first`:
  - `pool ≤ 12`: exact bitmask branch-and-bound evaluating true union `DUC(S)` (`exact` / `bounded_exact`).
  - `12 < pool ≤ 18` (`MAX_EXACT_CANDIDATES = 18`, `remaining_needed ≤ 250`): bounded DP capped at `MAX_SEARCH_STATES = 25_000` and `MAX_PLANNER_SECONDS = 0.50s`.
  - Larger pools / budget hit: honestly labeled `greedy_heuristic`.
- Verified against brute-force oracle: **15/15 exact matches** (`0.86–1.18 ms`).

## 9. ScopeGuard 6-Stage Requirement Change Matching
- **Source:** `backend/app/intelligence/scopeguard.py`
- **Similarity equation:**
  ```text
  M(i, j) = 0.35T + 0.25L + 0.20C + 0.20A
  ```
- **Thresholds:** `MATCH_THRESHOLD_HIGH = 0.62` · `MATCH_THRESHOLD_UNCERTAIN = 0.42`.
- **Hard incompatibility guards** prevent merging semantically distinct pairs: budget vs. fee, customer vs. admin auth, native app vs. responsive web, and table vs. inventory capacity.
- Partial mode (default) keeps unmentioned baseline items untouched; complete mode flags omissions for review.

## 10. Scope Change Exposure (`SCE`), Dependency Blast Radius (`DBR`) & `ΔPRS`
- **Source:** `backend/app/intelligence/scopeguard.py`
- **Scope Change Exposure:**
  ```text
  SCE = 100 × SUM(w*_i × c_i) / SUM(w*_i)
  ```
  over union active weight set `U`. Worked fixture `U = {A:5, B:4, C:3, D:2}`, changed `{A, B}` → `9/14 = 64.285714%`.
- **Dependency Blast Radius (unique authoritative descendants):**
  ```text
  DBR(C) = |descendants(C) \ (C ∪ Excluded)|
  ```
  Diamond fixture (`A → B, C → D`, `E` excluded): `C = {A}` → `DBR = 3` (`{B, C, D}`, `D` counted **once**); `C = {A, B}` → `DBR = 2` (`{C, D}`).
- **Readiness Delta:** `ΔPRS = Proposed PRS − Baseline PRS`, evaluated on each version’s active denominator.

## 11. VoiceTrace Audio Evidence Alignment & Silence Guard
- **Alignment (`backend/app/intelligence/audio_evidence_alignment.py`):**
  - Unchanged transcripts use binary search (`bisect_right`) with prefix-max pruning on sorted UTF-16 segment spans (`O(E (log S + K))` non-overlapping; `O(E · S)` worst case).
  - Edited transcripts use `difflib.SequenceMatcher(autojunk=False)` mapping **only** exact `equal` blocks; any span touching an edit returns `reviewer_edited`, repeated ambiguous phrases return `ambiguous_alignment`, `missing` items never link to audio, and deleted recordings return `audio_deleted`.
  - Uses genuine provider **segment** timestamps only — never fabricates word timings.
- **Silence / Hallucination Guard (`backend/app/providers/stt_provider.py`, commit `45a8e6c`):**
  - Deterministic uncompressed PCM WAV RMS check (`≤ -66 dBFS` for 16-bit PCM) plus conservative `no_speech_prob` / `avg_logprob` and boilerplate phrase filtering. Rejects pure silence with `HTTP 422` (`empty_transcription`) without dropping quiet real human speech.

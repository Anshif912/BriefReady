# Stage 6D.3B — Algorithm Correctness & Limitation Verification Report

**Branch:** `develop/v2`  
**Base Commit:** `6803dc5` (protected `main` and `v1.0.0` untouched at `ae1b082`)  
**External Backup Verified:** `C:\BriefReady-backups\briefready-v1.0.0.bundle` (`6,488,105 bytes`, `git bundle verify` OK)

## 1. Smart Clarification Planner Exhaustive-Oracle Audit

An independent brute-force oracle (`_exhaustive_oracle` in [test_stage6d3b_audit.py](file:///C:/BriefReady/backend/tests/test_stage6d3b_audit.py)) was written with zero shared production code. It enumerates all distinct question subsets, computes union coverage, distinct blocker clearance, summed RRPA, and **true non-additive `DUC(S)`**.

### Real Issues Discovered & Fixed
1. **Non-additive `DUC` tie-breaking in DP:** The earlier DP keyed only by `(count, -blockers, -rrpa, -sum_individual_duc, qids)` summed individual `DUC` values instead of evaluating true union `DUC(S)`. In multi-prerequisite graphs (`A → C, B → C`), `DUC({A}) = 0` and `DUC({B}) = 0`, whereas `DUC({A, B}) = 1`.
   - **Fix:** For `pool_size ≤ 12`, replaced with exact branch-and-bound evaluating **true union coverage** and **true union `DUC(S)`**. Verified **15/15** fixed-seed randomized fixtures + adversarial equal-weight/equal-RRPA tie-break (`{Q-A, Q-B}` selected over `{Q-A, Q-X}`).
2. **Duplicate / redundant blocker questions:** Earlier `blocker_first` appended every question covering a critical blocker even if two questions targeted the same requirement.
   - **Fix:** Deduplicated questions per `requirementId` (retaining highest RRPA, lowest QID) and selected at most one covering question per critical blocker.
3. **Honest optimality labels:**
   - `minimum_questions`, `pool ≤ 12`, completed within bounds → `strategy="exact"`, `isOptimalGuaranteed=true`.
   - `minimum_questions`, `12 < pool ≤ 18` disjoint DP → `strategy="bounded_exact"` (exact count/weight; multi-prereq `DUC` tie-break noted approximate).
   - `blocker_first` → `strategy="bounded_exact"`, `isOptimalGuaranteed=false` (policy-guided, NOT claimed globally multi-objective optimal).
   - `pool > 18` or cap reached → `strategy="greedy_heuristic"`, `isOptimalGuaranteed=false`.

## 2. `unresolved_membership` Conservative Policy & Fresh Exclusion Verification

- Added explicit cap in [engine.py](file:///C:/BriefReady/backend/app/intelligence/engine.py): if `scopeMembership == "unresolved_membership"`, `status` is capped from `"confirmed"` to `"unclear"` so uncertain scope membership never silently enters confirmed deliverables.
- Fresh `RC-01` replay (`ResolveEngine.run(..., add_domain_gaps=False)`) confirmed `R-04` (`"Excluded mobile application in phase one"`) keeps `status="confirmed"`, moves to `scopeMembership="excluded"` (`excludedFromScore=true`), leaves `confirmedScope`/`constraints`/PRS denominator (restoring `PRS = 44%`), sits strictly inside `excludedScope`, and renders cleanly in a freshly exported PDF (`docs/qa/scopeguard/rc01_fresh_exclusion_brief.pdf`).

## 3. Audio Container Parser Boundary Check

Parameterized tests across **all 7 formats** (`wav`, `flac`, `mp4`/`m4a`, `ogg`, `mp3`, `webm`, plus spoofed HTML-as-WAV) confirmed truncated headers, unparseable metadata, and spoofed payloads are rejected cleanly with `AudioValidationError`. *Note:* This verifies tested malformed fixtures, not universal adversarial immunity across every possible codec edge case. VoiceTrace remains **English speech recognition only**.

## 4. Open Blockers Retained Honestly

- `BLK-01` (P1 — Human): 12 real human English voice recordings & physical mic tests pending.
- `BLK-07` (P2 — Prod): Genuine Render cold-start timing (Stage 6E).
- `BLK-08` (P3): Manual GitHub Release UI entry for `v1.0.0`.
- `BLK-09` (P3): Manual NVDA/VoiceOver screen-reader pass.
- `BLK-10` (P3 — Accepted): Upstream `starlette 0.38.6` `import multipart` deprecation warning.

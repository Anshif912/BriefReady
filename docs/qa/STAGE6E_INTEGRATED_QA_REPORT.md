# Stage 6E — Integrated QA Report

**Date:** December 31, 2026  
**Branch:** `develop/v2` *(local v2 release candidate; `v1.0.0` at `ae1b082` untouched)*

## 1. Five Connected Intelligence Components

All five components operate against the canonical `AnalysisResult` Pydantic contract with server-side recomputation of every authoritative metric:

- **Resolve:** Exact extraction, verbatim UTF-16 highlighting, separated `scopeMembership` vs `status`, domain-scoped rules, Slide 6 `PRS` (`s_i ∈ {1,0}`), `RRPA = 0.4C + 0.35D + 0.25R`, NetworkX `A → B` DAG & blocker override, zero-AI recalculation.
- **VoiceTrace:** English-only speech input (`MediaRecorder` + 7-format upload), explicit consent, mandatory immutable-vs-editable transcript review, zero-AI segment alignment (`POST /api/v1/voicetrace/align`), one-click audio deletion. *`BLK-01` real human English voice validation DEFERRED.*
- **Recommend:** Dedicated `GROQ_RECOMMENDATION_API_KEY` (`openai/gpt-oss-20b`), `ReRPA = 100 × (0.30V + 0.25F + 0.20R + 0.15D + 0.10(1 − E))`, hard exclusion/dedup/injection filters, zero-AI preview/apply/withdraw, explicit approval gate, `409` optimistic lock.
- **What-If Lab:** Zero-AI simulation, exact `MRG`, exact `DUC`, exact `Fraction` ceiling Smart Clarification Planner (exact branch-and-bound `pool ≤ 12`, bounded DP `12 < pool ≤ 18`, honest `greedy_heuristic`), hypothetical `SIM-ADD-xx`, max-3 session-only scenarios with automatic stale detection.
- **ScopeGuard:** `partial_update` vs `complete_revision`, explicit-action `/interpret`, deterministic 6-stage matcher with hard incompatibility guards, duplicate-clause collision detection, retained-contradiction `unclear` enforcement, `SCE`, independent-graph `DBR`, `ΔPRS`, max-10 session snapshots, non-destructive restore (`V1→V2→V3→Restore V1 as V4`), audio non-resurrection.

## 2. Stage 6E Defects Discovered & Closed

| Finding | Location | Resolution | Regression Test |
|---|---|---|---|
| **SG-DBR-UNION** | `scopeguard.py` `compute_dbr()` | Split `baseline_deps` & `proposed_deps` into independent `nx.DiGraph`s and union descendants — zero cross-version phantom paths. | `test_dbr_independent_graphs_no_cross_version_phantom_path` |
| **SG-DUP-MATCH** | `scopeguard.py` `compute_scope_diff()` & `apply_scope_changes()` | Detect >1 substantive clause colliding on same `oldRequirementId` (`uncertain_match` + `ambiguous_replacement` + warning); reject duplicate approval overwrite (`ValueError`). | `test_duplicate_clause_collision_flagged_and_blocked` |
| **SG-CONFLICT-CONF** | `scopeguard.py` `apply_scope_changes()` | Force retained `simultaneous_contradiction` items to `status = "unclear"` (never `"confirmed"`) + ensure clarification question exists. | `test_retained_simultaneous_contradiction_never_confirmed` |
| **SG-SCHEMA-NORM** | `schemas/scopeguard.py`, `scopeguard_provider.py` | Added synonym-safe `mode="before"` normalizers on `ExtractedUpdateClause` + safe error-type logging. **Fixed live Gemini fallback** (`2,311 ms`, `isFallback: false`). | `test_extracted_update_clause_normalizers` + live smoke |
| **AUD-WEBM-SCALE** | `audio_validation.py`, `stt_provider.py` | Reject invalid EBML `DocType`, ignore `TimestampScale = 0`, enforce `max(container_duration, provider_duration)` post-STT so short spoofed `Cluster` timestamps cannot bypass `120s`. | `test_audio_validation_webm_rejects_bad_doctype_and_zero_timescale`, `test_stt_provider_uses_max_container_and_provider_duration` |
| **VT-RESTORE-DEL** | `ScopeGuardPage.tsx` `handleRestore()` | Collect `audioEvidence`-bearing IDs from **both** target historical snapshot and current active analysis when `audioDeleted` is true. | `test_restore_snapshot_never_resurrects_deleted_audio` |
| **SG-SNAP-NOTE** | `ScopeGuardPage.tsx` | Disclosed that snapshots record explicit ScopeGuard commits only (not signed server records) + amber pill when active revision is ahead of latest snapshot. | Verified via Playwright & fresh screenshot |
| **DOCS-DRIFT-10** | Multiple docs + `en.ts` + `render.yaml` | Fixed all 10 stale claims (`INNOVATION_ARCHITECTURE_PLAN`, `SMART_CLARIFICATION_PLANNER`, `AI_GATEWAY_ARCHITECTURE`, `VOICETRACE_ARCHITECTURE`, `STAGE6D3_WHAT_IF_REPORT`, `en.ts`, `render.yaml`, `main.py`). | Inspected & scanned |

## 3. Cross-Feature State Integrity & Zero-AI Verification
- Verified via provider spy (`test_zero_ai_spy_across_all_deterministic_routes`) patching `google.genai.Client` & `groq.AsyncGroq` to raise `AssertionError` across **all 11 deterministic endpoints**: `/resolve/recalculate`, `/voicetrace/align`, `/recommendations/preview-scope`, `/what-if/{simulate,plan,compare}`, `/scopeguard/{diff,preview,apply,compare,restore}` — **all returned HTTP 200 with zero external AI calls**.
- Playwright verified E2E-A through E2E-K workflows across Chrome & Edge (`44 passed (3.7m)` uninterrupted).
- Note on `versionSnapshots`: snapshots represent explicit ScopeGuard commits; clarification recalculations and Recommend approvals bump `analysis.scopeRevisionId` directly and trigger explicit amber staleness disclosure in the ScopeGuard timeline.

## 4. Original Round 1 Proposal Commitments (`docs/BuildWithBold.pdf`)
1. **Smarter adaptive clarification:** Dependency-aware RRPA ranking, recalculation, Smart Clarification Planner (`pool ≤ 12` exact branch-and-bound + honest heuristic), critical blocker override.
2. **API reliability:** 6-task `TaskGateway`, bounded retries, cooldown buckets, concurrency semaphores, graceful fallback, safety-block non-forwarding.
3. **Usability:** Editable brief, `axe-core` WCAG 2A/2AA (`0` serious/critical violations), EN/HI/TA UI, copyable reports, 7-viewport responsive design (`0 px` overflow), visually verified A4 PDF export.

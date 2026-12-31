# BriefReady — Final Local Product Acceptance Report (Stage 5)

**Team:** Supreme Quads  
**Hackathon:** BuildWithBold Hackathon — Final Round (Round 2)  
**Submission Deadline:** January 2, 2027, 10:00 AM IST  
**Verification Date:** December 31, 2026  
**Status:** Ready for **Stage 6: Public Deployment** (local acceptance passed; public hosting & final PDF update remain pending)

## 1. Frozen Official Algorithms (`docs/BuildWithBold.pdf` Slide 6)

- **Project Readiness Score (`proposal_prs_v1`):**
  `PRS = 100 × SUM(w_i × s_i) / SUM(w_i)` where `w_i ∈ {1..5}` and **`s_i = 1` if confirmed, `0` otherwise (`unclear` or `missing`)**. Critical unresolved blockers cap assessment at `"Blocked by critical requirement(s)"` without silently altering the numeric score.
- **Requirement Resolution Priority Algorithm (`proposal_rrpa_v1`):**
  `P = 0.4C + 0.35D + 0.25R` (`C`: criticality `w/5`, `D`: unique downstream dependency impact `|descendants| / max(1, |R|-1)`, `R`: rework risk heuristic combining uncertainty, category rework factor, and deadline sensitivity with neutral `T = 0.5` when unknown). Sorted by critical-blocker precedence, then unrounded `P`, then downstream count, weight, and ID.
- **Graph Convention:** `A → B` means `B` depends on `A` (`A` is prerequisite/blocker for `B`).

## 2. Three Promised Round-1 Improvements (`docs/BuildWithBold.pdf` Slide 10)

| # | Original Commitment | Acceptance Status | Verification Evidence |
|---|---|---|---|
| 1 | **Smarter adaptive clarification** (*"Refine dependency rules and question ranking."*) | **PASS (local)** | Stable question IDs (`Q-R-xx`), NetworkX SCC + bounded cycle reporting (`MAX_REPORTED_CYCLES=10`), inferred reverse edge non-blocker guard, conditional domain rules across 7 domains, RRPA `P = 0.4C + 0.35D + 0.25R`, vague-answer specificity guard, live zero-AI-call recalculation (`POST /api/v1/resolve/recalculate`). |
| 2 | **API reliability** (*"Quota-aware retries and graceful fallback."*) | **PASS (live + mocked)** | `gemini-3.5-flash-lite` (primary) → `openai/gpt-oss-20b` (secondary) → deterministic Python rules (emergency fallback). Both external providers passed **live** smoke tests (`2/2`), bounded retry w/ jitter, in-memory cooldowns, concurrency cap, total deadline, safety-block non-forwarding, and `AsyncGroq` context-manager cleanup. |
| 3 | **Usability** (*"Improve editing, accessibility and export."*) | **PASS (local)** | Editable `BriefPage` folio (overview, objectives, confirmed scope, deliverables, constraints, timeline, responsibilities, unresolved details, checklist, remaining questions) separating `Confirmed source`, `User edited`, and `To be confirmed`; keyboard-accessible evidence highlighting & readable dependency table; zero horizontal overflow across all **30 viewport×route checks** (`1440×900`, `1024×768`, `768×1024`, `375×812`, `320×700`); real **5-page A4 PDF export** visually verified with pure white print margins and zero nav chrome. |

## 3. Reproducible Worked Readiness & RRPA Examples

### A. Deterministic Unit-Verified Before → After (`test_resolve_intelligence.py`)
- Initial: `R-01` (`w=4`, confirmed), `R-02` (`w=4`, unclear), `R-03` (`w=5`, missing critical gate, blocks `R-01`, `R-02`), `R-04` (`w=1`, confirmed).
  - **Before:** `100 × (4 + 1) / 14 = 35.71% → 36%` (`Blocked by critical requirement(s)`).
  - **RRPA (`R-03`):** `C = 1.00`, `D = 2/3 = 0.667`, `R = 0.925` → `P = 0.4(1.0) + 0.35(0.667) + 0.25(0.925) = 0.865` (`86.5/100`, `critical`).
- After confirmed specific answer on `R-03` (zero AI calls):
  - **After:** `100 × (4 + 1 + 5) / 14 = 71.43% → 71%` (`Nearly ready`, 0 critical blockers).

### B. Live Gemini + Recalculation Observed (`Crumb & Oat Online Shop`, Stage 4 browser test)
- Initial (`gemini-3.5-flash-lite`, `4311 ms`): **`39%`** (`Blocked by critical requirement(s)`, `R-07` Payment method `RRPA 71.4`, cycle conflict reported honestly without deleting edges).
- After `"Pay in person on pickup"` + reviewer confirmation (`POST /api/v1/resolve/recalculate`, zero AI calls): **`51%`** (`Needs clarification`, `R-07` resolved, next `#1` = `R-09` `RRPA 63.4`).

### C. Harbour Table Restaurant Clarification
- The earlier Stage 4 summary listed `totalWeight = 38` (sum of importance weights across `11` requirements — `17 conf / 7 uncl / 14 miss = 38`, giving `17 / 38 = 44.74% → 45%`), **not** 38 requirements. The dependency graph correctly contained **11 nodes** matching all 11 requirements (zero filtering defect).

## 4. Automated Test, Build & Security Results

| Check | Result | Notes |
|---|---|---|
| Backend automated suite (`python -m pytest -v -s`) | **`49 passed, 2 skipped`** (`5.86s`) | Skipped tests are opt-in live smoke tests in normal CI runs. |
| Opt-in live provider tests (`RUN_LIVE_PROVIDER_TESTS=1 pytest -m live`) | **`2 passed`** (`11.33s`) | Both `gemini-3.5-flash-lite` and `openai/gpt-oss-20b` succeeded live. |
| 12-case evaluation dataset (`eval_dataset.json`, deterministic rules) | **`domain_match=11/11`, `invalid_rejected=1/1`, `ambiguity_recall=33/33`, `utf16_offsets_verified=35/35`** | Deterministic baseline only; LLM evaluation metrics vary per request. |
| Frontend `typecheck` / `lint` / `build` | **0 errors / 0 warnings / built in `390ms`** | Initial JS bundle reduced **`649.47 kB` → `321.64 kB` (`101.05 kB` gzip)** via route code splitting; `IntelligencePage` (`271.80 kB`) loads lazily. |
| 5-viewport × 6-route Playwright overflow check | **`0 / 30` overflows** | Verified `1440×900`, `1024×768`, `768×1024`, `375×812`, `320×700`. Zero console/page errors. |
| DOM A11y check (`/brief`) | **`unlabeledBtns: 0`, `unlabeledInputs: 0`, `h1Count: 1`, `skipLink: true`, `brokenImgs: 0`** | Not a full manual screen-reader / WCAG AAA audit; see limitations. |
| Real A4 PDF export (Playwright Edge + `pypdf` + `fitz`) | **`5 pages`, `212,007 bytes`, zero nav chrome, zero secret keys, zero blank pages** | Visually checked PNG page renders. |
| Secret & localhost scan (`frontend/dist/` + source outside `backend/.env`) | **0 leaks in `frontend/dist/`; 0 hardcoded `localhost:8000`; 0 real keys in source** | Only 1 synthetic test fixture string in `test_security_and_injection.py`. |

## 5. Known Limitations & Stateless Trust Boundaries

1. **Git not initialized yet:** `.git/` does not exist in `C:\BriefReady`, so Git commit history could not be scanned and no remote exists yet. Initialize Git carefully with `.gitignore` verified before pushing.
2. **Stateless trust model:** `POST /api/v1/resolve/recalculate` ignores client-supplied scores, weights, and graph flags, recomputing everything server-side — however, `humanConfirmed: true` is a client-side UI assertion, **not** an independently authenticated client signature.
3. **Single-instance in-memory protection:** Provider cooldowns, concurrency semaphore, and IP rate limits reset on restart and do not synchronize across multiple workers (`render.yaml` explicitly uses `--workers 1`).
4. **Upstream SDK advisories:** Starlette emits `PendingDeprecationWarning` on `import multipart`; `google-genai 1.56.0` emits an `AiohttpClientSession` deprecation warning and a `_wait_for_close` GC warning across sequential async event loops in pytest.
5. **External deployment pending:** Render free tier sleeps after inactivity (cold-start latency ~30–60s on first judge request); external AI providers remain subject to free-tier quotas and Gemini Free Tier data-use policies (disclosed in the app).
6. **Heuristic nature:** Sub-factor formulas inside `R` and threshold bands (`39/69/89`, `24/49/74`) are documented engineering heuristics, not scientifically validated predictive standards or patent claims.

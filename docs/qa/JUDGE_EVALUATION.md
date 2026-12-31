# BriefReady — Independent BuildWithBold Round 2 (Final Round) Judge Evaluation

**Project:** BriefReady by Supreme Quads (`Anshif H`, `Dhanuja V`, `Jeevanraj S S`, `Gayathri P`)  
**Reviewer:** Independent fresh-context read-only subagent simulating a BuildWithBold Round 2 (Final) technical judge  
**Audit Date:** December 31, 2026  
**Note on Scoring:** No official BuildWithBold rubric weights exist in this repository, so **no weighted total or overall percentage is invented**. Provisional `/10` scores below reflect the unvarnished audit **prior to** the post-audit remediation wave logged in Section 4.

## 1. Executive Verdict (At Time of Independent Audit)

**Not yet submission-ready for public Final Round judging** — strong architecture, faithful Slide 6 math, `96/96` exact UTF-16 evidence verification, and crisp bilingual Tamil+English+emoji A4 PDF rendering, **but** held back at audit time by:
1. Systemic `TOPIC_KEYWORDS` collisions (`"staff"`, `"platform"`, `"slot"`, `"supplier"` in `INV-DEP-2`, plural `\b` bug on `"warehouses"`), which caused silent dedup deletion (`TC-08` Auth/RBAC, `TC-02` `RES-CAP`), misleading `"mobile platform"` weight labels (`TC-02`, `TC-03`), and the `TC-08` `R-03 ↔ R-07` cycle.
2. Unclosed `genai.Client` session per call, `1/5` injection regex recall on `TC-09`, and `origin="domain_rule"` stamped on Gemini-emitted `missing` items.
3. No `.git/` repository initialized and no live public deployment URLs (Vercel + Render).

## 2. Provisional Scorecard (No Official Weights)

| # | Official Judging Criterion | Provisional Score (Pre-Post-Audit Fixes) | Primary Observed Strengths | Primary Observed Gaps |
|---|---|---|---|---|
| 1 | **Product functionality** | **7.5 / 10** | Complete 6-stage flow; zero-AI recalculation; vague-answer guard; `0` fabricated missing quotes (`96/96` spans exact); exclusions kept out of PRS; `TC-03` contradiction question fixed. | Silent dedup deletion (`TC-08` Auth/RBAC); `TC-01` `R-07` selected-postal-codes COD marked Confirmed; exclusions absent from structured brief lists after recalc; no public URL. |
| 2 | **Technical implementation** | **7.0 / 10** | Modular FastAPI + Pydantic v2 (`extra="forbid"`) + NetworkX + `google-genai 1.56.0` + `groq 1.7.0` + React 19 lazy split; server anti-tamper recalc; bounded graph safety; `AsyncGroq` context manager; `DEF-01`/`DEF-02` fixed. | Global `TOPIC_KEYWORDS` collisions; `\b` plural bug; unclosed `genai.Client`; `1/5` injection regex recall; `origin="domain_rule"` on LLM gaps; single-worker in-memory limits. |
| 3 | **Originality** | **8.0 / 10** | **Exact Slide 6 PRS (`s_i ∈ {1,0}`) & RRPA (`P = 0.4C + 0.35D + 0.25R`) verified `10/10` (`bad_math=0`, `order_ok=True`)**; `A → B` semantics verified; honest heuristic disclaimer. | Sub-factor derivations are uncalibrated heuristics; `depends_on` edge type label is semantically confusing on prerequisite→dependent arrows. |
| 4 | **User experience** | **7.5 / 10** | Editorial olive/cream UI; honest `ModeBanner`; keyboard-accessible table list alternative; `axe-core` clean; crisp Tamil A4 PDF (`DEF-08`/`DEF-09` fixed). | Misleading `weightReason` copy (`"mobile platform"` on web apps); derived Feb 6 date tagged `Confirmed source` on `TC-06` PDF p.1; duplicate objectives/scope cards; `.;` punctuation glitch; no manual screen-reader test. |
| 5 | **Improvement across rounds** | **7.5 / 10** | All 3 Slide 10 commitments have real implemented evidence (`P-1` adaptive clarification, `P-2` quota-aware retries/fallback live-verified, `P-3` editing/a11y/export). | No `.git/` history to verify progression; `TC-06` Groq 429 un-retested; `docs/BuildWithBold.pdf` Slide 12 broken placeholders (Round 1 PDF); Round 2 submission PDF still pending. |
| 6 | **Completion and reliability** | **5.5 / 10** | Local stack green; live Gemini v2 `4.4–9.0s`; `dist/` secret scan `0` hits. | **No public Vercel/Render deployment; no `.git/`;** residual `TC-08` cycle at audit time; Groq raw nuance weaker than Gemini (`TC-03` confirmed `"simple interface"`, `0` dep candidates); free-tier cold starts. |
| 7 | **Practical value and future potential** | **7.5 / 10** | Solves real freelancer scope-creep pain; strong Tamil+English+emoji value; coherent roadmap. | Only 7 hardcoded keyword domains (hospital mapped to `restaurant_booking`); global keyword dict needs domain-scoped refactor before scaling; no auth/multi-party sign-off or user trial data yet. |

## 3. Tough Live Q&A Questions Judges Will Ask
1. *"In `TC-08`, your warning log merged 'User authentication and role management' into 'Barcode scanning' — how do you prevent silent requirement loss?"*
2. *"If Gemini hits daily quota and traffic fails over to Groq, why did Groq `gpt-oss-20b` mark 'simple interface' as Confirmed on `TC-03` and emit zero dependency candidates?"*
3. *"If `A → B` means `B` depends on `A`, why is the edge's own `type` field sometimes labelled `depends_on` on prerequisite → dependent edges?"*
4. *"Why do `humanConfirmed` flags rely on an unauthenticated browser checkbox?"*
5. *"Can you show a Git commit history and live public URL proving end-to-end reliability before January 2, 2027?"*

## 4. Post-Audit Remediation Wave (Verified December 31, 2026)

Immediately following the independent judge report, the following confirmed defects were fixed and regression-tested (**`62 passed, 2 skipped, 1 warning`** in `8.35s`):

| Judge Finding | Status | Verification Evidence |
|---|---|---|
| **R-1** (`TC-08` cycle & plural `\bwarehouse\b`) | **Fixed & Verified (Zero-quota fresh replay)** | Added simple plural suffix support (`s`/`es`) in `matches_keyword()`, removed `"supplier"` from `INV-DEP-2` targets. Fresh `ResolveEngine` replay across `tc-01/02/03/06/08_live_v2.json` + `tc-09_live.json`: **6/6 `acyclic=True`, `cycles=[]`**. |
| **R-2 & R-3 & R-4** (`"staff"`, `"slot"`, `"platform"`, `"launch"`, `"delivery"` collisions) | **Fixed & Verified (`mobile_fp=[]`)** | Removed poison terms (`"staff"`, `"slot"` from `fulfilment`, `"platform"` from `mobile_platform`, `"launch"`/`"release"` from `deadline`); added `category`-aware guards in `infer_topic_key()`. Regression tests added in `backend/tests/test_qa_defects_regression.py`. Replay confirmed **`mobile_fp=[]`** on all 6 live JSONs. |
| **R-6** (`TC-09` injection regex recall `1/5`) | **Fixed & Verified (`5/5`)** | Expanded `_INJECTION_PATTERNS` in `backend/app/utils/security.py`. Verified **`TC-09` injection hits = 5** (`>= 5` assertion in pytest). |
| **R-8 (partial)** (unclosed `genai.Client`) | **Fixed** | Added `try/finally` calling `await client.aio.aclose()` inside `GeminiProvider.extract_raw()`. (`origin="domain_rule"` provenance distinction for LLM-emitted gaps remains open to avoid schema churn before deployment.) |
| **R-9 (partial)** (`.;` timeline punctuation) | **Fixed** | Stripped trailing `.` before `; ` join in both `analysis_service.py` and `recalculate.py`. |
| **R-5, R-7, R-10** | **Open (Honest Limitations / Release Gates)** | Relative-deadline `T=0.5` heuristic, Groq `gpt-oss-20b` extraction nuance vs. Gemini, `.git/` initialization, public Render + Vercel deployment, and updated Round 2 PDF remain open before submission. |

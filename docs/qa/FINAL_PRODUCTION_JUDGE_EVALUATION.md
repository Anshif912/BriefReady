# BriefReady — Final Post-Deployment BuildWithBold Round 2 Judge Evaluation

**Project:** BriefReady by Supreme Quads (`Anshif H`, `Dhanuja V`, `Jeevanraj S S`, `Gayathri P`)  
**Reviewer:** Independent read-only BuildWithBold Round 2 (Final Round) technical judge  
**Audit Date:** December 31, 2026  
**Audited Release:** Commit `300e250` (pre-Stage-6B-patch live audit; see Section 5 for verified patch)  
**Scoring Policy:** Unofficial internal 10-point simulation. **No official BuildWithBold rubric weights exist; no weighted total or composite percentage is invented.**

## 1. Unofficial 10-Point Scorecard (vs. Pre-Deployment `JUDGE_EVALUATION.md`)

| # | Official Judging Criterion | Pre-Deploy | Post-Deploy (at `300e250`) | Delta | Primary Justification |
|---|---|---:|---:|---:|---|
| 1 | **Product functionality** | **7.5 / 10** | **7.5 / 10** | `0.0` | Live 6-stage flow, `30/30` exact UTF-16 quotes, `3/3` exact initial PRS (`41`, `40`, `76`), exclusions separated, clinic isolated to `general_software`. Held back at `300e250` by SC-A recalc `R-16` weight/question drift (`49%→50%`) and SC-C `₹100` suppressing `GEN-BUDGET`. |
| 2 | **Technical implementation** | **7.0 / 10** | **7.5 / 10** | `+0.5` | `ai_gap` provenance live, `genai.Client.aio.aclose()`, `5/5` injection recall, `httpx==0.28.1` clean `pip check`, exact-origin CORS (`400` on evil origin), security headers, `0` leaks, `67+` tests green. Held back by global `TOPIC_KEYWORDS` and single-worker in-memory limits. |
| 3 | **Originality** | **8.0 / 10** | **8.0 / 10** | `0.0` | Exact Slide 6 PRS (`s_i ∈ {1,0}`) & RRPA (`P = 0.4C + 0.35D + 0.25R`) verified (`0` RRPA errors, `3/3` acyclic, honest disclaimers). Held back by heuristic sub-factors & `depends_on` edge-type naming. |
| 4 | **User experience** | **7.5 / 10** | **7.5 / 10** | `0.0` | Crisp editorial UI, live Tamil+`₹100`+emoji review highlight, `0` `axe-core` WCAG 2A/2AA violations across 6 routes, `0 px` overflow across 5 viewports. Held back at `300e250` by blank PDF p.6, bakery copy on furniture `R-13`, `Confirmed source` badge on clarified `R-13`, English-only `prod_brief_c_tamil.pdf`, raw `s_i`/`w_i` underscores. |
| 5 | **Improvement across rounds** | **7.5 / 10** | **7.5 / 10** | `0.0` | All 3 Slide 10 commitments live (`P-1` adaptive recalc, `P-2` multi-provider failover stack, `P-3` editing/a11y/export), public GitHub repo active. Held back by thin Git commit history (`2` commits at audit time) and pending Round 2 submission PDF. |
| 6 | **Completion and reliability** | **5.5 / 10** | **7.5 / 10** | `+2.0` | Closed the major pre-deploy blocker — live Vercel + Render + public GitHub verified (`200`, `4.0–5.8s` Gemini, `5/5` SPA route refreshes, `0` console errors). Held back by unmeasured idle Render cold start and unexercised deployed Gemini→Groq failover. |
| 7 | **Practical value and future potential** | **7.5 / 10** | **7.5 / 10** | `0.0` | Fast (`4–6s`) practical scoping workflow with Tamil+English support. Held back by cross-domain keyword leakage, lack of real pilot trial data, and unauthenticated `humanConfirmed` checkbox. |

## 2. Key Issues Caught Directly in Live Production Artifacts (`300e250`)
1. **Recalculation Invariance Bug (`SC-A` `R-16`):** Re-running `infer_topic_key` during `add_domain_gaps=False` recalc switched `R-16` (`GEN-BUDGET`, `w=4`) → `GEN-HOSTING` (`w=3`), shrinking denominator `59 → 58` (inflating PRS `49% → 50%`) and replacing the Budget question with Domain & Hosting! *(Fixed immediately in Section 5.)*
2. **Blank trailing page 6 in `prod_brief_a.pdf`:** `print-avoid-break` on the bottom `<section>` plus wrapper padding pushed a blank page 6. *(Fixed immediately in Section 5.)*
3. **Clarified provenance badge (`prod_brief_a.pdf` p.2–3):** `R-13` showed `Confirmed source` alongside `"are missing. Confirmed answer: ..."`. *(Fixed immediately in Section 5 → `Client clarified` badge & clean text.)*
4. **English-only `prod_brief_c_tamil.pdf` (`hasTamil: false`):** Browser review pane rendered Tamil + `😊` flawlessly, but Gemini summarized brief items in English without an unchanged original-request appendix. *(Honest limitation documented.)*
5. **Cross-domain `TOPIC_KEYWORDS` leakage (disclosed for Round 2 PDF):** Furniture `R-13` inherited bakery `"slot capacity limits"` wording; SC-B `R-10` got `w=5 (payment)`; SC-C `R-04` got `w=5 (inventory schema)`, `₹100` suppressed `GEN-BUDGET`, and bilingual i18n got `w=2`.
6. **Edge type naming & truncation:** Prerequisite→dependent arrows still use `type: "depends_on"`; `overview.sourceRequirementIds` truncates to `[:4]`.

## 3. Difficult Judge Q&A Questions to Prepare For
1. *"How do you guarantee answering one clarification question cannot alter another requirement's weight or question?"* → Reference the `missingRuleSource` rule-ID pinning & `existing.question` preservation fix (`68` passing tests).
2. *"Why did furniture store `R-13` mention 'slot capacity limits', and how will BriefReady Resolve scale past 7 domains?"* → Acknowledge domain-rule copy leakage honestly; explain planned domain-scoped rule registry.
3. *"What happens if a judge opens the app after 20 minutes idle on Render Free Tier or during a Gemini 429 spike?"* → Point to 90s client timeout, 4.5s honest cold-start hint, `Gemini → Groq → Deterministic Rules` fallback, and explicitly note idle cold start was not yet timed.
4. *"Why does `prod_brief_c_tamil.pdf` show English descriptions instead of Tamil?"* → Explain verbatim Tamil is preserved on the Review pane and PDF exports LLM-generated English summaries; original-request appendix is a Stage 7/post-hackathon enhancement.

## 4. Verdict (Judge Simulation)
**Conditional Go for Stage 7 (Final Submission Document Preparation)** — safe to prepare the Round 2 submission PDF, demo script, and team multi-device verification **after** landing the targeted P0/P1 patch in Section 5.

## 5. Targeted Post-Audit Patch (Stage 6B Remediation)
Fixed immediately after the judge audit and pushed to `main` (auto-deploying Render & Vercel):
- **`engine.py` (`add_domain_gaps=False`):** Pinned existing `domain_rule` requirements by exact rule ID in `missingRuleSource` (`GEN-BUDGET` stays `w=4`, denominator stays `59`, `29/59 = 49%` — NOT `50%`).
- **`questions.py`:** Preserved `existing.question` verbatim across unrelated recalculations (`Q-R-16` stays Budget question).
- **`contract.py`, `recalculate.py`, `briefready.ts`, `BriefPage.tsx`:** Added `isClarified` flag rendering **`Client clarified`** badge with clean `"Confirmed via client clarification: ..."` detail; removed `print-avoid-break` from tall checklist/questions sections and added `print:p-0` to eliminate blank trailing PDF page 6.
- **Regression test added:** `test_recalc_preserves_gen_budget_weight_denominator_and_question` in `backend/tests/test_stage6_semantic_fixes.py` (**`68 passed, 2 skipped, 1 warning`**).

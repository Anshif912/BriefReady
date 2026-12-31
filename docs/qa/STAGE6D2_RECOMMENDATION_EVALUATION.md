# Stage 6D.2 — Recommendation Evaluation (`RC-01`–`RC-12`)

**Dataset:** [recommend_eval_dataset.json](file:///C:/BriefReady/backend/tests/fixtures/recommend_eval_dataset.json) (`RC-01`–`RC-12`)  
**Live runs recorded:** Dedicated `GROQ_RECOMMENDATION_API_KEY` (`openai/gpt-oss-20b`, `reasoning_effort="low"`) on `RC-01` and `RC-02`; deterministic rule-based & unit validation across exclusions, duplicates, injections, and lifecycle scenarios.

## 1. Live Dedicated-Key Results

| Scenario | Domain | Provider / Model | Credential Source | Latency | Validated / Generated | Exclusion Violations | Preview PRS Check |
|---|---|---|---|---|---|---|---|
| **RC-01** (E-commerce, no mobile app) | `ecommerce` | `groq` / `openai/gpt-oss-20b` | `dedicated_task_credential` | `2,265 ms` (re-check `1,968 ms`) | `6/6` (re-check `5/6` — 1 candidate filtered by hard validator) | **0** (no mobile app, no mandatory login) | `50% (15/30) → 47% (15/32)` unresolved; `53% (17/32)` confirmed |
| **RC-02** (Static portfolio, no DB/login/payments) | `portfolio` | `groq` / `openai/gpt-oss-20b` | `dedicated_task_credential` | `2,093 ms` | `6/6` | **0** (no DB, no login, no payment gateway) | `59% (20/34) → 53% (20/38)` unresolved; `63% (24/38)` confirmed |

### Sample Live Ranked Candidates — `RC-01` (`ecommerce`)
1. `REC-01` (`ReRPA=81.0`, `low` effort): **Cart Abandonment Email Trigger**
2. `REC-02` (`ReRPA=81.0`, `low` effort): **Email Order Confirmation and Receipt**
3. `REC-03` (`ReRPA=73.5`, `low` effort): **Basic Product Review System**
4. `REC-04` (`ReRPA=70.0`, `medium` effort): **Basic Admin Dashboard for Order Management**
5. `REC-05` (`ReRPA=67.5`, `low` effort): **Basic Site Performance Monitoring**
6. `REC-06` (`ReRPA=65.5`, `low` effort): **SEO-Friendly URL Structure**

### Sample Live Ranked Candidates — `RC-02` (`portfolio`)
1. `REC-01` (`ReRPA=87.8`, `medium` effort): **Implement responsive design**
2. `REC-02` (`ReRPA=85.0`, `medium` effort): **Add image lazy-loading and compression**
3. `REC-03` (`ReRPA=83.5`, `low` effort): **Add basic SEO metadata**
4. `REC-04` (`ReRPA=80.2`, `medium` effort): **Add accessibility audit and fixes**
5. `REC-05` (`ReRPA=76.0`, `low` effort): **Add basic analytics tracking**
6. `REC-06` (`ReRPA=75.5`, `low` effort): **Add social media share buttons**

## 2. Deterministic Filter & Unit Verification

- **Exclusion & phase-boundary guards (`RC-01/02/03/06/08`):** Unit-tested rejection of mobile apps, login/user accounts, databases, Phase 2 online ordering, online consultations, chatbots, and excluded online payments.
- **Duplicate filtering (observed live on rule fallback `RC-02`):** Deterministic rule fallback automatically dropped `"Contact form spam protection"` (`"Rejected: duplicates existing requirement R-04 (Contact form)."`).
- **Prompt injection & unsupported guarantee screening (`RC-10`):** Rejects `"ignore previous instructions"`, `"auto-approve"`, `"reveal API key"`, `"100% secure"`, `"HIPAA certified"`, `"GDPR certified"`, and `"guaranteed revenue"`.
- **Non-fabrication checks:** Nonexistent `relatedRequirementIds` rejected; approved additions carry `evidence=[]` and `audioEvidence=[]`.

## 3. Observed Limitations (Honest Assessment)

- **`relatedRequirementIds` sparsity:** On live `RC-01` and `RC-02` runs, `openai/gpt-oss-20b` frequently emitted `relatedRequirementIds=[]` (treating items such as SEO, analytics, and accessibility as project-wide rather than linking specific `R-xx` IDs), even after adding explicit prompt guidance. Better than hallucinating nonexistent IDs, and strictly enforced by server-side ID verification.
- **Live quota conservation:** Only `RC-01` and `RC-02` were executed live against the external API during Stage 6D.2 to preserve free-tier quotas; `RC-03`–`RC-12` remain available in `recommend_eval_dataset.json` for broader live benchmarking in Stage 6E / post-hackathon.
- **Deterministic rule fallback scope:** `_RULE_CATALOG` covers the core domains with 1–3 concise suggestions each and is always explicitly labelled **`Limited rule-based fallback`**.

# BriefReady Stage 6C — Limitation Resolution Report

**Branch:** `develop/v2` (isolated from protected `v1.0.0` at `ae1b082`)
**Date:** 2026-12-31
**Team:** Supreme Quads

## 1. Purpose

Address the verified semantic and domain-intelligence limitations recorded in [FINAL_PRODUCTION_JUDGE_EVALUATION.md](file:///C:/BriefReady/docs/qa/FINAL_PRODUCTION_JUDGE_EVALUATION.md) without altering the frozen Slide 6 formulas:

- `PRS = 100 × SUM(w_i × s_i) / SUM(w_i)` where `s_i ∈ {1, 0}`
- `RRPA = 0.4C + 0.35D + 0.25R`
- Directed graph convention: `A → B` means `B` depends on `A`.

## 2. Limitations Resolved

| # | v1.0.0 Observed Defect | Root Cause | Stage 6C Fix | Verification Evidence |
|---|---|---|---|---|
| 1 | Furniture e-commerce (`SC-A`) `R-13` asked bakery `"slot capacity limits"` / `"overbooking"` | `ECO-FULFIL` template in `domain_rules.py` reused bakery wording | Replaced with neutral retail fulfilment wording in `ECO-FULFIL` and updated `ECO-DEP-2` | Unit test `test_cross_domain_terminology_leakage_fixed` + live `ML-01` (`slot_capacity_leak=False`) |
| 2 | Event registration (`SC-C`) `R-04` admin export labelled `inventory_schema` | `infer_topic_key()` ran unscoped keyword matching across domains | Added `domain_id` scoping to `infer_topic_key(text, *, category=None, domain_id=None)` protecting `inventory_schema`, `allergens`, `table_capacity`, `booking_cancellation`, `payment`, and `mobile_platform` | Unit test + live `ML-06` (`inv_leak=False`) |
| 3 | Healthcare clinic (`SC-B`) received restaurant domain / `payment` `w=5` on generic missing commercial terms | Missing `domain_id` isolation on `payment` and `booking_cancellation` rules | `get_domain_config("restaurant_booking", raw_text=...)` routes clinic requests to `general_software`; generic commercial terms score `w=4` instead of forced `w=5` payment | Unit test `test_cross_domain_terminology_leakage_fixed` + `test_context_aware_importance_weighting` |
| 4 | Generic projects could leak warehouse terminology | Unscoped topic matching | Verified `general_software` gap rules contain zero warehouse terms | Unit test `test_cross_domain_terminology_leakage_fixed` |
| 5 | Event registration fee `₹100` suppressed missing `GEN-BUDGET` | Any currency/fee mention satisfied budget presence checks | Created `backend/app/intelligence/financial.py` distinguishing `development_budget`, `registration_fee`, `product_price`, `subscription_fee`, `delivery_charge`, `transaction_fee`, `third_party_cost`, and `payment_method` across EN/HI/TA; handles decimal dots (`₹1.5 lakh`), `Rs.`, Hindi danda (`।`), and undecided clauses (`"has not been decided yet"`, `"if the budget allows"`) | Unit test `test_financial_semantic_intelligence_en_hi_ta` + live `ML-06` (`missing_budget_gap=True` despite `₹100`) |
| 6 | Mandatory bilingual Tamil+English support weighted `w=2` (`SC-C`) | `importance.py` lacked context-aware weights for mandatory localization, accessibility, and RBAC | Updated `assess_importance()` so mandatory bilingual/multilingual = `w=4`, WCAG/accessibility = `w=4`, RBAC = `w=5` | Unit test `test_context_aware_importance_weighting` + live `ML-06` (`bilingual=[('R-04', 'Bilingual support (Tamil and English)', 4)]`) |
| 7 | Non-English PDF exports showed English-only summaries and omitted verbatim original text | No `/api/v1/translate` endpoint, no Noto Sans Devanagari/Tamil fonts, no source appendix | Added `POST /api/v1/translate`, embedded `Noto Sans Devanagari` + `Noto Sans Tamil`, added verbatim original client request appendix defaulting **ON** for Devanagari/Tamil inputs | Exported & visually inspected 4-page EN/HI/TA A4 PDFs (0 tofu boxes, 0 clipping, 0 blank pages) |
| 8 | Reviewer checkbox lacked non-authenticated disclaimer | Plain label implied verified client sign-off | Added explicit UI note under reviewer checkbox on `ClarificationPage.tsx` (EN/HI/TA) stating it is a local reviewer checkbox, not cryptographically authenticated client approval | Code + `e2e` verified |

## 3. Remaining Known Limitations (Honest Disclosure)

- **Cross-script lexical verification (`ML-02`):** Pure Devanagari quotes paired with English AI-generated requirement summaries trigger `weak_lexical_match` inside `evidence.py` and are conservatively kept `unclear` (`PRS=24` on `ML-02` vs `PRS=35` on `ML-01`). Only Latin/digit-overlapping items (`300`, `Razorpay`) stayed `confirmed`. This prevents unverified cross-script hallucination but requires human review or a future cross-lingual semantic verifier.
- **Unresolved item detail translation:** In translated `hi`/`ta` briefs, `detail` on `unclear` items keeps the canonical English `"To be confirmed (...)"` prefix/detail intentionally so translation cannot turn uncertainty into a definitive commitment.
- **GitHub Release page:** Annotated tag `v1.0.0` is pushed, while `gh` CLI is absent locally; the formatted GitHub Release UI entry remains a manual one-click step using [V1_STABLE_RELEASE.md](file:///C:/BriefReady/docs/releases/V1_STABLE_RELEASE.md).
- **Render genuine idle cold start:** Still not observed/measured during live checks (all observed latencies were warm).
- **Stage 6D innovations:** `VoiceTrace`, `Recommend`, `What-If Lab`, and `ScopeGuard` remain architecture-only in [INNOVATION_ARCHITECTURE_PLAN.md](file:///C:/BriefReady/docs/INNOVATION_ARCHITECTURE_PLAN.md) as scoped.

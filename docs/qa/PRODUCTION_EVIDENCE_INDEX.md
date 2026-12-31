# BriefReady — Stage 6B Production Evidence Index

All artifacts below were captured directly from the live deployed production services on **December 31, 2026** (commit `300e250`):
- Frontend: https://brief-ready-sepia-six.vercel.app/
- Backend: https://briefready-backend-o47a.onrender.com

## Screenshots (`docs/qa/production/`)

| File | Description |
|---|---|
| [prod_01_landing.png](production/prod_01_landing.png) | Live landing page (`1440×900`) — editorial hero + Briar & Crumb preview |
| [prod_02_request.png](production/prod_02_request.png) | Live request workspace with privacy/retention disclosure & opt-in draft controls |
| [prod_03_review_a.png](production/prod_03_review_a.png) | Scenario A live evidence review (`R-13` `ai_gap` missing, `R-08` COD blocker) |
| [prod_04_intelligence_a.png](production/prod_04_intelligence_a.png) | Scenario A live PRS `41/100`, blocker override & category readiness bars |
| [prod_05_clarification_before_a.png](production/prod_05_clarification_before_a.png) | Scenario A clarification queue **before** recalculation (`41%`, `#1 Q-R-13`, `RRPA 73.1`) |
| [prod_06_clarification_after_a.png](production/prod_06_clarification_after_a.png) | Scenario A clarification queue **after** deterministic recalculation (`50%`, `0` extra AI calls, `#1 Q-R-08`, `RRPA 63.1`) |
| [prod_07_brief_a.png](production/prod_07_brief_a.png) | Scenario A editable final brief (`User edited` badge, `Copied` confirmation, compact objectives bullets) |
| [prod_08_review_c_tamil.png](production/prod_08_review_c_tamil.png) | Scenario C live Tamil+English+emoji (`😊`) verbatim highlight (`offsets 141–183`) |
| [prod_09_brief_c_tamil.png](production/prod_09_brief_c_tamil.png) | Scenario C live brief view |
| [prod_10_mobile_390.png](production/prod_10_mobile_390.png) | Live landing page on mobile (`390×844`, `0 px` overflow) |
| [prod_11_health.png](production/prod_11_health.png) | Live Render `/api/v1/health` JSON response (`status: ok`, all 3 providers configured) |

## Live PDF Exports & Rendered Pages

| File | Description |
|---|---|
| [prod_brief_a.pdf](production/prod_brief_a.pdf) | Real Scenario A A4 PDF (`6 pages, 294,165 bytes`, `User edited` + `Out of scope & excluded items`) |
| [prod_pdf_a_p1.png](production/prod_pdf_a_p1.png) / [prod_pdf_a_p2.png](production/prod_pdf_a_p2.png) | Rendered pages 1–2 of `prod_brief_a.pdf` |
| [prod_brief_c_tamil.pdf](production/prod_brief_c_tamil.pdf) | Real Scenario C A4 PDF (`4 pages, 253,206 bytes`, clean layout, no nav/internal labels) |
| [prod_pdf_c_p1.png](production/prod_pdf_c_p1.png) / [prod_pdf_c_p2.png](production/prod_pdf_c_p2.png) | Rendered pages 1–2 of `prod_brief_c_tamil.pdf` |

## Live API JSON Artifacts & Reports

| File | Description |
|---|---|
| [prod_scenario_a.json](production/prod_scenario_a.json) | Complete Scenario A live response from Render |
| [prod_scenario_b.json](production/prod_scenario_b.json) | Complete Scenario B live response from Render |
| [prod_scenario_c.json](production/prod_scenario_c.json) | Complete Scenario C live response from Render |
| [prod_bc_summary.json](production/prod_bc_summary.json) | Consolidated Scenario B/C, route refresh, responsive overflow & console-error JSON |
| [PRODUCTION_SMOKE_REPORT.md](PRODUCTION_SMOKE_REPORT.md) | Full Stage 6B verification report |
| [FINAL_PRODUCTION_JUDGE_EVALUATION.md](FINAL_PRODUCTION_JUDGE_EVALUATION.md) | Independent post-deployment judge simulation |

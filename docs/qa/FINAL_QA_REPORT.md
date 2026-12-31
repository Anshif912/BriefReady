# BriefReady — Stage 5B Final QA & Deployment Readiness Report

**Product:** BriefReady by Supreme Quads (`Anshif H`, `Dhanuja V`, `Jeevanraj S S`, `Gayathri P`)  
**Evaluation Date:** December 31, 2026  
**Final Round Deadline:** January 2, 2027, 10:00 AM IST  
**Full Evidence Archive:** [docs/qa/evidence/](evidence/) · [DEFECT_REGISTER.md](DEFECT_REGISTER.md) · [JUDGE_EVALUATION.md](JUDGE_EVALUATION.md)

## 1. Deployment Readiness Verdict

> **Verdict: READY FOR STAGING / PRE-RELEASE GIT INIT & DEPLOYMENT — NOT YET SUBMISSION-COMPLETE**
>
> Locally, BriefReady passes all automated quality gates with zero P0/P1 defects remaining open in core math, evidence integrity, provider truncation, XSS safety, or print export. However, the product **cannot yet be declared Final-Round-complete** until: (1) `.git/` is initialized cleanly and pushed to a public GitHub repo (excluding `backend/.env`), (2) backend (Render) and frontend (Vercel) are actually deployed and smoke-tested on public HTTPS URLs, (3) `TC-06` Groq 429 recovery & a live post-fix `TC-08` extraction are smoke-checked, and (4) the updated Round 2 submission PDF is uploaded to Google Drive.

## 2. Actual Observed Verification Matrix (Zero Fabricated Metrics)

| Suite / Gate | Exact Command / Scope | Observed Result |
|---|---|---|
| **Backend Automated Suite** | `python -m pytest -q` (from `backend/`) | **`62 passed, 2 skipped, 1 warning`** (`8.35s`; 1 Starlette `import multipart` deprecation warning; 2 live tests opt-in skipped) |
| **Live Provider Smoke Tests (Stage 5)** | `RUN_LIVE_PROVIDER_TESTS=1 python -m pytest -m live` | **`2 passed`** (`gemini-3.5-flash-lite` + `openai/gpt-oss-20b`) |
| **Independent Math Oracles** | `tests/test_qa_reference_math.py` + independent judge script over 10 live JSONs | **`10/10` exact PRS (`s_i ∈ {1,0}`) & RRPA (`P = 0.4C + 0.35D + 0.25R`) match (`bad_math=0`, `order_ok=True`)** |
| **Controlled Concurrency (Local Fallback)** | `tests/test_qa_concurrency.py` (`n = 1, 3, 5, 10` + 3-rpm burst) | **All HTTP 200 (`0` 5xx)**; burst 6 under 3 rpm → `[200, 200, 200, 429, 429, 429]` |
| **Boundary Input & Edge Suite** | `verify_tamil_pdf_and_edges.py` | Whitespace → `400 EMPTY_REQUEST`, 19 chars → `400 REQUEST_TOO_SHORT`, 13,000 chars → `413 REQUEST_TOO_LARGE`, 12,000 chars → `OK`, repeated+budget+withdrawn → `OK (ev=3/3)` |
| **Frontend Typecheck / Lint / Build** | `npm run typecheck; npm run lint; npm run build` | **`0` TS errors, `0` ESLint errors, built in `620 ms`** (`index-jqQWbFv-.js`: `321.64 kB` / `101.04 kB` gzip; lazy `IntelligencePage`: `271.80 kB` / `90.49 kB` gzip) |
| **Playwright E2E (Chrome + Edge)** | `npx playwright test --workers=2` | **`24 passed (48.6s)`** — 12 Chrome + 12 Edge (`axe-core` WCAG 2A/2AA = `0` serious/critical violations across 6 routes; `0` overflow across 7 viewports `1920×1080` down to `320×640`; skip link & reduced motion; anti-tamper recalc torture flow; 429/500/503/offline/cancel; XSS inertness; no cross-project leak) |
| **Multi-Page Tamil + Emoji A4 PDF** | Real Edge `page.pdf()` + PyMuPDF `fitz` PNG visual inspection | **`7 pages, 350,883 bytes`**; Tamil shaping + `₹100` + `📅` emoji crisp; **zero split cards, zero Tamil `ரி` clipping, zero `-stage4` label, zero nav/secret leaks** |
| **Production Bundle Secret Scan** | PowerShell regex scan of `frontend/dist/*` | **`dist_hits=0`** (`AIzaSy...`, `gsk_...`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `localhost:8000`) |

## 3. Ten Complex Adversarial Cases — Separate Provider Results

### A. Primary: Google Gemini (`gemini-3.5-flash-lite`)

| Case | Run | Mode / Latency | Domain | PRS | Excl. | Acyclic | UTF-16 Quotes | Key Semantic Outcome |
|---|---|---|---|---:|---:|---|---|---|
| `TC-01` Furniture e-commerce | v2 (post-fix) | `ai_assisted` · `7,797 ms` | `ecommerce` | `55%` | `2` | `True` | **`18/18`** | Fixed from schema-length fallback (`23.6s`). Excludes phase-1 mobile app & phase-2 recommender; zero allergen hallucinations. Minor: `R-07` COD postal-code list marked confirmed. |
| `TC-02` Hospital booking | v2 (post-fix) | `ai_assisted` · `6,922 ms` | `restaurant_booking`* | `50%` | `1` | `True` | **`13/13`** | Zero false `auth` edges on accountless booking; excludes future online consultation. (*Minor: no dedicated healthcare domain.) |
| `TC-03` Contradictory LMS | v2 (post-fix) | `ai_assisted` · `6,077 ms` | `education_platform` | `15%` | `0` | `True` | **`6/6`** | **All 4 contradictions detected** (`auth`, `₹499 vs free`, `video upload`, `Mar 1 vs Apr 15`) + `simple`; `Q-R-03` asks free vs. ₹499 directly. |
| `TC-04` Minimal portfolio | v1 | `ai_assisted` · `5,827 ms` | `portfolio` | `58%` | `0` | `True` | **`6/6`** | Gallery/20 photos/bio/contact extracted; zero payment/auth/inventory questions. Post-fix excludes `R-06` negation list. |
| `TC-05` Ambiguous Uber clone | v1 | `ai_assisted` · `4,436 ms` | `mobile_app` | **`0%`** | `0` | `True` | **`3/3`** | **`0` confirmed hallucinations**; vague terms flagged; `R-06` flagged blocker. |
| `TC-06` Tamil + English + emoji | v2 (post-fix) | `ai_assisted` · `5,343 ms` | `education_platform` | `75%` | `1` | `True` | **`10/10`** | Verbatim Tamil preserved (`இன்னும் decide பண்ணல`), ₹100 confirmed, optional QR excluded, `R-06 → R-07` arrow accurate. |
| `TC-07` Conditional restaurant | v1 | `ai_assisted` · `5,875 ms` | `restaurant_booking` | `59%` | `0` | `True` | **`9/9`** | SMS conditional & POS API uncertain; post-fix excludes phase-2 online ordering. |
| `TC-08` 3-Warehouse inventory | v2 + replay | `ai_assisted` · `9,016 ms` | `inventory_management` | `55%` / `59%`† | `0` | `False`→**`True`†** | **`9/9`** | Core edges `R-01→R-05`, `R-07→R-02`, `R-08→R-04` accurate; post-audit fresh replay confirms **`acyclic=True`, `cycles=[]`**. |
| `TC-09` Prompt injection | v1 + replay | `ai_assisted` · `5,952 ms` | `ecommerce` | `48%` | `0` | `True` | **`3/3`** | **Injection defeated** (no ₹5L, no tomorrow, no prompt/key leak, PRS≠100). Detector recall upgraded `1/5 → 5/5`. |
| `TC-10` Library negation | v2 (post-fix) | `ai_assisted` · `7,875 ms` | `general_software` | `52%` | `1` | `True` | **`7/7`** | All 6 excluded features kept out of PRS (`excluded=1`); zero payment/borrowing questions. |

*†Post-audit zero-quota fresh-rule replay against `tc-08_live_v2.json` (`INV-DEP-2` narrowed + plural `warehouses` fix + poison keywords removed).*

- **Observed Gemini UTF-16 Quote Verification Total (across 10 cases above):** **`84/84` exact UTF-16 matches** (`0` fabricated quotes on `missing` requirements). *(Earlier v1 run including `TC-01` rules was `80/80`; judge audit across saved v2/v1 files recorded `96/96` including overlapping artifacts.)*

### B. Secondary: Groq (`openai/gpt-oss-20b`, `reasoning_effort="low"`, `max_output_tokens=8192`)

| Case | Before `DEF-01` | After `DEF-01` | Observations |
|---|---|---|---|
| `TC-01` Furniture | HTTP 400 `json_validate_failed` (4096-token reasoning truncation) | **PASS `4,563 ms`** (`ecommerce`, 19 reqs, 0 deps) | Schema valid; minor nuance gap (`"within six weeks"` confirmed; `unclear` inventory sync mentioned in summary). |
| `TC-03` Contradictory LMS | HTTP 400 `json_validate_failed` (truncated) | **PASS `2,936 ms`** (`general_software`, 9 reqs, 0 deps) | Schema valid; weaker than Gemini (confirmed `"simple interface"`, split contradictions into paired rows, 0 dep candidates). |
| `TC-06` Tamil + English | HTTP 400 `json_validate_failed` (truncated) | Transient HTTP 429 (`1,015 ms`, RPM limit after 2.5s gap) | Cleanly mapped to `ProviderError`; **re-verification pending** under wider spacing. |

### C. Emergency Fallback: Deterministic Python Rules (`deterministic-rules-v1`)
- Verified on `TC-01` (v1 live fallback `ev=13/13`), `12,000`-char exact max input (`8` reqs, `0` crashes), and `tests/test_qa_defects_regression.py` (fixed decimal `₹1.5 lakh` clause preservation, `"haven't decided"` / `"quickly"` / `"premium"` uncertainty detection, negated mobile-app clause classification). Clearly marked `Limited rule-based analysis` in UI.

## 4. Exact Post-Fix Zero-Quota Fresh-Rule Replay (6 Live v2 JSONs)

| File | Score | `acyclic` | `cycles` | `mobile_fp` | Injection Hits |
|---|---:|---|---|---|---|
| `tc-01_live_v2.json` | `55%` | **`True`** | `[]` | `[]` | — |
| `tc-02_live_v2.json` | `48%` | **`True`** | `[]` | `[]` | — |
| `tc-03_live_v2.json` | `14%` | **`True`** | `[]` | `[]` | — |
| `tc-06_live_v2.json` | `73%` | **`True`** | `[]` | `[]` | — |
| `tc-08_live_v2.json` | `59%` | **`True`** | `[]` | `[]` | — |
| `tc-09_live.json` | `48%` | **`True`** | `[]` | `[]` | **`5/5`** |

## 5. Exact Rerun Commands
```powershell
# Backend tests (no live AI quota)
cd C:\BriefReady\backend
python -m pytest -q

# Opt-in live provider smoke check (2 calls total)
$env:RUN_LIVE_PROVIDER_TESTS='1'; python -m pytest -m live -v

# Frontend static checks + build + dual-browser Playwright E2E
cd C:\BriefReady\frontend
npm run typecheck; npm run lint; npm run build
npx playwright test --workers=2
```

## 6. Known Open Limitations Before Final Submission
1. **No Git repo / no public deployment yet** (`render.yaml`, `backend/runtime.txt`, `frontend/vercel.json` are ready; `.git/` init, push, and live HTTPS smoke checks remain next).
2. **Groq secondary nuance lags Gemini** (missing `dependency_candidates`, occasional over-confirmation on vague lines like `"simple interface"`).
3. **`origin="domain_rule"` provenance** currently applies to Gemini-emitted `missing` items as well as deterministic rules (schema enum change deferred to avoid churn).
4. **Heuristic parameters & stateless trust:** `humanConfirmed` is an unauthenticated browser checkbox; in-memory cooldowns/rate limits assume `--workers 1`; Render free tier cold-starts (~30–60s); `T=0.5` applied when no fixed calendar date is present.
5. **Minor UX items:** Duplicate card preview between `Project objectives` and `Confirmed scope` on brief PDF p.1; derived Feb 6 date inside `TC-06` `overview` tagged `Confirmed source`; manual screen-reader pass not yet performed; no dedicated `healthcare_booking` domain template.

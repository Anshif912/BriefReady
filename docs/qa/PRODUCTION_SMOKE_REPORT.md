# BriefReady — Stage 6B Live Production Smoke Report

**Date:** December 31, 2026  
**Deployed Commit:** `9e34a63` *(fixes post-audit recalc invariance, `Client clarified` badge & blank PDF page 6; earlier initial prod check ran on `300e250`)*  
**Frontend:** https://brief-ready-sepia-six.vercel.app/  
**Backend:** https://briefready-backend-o47a.onrender.com  
**Health:** https://briefready-backend-o47a.onrender.com/api/v1/health  
**GitHub:** https://github.com/Anshif912/BriefReady  

## 1. Public Access, Security & CORS Verification

| Check | Measured Result |
|---|---|
| GitHub public access (unauthenticated API) | `private=False`, `default_branch=main`, `HEAD=300e250` (`httpx==0.28.1` verified live via `raw.githubusercontent.com`) |
| Render `/api/v1/health` (first hit) | **`HTTP 200`**, `689 ms` — already warm; all 3 providers configured (`gemini-3.5-flash-lite`, `openai/gpt-oss-20b`, `deterministic-rules-v1`) |
| Render `/api/v1/health` (warm hit) | **`HTTP 200`**, `228 ms` |
| Genuine Render idle cold start | **Not measured** (service was warm throughout verification window; free tier sleeps after ~15 min idle) |
| Vercel `/` load | **`HTTP 200`**, `450 ms` HTTP / `2,421 ms` browser full load |
| Vercel security headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` |
| Direct SPA routes (`/request`, `/review`, `/intelligence`, `/clarification`, `/brief`) | **All `HTTP 200`** with `id="root"` and full client render on refresh |
| Live Vercel JS bundle (`/assets/index-DPunmndc.js`, `322,111 bytes`) | `HAS_RENDER_URL=True`, `HAS_LOCALHOST_8000=False`, `HAS_API_KEY_LEAK=False` |
| CORS preflight (allowed Vercel origin) | **`HTTP 200`**, `Access-Control-Allow-Origin: https://brief-ready-sepia-six.vercel.app` (exact origin, **no wildcard `*`**) |
| CORS preflight (disallowed origin `evil-unapproved-origin.example`) | **`HTTP 400`**, empty `Access-Control-Allow-Origin` |
| Invalid short input safety (`"short"`) | **`HTTP 400`**, `REQUEST_TOO_SHORT`, zero stack traces, zero echoed input |
| Proxy header trust (`backend/app/api/routes.py`) | Rightmost `X-Forwarded-For` hop only when `TRUST_PROXY_HEADERS=true` |
| Browser console errors / localhost requests | **`0` console errors**, **`0` localhost requests** |

## 2. Production Dependency Fix Verification (`httpx`)
- **Failure observed during initial Render build:** `google-genai==1.56.0` requires `httpx>=0.28.1,<1.0.0`, conflicting with `httpx==0.27.2`.
- **Fix (`300e250`):** Pinned `httpx==0.28.1` in `backend/requirements.txt` (zero `--no-deps`, zero unrelated upgrades).
- **Clean Python `3.11.7` venv install:** Succeeded cleanly; `python -m pip check` → **`No broken requirements found.`**; **`67 passed, 2 skipped, 1 warning`** backend tests; **`2 passed`** live SDK smoke tests (`gemini` + `groq`).

## 3. Three Unseen Production Acceptance Scenarios (Live Vercel → Render → Gemini)

| Scenario | Provider / Latency (Browser RT / Server) | Domain | Counts (C/U/M) | PRS (Actual / Independent Oracle) | Exact UTF-16 Quotes | RRPA Errors | Graph | Excluded Scope |
|---|---|---|---|---|---:|---:|---|---|
| **A** — Handmade Furniture E-Commerce | `gemini` (`gemini-3.5-flash-lite`) · `7,406 ms` / `5,840 ms` | `ecommerce` | `6 / 5 / 4` (+1 excl) | **`41` / `41`** (exact `24/59`) | **`12/12`** | **`0`** | `acyclic=True`, blockers `R-08`, `R-13` | `Mobile App Exclusion (Phase One)` |
| **B** — Clinic Appointment Booking | `gemini` (`gemini-3.5-flash-lite`) · `6,139 ms` / `4,737 ms` | `general_software` *(isolated!)* | `5 / 3 / 3` (+1 excl) | **`40` / `40`** (exact) | **`9/9`** | **`0`** | `acyclic=True`, blockers `[]` | `Excluded Online Consultations` |
| **C** — Tamil + English + Emoji (`😊`) Event | `gemini` (`gemini-3.5-flash-lite`) · `4,545 ms` / `4,054 ms` | `education_platform` | `7 / 1 / 1` (+1 excl) | **`76` / `76`** (exact) | **`9/9`** *(emoji-safe!)* | **`0`** | `acyclic=True`, `R-06→R-07`, `R-09→R-02` | `Optional QR Check-In Feature` |

### Semantic Verification Notes
- **Scenario A:** `R-05` Razorpay Payment confirmed separately from `R-08` Restricted COD (`"selected postal codes, but we haven't finalized the list"` → `unclear`, critical blocker!). `premium`, `load quickly`, `within six weeks`, and `inventory API` all properly `unclear`. Mobile app excluded from PRS.
- **Scenario A Adaptive Clarification Recalculation:** Answered `#1 Q-R-13` with reviewer confirmation checkbox → **`Recalculated deterministically (zero AI calls). Readiness: 50% (Blocked by critical requirement(s)), 8 unresolved question(s) remaining.`** (`extraAnalyzeCalls=0`, `recalcCalls=1`). `Q-R-08` remained anchored to `R-08` (`RRPA 63.1`, blocked dependents `R-04, R-14, R-16`).
- **Scenario B:** Healthcare clinic routed to `general_software` (zero restaurant table-capacity rules, zero medical advice). Patient/doctor/receptionist roles distinct; SMS confirmed; WhatsApp conditional/unclear; cancellation policy & patient DB integration unclear; online consultation excluded.
- **Scenario C:** Verbatim Tamil highlight `"Payment method இன்னும் முடிவு செய்யவில்லை."` (offsets `141–183`) verified; `😊` emoji did not corrupt UTF-16 offsets; `R-10 Hosting` marked `ai_gap`; optional QR excluded. *(Note: Gemini kept `overview` to verbatim `February 20, 2027` without calculating Feb 6, so no derived-date badge was needed on this run; brief prose descriptions were summarized in English.)*

## 4. Production PDF Export, Accessibility & Responsive Verification
- **`prod_brief_a_postpatch.pdf` (live `9e34a63` re-verification):** **`5 pages, 292,240 bytes`**, page text lengths `[1071, 1298, 1273, 1440, 993]`, **`has_blank_page=False`**, **`has_client_clarified=True`**, **`has_budget_q16=True`**, **`no_are_missing=True`**.
- **Live Render `9e34a63` recalculation invariance (`SC-A` `R-13` confirmed):** **`score=49`** (`29/59 = 49.15%`, exact!), **`totalWeight=59`**, **`r16_w=4`**, **`q16_budget=True`**, **`r13_clarified=True`**, **`no_are_missing=True`** *(zero AI calls)*.
- **`prod_brief_c_tamil.pdf`:** `4 pages, 253,206 bytes`, `hasExcluded=True`, `hasNoNav=True`, `hasNoInternalStageLabel=True`.
- **Live `axe-core` WCAG 2A/2AA (all 6 deployed routes):**
  - `/`, `/request`, `/review`, `/intelligence`, `/clarification`, `/brief` → **`0 serious/critical, 0 minor/moderate violations`** on every route.
- **Responsive horizontal overflow (live Vercel):**
  - `1920×1080`, `1440×900`, `768×1024`, `390×844`, `320×640` on `/` and `/request` → **`maxOverflowPx = 0`**.

## 5. Pending Independent Human Checks
- Team members should open https://brief-ready-sepia-six.vercel.app/ and https://github.com/Anshif912/BriefReady on **separate devices and networks** without signing into GitHub, Vercel, or Render.
- A genuine idle Render cold start (after ~15 min inactivity) has **not yet been timed** in production.
- Manual screen-reader walkthrough (NVDA / VoiceOver) remains pending.

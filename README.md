# BriefReady

**From vague requests to clear project briefs.**

Built by **Supreme Quads** (`Anshif H`, `Dhanuja V`, `Jeevanraj S S`, `Gayathri P`) for the **BuildWithBold Hackathon Final Round** (submission deadline: **January 2, 2027, 10:00 AM IST**).

### Live Production Links (No Login Required)
- **Web App (Vercel):** https://brief-ready-sepia-six.vercel.app/
- **Backend API (Render):** https://briefready-backend-o47a.onrender.com
- **Health Check:** https://briefready-backend-o47a.onrender.com/api/v1/health
- **GitHub Repository:** https://github.com/Anshif912/BriefReady *(stable `v1.0.0` on `main` at `ae1b082`; v2.0 release candidate isolated on `develop/v2`)*

BriefReady helps freelancers, small software development teams, and project managers review incomplete or ambiguous client requests **before** committing to scope, deadlines, or deliverables. The original client request always remains visible and unchanged; every confirmed or unclear requirement links directly back to verbatim supporting phrases with UTF-16 verified character offsets.

---

## Key Capabilities

1. **Client request submission** — Paste raw client messages, emails, or discovery notes (English, Tamil, or mixed-language, 20–12,000 characters) with opt-in browser `localStorage` draft persistence and cold-start handling.
2. **Multi-provider structured extraction** — Provider-independent AI extraction (`Google Gemini` → `Groq Cloud` → `Deterministic Python rules`) with strict Pydantic JSON validation, prompt-injection isolation, and transparent mode labels.
3. **Verbatim evidence verification** — Exact UTF-16 offset mapping (`startOffset`/`endOffset`) against the unchanged source text, automatic downgrade of unverified/weak matches, and zero fabricated quotations on `missing` items.
4. **BriefReady Resolve (deterministic intelligence engine)** — Original engineering layer separated from external LLMs: conditional domain rules, weighted importance (`1–5`), **Project Readiness Score (PRS)**, **NetworkX dependency DAG & cycle/SCC detection**, and **Requirement Resolution Priority Algorithm (RRPA)**.
5. **Adaptive clarification** — Priority-ordered client questions with stable IDs (`Q-R-xx`), separate answer provenance (`client_clarification`), vague-answer guards, explicit human review confirmation, and **zero-AI-call** deterministic recalculation.
6. **Final editable project brief & export** — Confirmed-only scope folio, explicit `"To be confirmed"` fields, derived-date disclosure (`Calculated / inferred`), preserved **Out of scope & excluded items**, deliverables checklist, copy actions, and multilingual **A4 print-to-PDF** export.
7. **BriefReady v2.0 additions (`develop/v2` branch only — protected `v1.0.0` remains live on `main`):**
   - **EN / HI / TA multilingual UI & brief translation** (`POST /api/v1/translate`, static zero-dep dictionaries, cross-script evidence verification).
   - **VoiceTrace** (English-only speech input via Groq Whisper, mandatory transcript review, timestamped audio evidence alignment; **real human accent evaluation `BLK-01` pending**).
   - **BriefReady Recommend** (optional context-aware additions ranked with `ReRPA`, hard exclusion/duplicate validation, zero-AI preview/apply/withdraw with explicit human approval — see [docs/RECOMMEND_ARCHITECTURE.md](docs/RECOMMEND_ARCHITECTURE.md)).
   - **BriefReady What-If Lab** (zero-AI deterministic simulation, `MRG`, `DUC`, exact/bounded-heuristic Smart Clarification Planner, recommendation scope-expansion preview, session-only scenario comparison with stale detection — see [docs/WHAT_IF_LAB_ARCHITECTURE.md](docs/WHAT_IF_LAB_ARCHITECTURE.md)).
   - **BriefReady ScopeGuard** (versioned snapshots, partial vs complete revision modes, 6-stage matching, `SCE`, `DBR`, `ΔPRS`, non-destructive restore, human-gated version commits — see [docs/SCOPEGUARD_ARCHITECTURE.md](docs/SCOPEGUARD_ARCHITECTURE.md)).

---

## Official BriefReady Resolve Formulas

Frozen from Slide 6 of `docs/BuildWithBold.pdf` (calculated deterministically in Python — never delegated to an LLM):

- **Project Readiness Score (PRS):**
  ```text
  PRS = 100 × SUM(w_i × s_i) / SUM(w_i)
  ```
  where `w_i ∈ {1..5}` is the requirement importance weight and **`s_i = 1` if confirmed, `0` otherwise** (`unclear` or `missing`). Explicitly excluded, optional, and future-phase items remain visible in `Out of scope & excluded items` and are excluded from the denominator. Critical unresolved blockers override the qualitative readiness label (`Blocked by critical requirement(s)`) without altering the numeric score.

- **Requirement Resolution Priority Algorithm (RRPA):**
  ```text
  P = 0.4C + 0.35D + 0.25R
  ```
  where `C` is normalised criticality (`w_i / 5`), `D` is normalised unique transitive downstream impact, and `R` is rework risk (`0–1`).

- **Dependency Graph Convention:** Directed edge **`A → B`** means **`B` depends on `A`** (`A` is a prerequisite/blocker for `B`).

> *Note:* Sub-factor weights and readiness thresholds are transparent, explainable engineering heuristics — not scientifically validated predictive models or guarantees of project success. See [docs/RESOLVE_INTELLIGENCE.md](docs/RESOLVE_INTELLIGENCE.md) for worked examples and complexity notes.

---

## Architecture & Provider Reliability

```text
React 19 + TypeScript (strict) + Vite + Tailwind CSS v4 + React Flow
        │  HTTPS JSON (no API keys in browser)
        ▼
FastAPI + Pydantic v2 + NetworkX 3.6.1   (single-worker, stateless)
        ├── 1. Primary:   Google Gemini API   (gemini-3.5-flash-lite, google-genai SDK)
        ├── 2. Secondary: Groq Cloud API      (openai/gpt-oss-20b, groq SDK, reasoning_effort="low")
        └── 3. Fallback:  Deterministic rules (zero external APIs, cloud-compatible)
```

- **Quota-aware fallback:** Bounded retries with jitter for transient errors only, in-memory provider cooldowns, concurrency semaphore, overall request deadline, and safety-block non-forwarding.
- **Provider-independent post-extraction validation:** Shared qualitative-ambiguity guard (prevents vague terms like `"simple interface"` or unanchored `"within six weeks"` from silently entering confirmed scope), conditional-configuration splitting (e.g., conditional COD vs. unresolved postal-code list), derived-date provenance checks, and hospital-vs-restaurant domain isolation.
- **Public safety & privacy:** No mandatory login for judges, no raw client request logging or server-side persistence, strict security headers, rate limiting with opt-in trusted single-hop proxy support (`TRUST_PROXY_HEADERS`), and plain-text rendering only (zero `dangerouslySetInnerHTML`).

---

## Repository Structure

```text
BriefReady/
├── frontend/               # React 19 + TS strict + Vite + Tailwind v4 + Playwright E2E
│   ├── src/                # Pages, components, features, hooks, services, types, utils
│   ├── e2e/                # Dual-browser Chrome & Edge E2E + axe-core + 7-viewport specs
│   ├── vercel.json         # SPA route rewrites + security headers
│   └── .env.example        # VITE_API_BASE_URL convention
├── backend/                # FastAPI + Pydantic v2 + NetworkX + pytest
│   ├── app/
│   │   ├── api/            # /api/v1/health, /api/v1/analyze, /api/v1/resolve/recalculate
│   │   ├── intelligence/   # Resolve engine (PRS, RRPA, NetworkX DAG, domain rules, post-extraction)
│   │   ├── providers/      # GeminiProvider, GroqProvider, RuleBasedProvider, ProviderManager
│   │   ├── prompts/        # Versioned extraction prompt with injection envelope
│   │   ├── schemas/        # Strict Pydantic contracts
│   │   ├── services/       # Orchestration & UTF-16 evidence grounding
│   │   └── utils/          # Evidence matching, security, clause segmentation
│   ├── tests/              # Unit, security, eval dataset, concurrency, regression & opt-in live tests
│   ├── requirements.txt    # Pinned reproducible dependencies
│   ├── runtime.txt         # python-3.11.7
│   └── .env.example        # Server-side environment variable template (no real secrets)
├── docs/                   # Product, design, API contract, Resolve math, traceability, QA reports
├── render.yaml             # Render Free Tier blueprint (--workers 1)
└── .agents/skills/         # Project-local design skills (UI/UX Pro Max, Unslop)
```

---

## Local Setup

### Prerequisites
- **Python 3.11+** (tested on `3.11.7`)
- **Node.js 20+** (tested on `v24.12.0`) and **npm 10+**

### 1. Backend
```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Optionally add GEMINI_API_KEY and/or GROQ_API_KEY inside backend/.env.
# Leaving keys blank still runs cleanly in limited deterministic rule-based mode.
uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

### 2. Frontend
```powershell
cd frontend
npm install
# Optional: copy .env.example .env (leave VITE_API_BASE_URL empty to use Vite's /api proxy)
npm run dev
```
Open `http://localhost:5173`.

---

## Environment Variables (Names Only — Never Commit Values)

**Backend (`backend/.env` / Render dashboard):**
`HOST`, `PORT`, `ALLOWED_ORIGINS`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `GEMINI_TRANSLATION_API_KEY`, `GEMINI_TRANSLATION_MODEL`, `GEMINI_VERIFICATION_API_KEY`, `GEMINI_VERIFICATION_MODEL`, `VOICETRACE_ENABLED`, `GROQ_STT_API_KEY`, `GROQ_STT_MODEL`, `STT_ALLOW_KEY_INHERITANCE`, `STT_LANGUAGE`, `STT_MAX_AUDIO_DURATION_SECONDS`, `STT_MAX_UPLOAD_BYTES`, `STT_REQUEST_TIMEOUT_SECONDS`, `STT_MAX_RETRIES`, `STT_MAX_CONCURRENT_REQUESTS`, `RECOMMEND_ENABLED`, `GROQ_RECOMMENDATION_API_KEY`, `GROQ_RECOMMENDATION_MODEL`, `RECOMMEND_ALLOW_KEY_INHERITANCE`, `RECOMMEND_MAX_CANDIDATES`, `RECOMMEND_MAX_RESULTS`, `RECOMMEND_REQUEST_TIMEOUT_SECONDS`, `RECOMMEND_TOTAL_TIMEOUT_SECONDS`, `RECOMMEND_MAX_RETRIES`, `RECOMMEND_MAX_CONCURRENT_REQUESTS`, `AI_REQUEST_TIMEOUT_SECONDS`, `AI_TOTAL_TIMEOUT_SECONDS`, `AI_MAX_RETRIES`, `AI_PROVIDER_COOLDOWN_SECONDS`, `AI_MAX_CONCURRENT_REQUESTS`, `AI_MAX_OUTPUT_TOKENS`, `AI_FALLBACK_ENABLED`, `MAX_REQUEST_CHARS`, `MIN_REQUEST_CHARS`, `RATE_LIMIT_REQUESTS_PER_MINUTE`, `TRUST_PROXY_HEADERS`.

**Frontend (`frontend/.env` / Vercel dashboard):**
`VITE_API_BASE_URL` — set to the deployed Render HTTPS backend URL (no trailing slash). **Never** place AI API keys in any `VITE_*` variable.

---

## Verification & Test Commands

```powershell
# Backend automated suite (no live AI quota consumed)
cd backend
python -m pytest -q

# Opt-in live provider smoke check (requires backend/.env keys; 2 calls total)
$env:RUN_LIVE_PROVIDER_TESTS='1'; python -m pytest -m live -v

# Frontend static checks, production build, and Playwright E2E (Chrome + Edge)
cd frontend
npm run typecheck
npm run lint
npm run build
npx playwright test --workers=2
```

---

## Documentation Index

- [docs/PRODUCT.md](docs/PRODUCT.md) — Problem framing, six-stage workflow, and product boundaries.
- [docs/DESIGN.md](docs/DESIGN.md) — Visual identity, palette, typography, and accessibility rules.
- [docs/API_CONTRACT.md](docs/API_CONTRACT.md) — Shared frontend/backend schema specification.
- [docs/BACKEND_ARCHITECTURE.md](docs/BACKEND_ARCHITECTURE.md) — Provider abstraction and security model.
- [docs/RESOLVE_INTELLIGENCE.md](docs/RESOLVE_INTELLIGENCE.md) — PRS, RRPA, DAG semantics, and worked math examples.
- [docs/FINAL_JUDGING_TRACEABILITY.md](docs/FINAL_JUDGING_TRACEABILITY.md) — Mapping to Round 1 commitments & judging criteria.
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — Live URLs, environment config, `httpx` build fix, and troubleshooting.
- [docs/VOICETRACE_ARCHITECTURE.md](docs/VOICETRACE_ARCHITECTURE.md) · [docs/AUDIO_EVIDENCE_ALIGNMENT.md](docs/AUDIO_EVIDENCE_ALIGNMENT.md) · [docs/VOICETRACE_PRIVACY_AND_SECURITY.md](docs/VOICETRACE_PRIVACY_AND_SECURITY.md) — v2.0 VoiceTrace (`develop/v2`, English speech recognition only; gated via `VOICETRACE_ENABLED`).
- [docs/AI_GATEWAY_ARCHITECTURE.md](docs/AI_GATEWAY_ARCHITECTURE.md) · [docs/AI_MODEL_CAPABILITY_MATRIX.md](docs/AI_MODEL_CAPABILITY_MATRIX.md) — Task-based AI Gateway and verified model matrix.
- [docs/qa/STAGE6D1_VOICETRACE_REPORT.md](docs/qa/STAGE6D1_VOICETRACE_REPORT.md) · [docs/qa/STAGE6D1_HUMAN_VOICE_EVALUATION.md](docs/qa/STAGE6D1_HUMAN_VOICE_EVALUATION.md) — VoiceTrace live smoke & pending human voice evaluation protocol.
- [docs/qa/PRODUCTION_SMOKE_REPORT.md](docs/qa/PRODUCTION_SMOKE_REPORT.md) · [docs/qa/PRODUCTION_EVIDENCE_INDEX.md](docs/qa/PRODUCTION_EVIDENCE_INDEX.md) · [docs/qa/FINAL_PRODUCTION_JUDGE_EVALUATION.md](docs/qa/FINAL_PRODUCTION_JUDGE_EVALUATION.md) — Stage 6B live production verification.
- [docs/qa/FINAL_QA_REPORT.md](docs/qa/FINAL_QA_REPORT.md) · [docs/qa/DEFECT_REGISTER.md](docs/qa/DEFECT_REGISTER.md) · [docs/qa/JUDGE_EVALUATION.md](docs/qa/JUDGE_EVALUATION.md) — Stage 5B adversarial QA evidence.

---

## Known Limitations

- **Single-instance in-memory state:** Provider cooldowns, concurrency limits, and sliding-window IP rate limits reset on restart (`--workers 1`).
- **Free-tier hosting cold starts:** Render Free Tier sleeps after idle periods; the first request can take 30–60 seconds.
- **Stateless recalculation & snapshots:** `humanConfirmed` and session snapshots are unauthenticated local browser state — not cryptographically signed server records or legal client sign-off.
- **Provider retention:** Google states Gemini API Free Tier inputs may be used to improve products; Groq states standard inference inputs are transient by default unless retention features are enabled. Do not submit passwords, API keys, or confidential contracts.
- **Heuristic scope & secondary model variance:** Domain checklists cover 7 core software categories plus generic fallback; Groq `gpt-oss-20b` occasionally emits fewer dependency candidates than Gemini.

---

## Team Supreme Quads

- **Anshif H** — Algorithm & Intelligence Developer
- **Dhanuja V** — AI & NLP Developer
- **Jeevanraj S S** — Backend & API Developer
- **Gayathri P** — Frontend & UI/UX Developer

### AI-Assisted Development Disclosure
BriefReady was developed rapidly using AI-assisted software engineering tools under team direction, paired with independent adversarial browser testing, automated regression suites, and manual verification of exact algorithm formulas and live outputs.

### Third-Party Skill Attribution

| Skill | Author / Maintainer | Repository | License | Path |
|---|---|---|---|---|
| **UI/UX Pro Max** (`ui-ux-pro-max-cli` v2.15.0) | Next Level Builder | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill | MIT License | `.agents/skills/ui-ux-pro-max/` |
| **Unslop** | Damir Sokolovsky (`@heydamir`) | https://github.com/heydamir/unslop | CC BY 4.0 | `.agents/skills/unslop/` |

*No software license has been assigned to the BriefReady repository itself yet pending team confirmation.*

<p align="center">
  <img src="frontend/public/favicon.svg" alt="BriefReady logo" width="44" height="44" />
</p>

<h1 align="center">BriefReady</h1>

<p align="center">
  <strong>From vague client requests to evidence-backed project briefs.</strong><br />
  An explainable project requirement intelligence platform built by <strong>Team Supreme Quads</strong>.
</p>

<p align="center">
  <a href="https://brief-ready-sepia-six.vercel.app/">Live Application</a> ·
  <a href="https://briefready-v2-preview.onrender.com/api/v1/health">API Health</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="docs/ALGORITHMS.md">Algorithms</a> ·
  <a href="docs/EVALUATION.md">Evaluation</a>
</p>

---

<p align="center">
  <img src="docs/assets/landing.png" alt="BriefReady V2 live landing page" width="90%" />
</p>

## The Problem

Software projects rarely stall because clients said nothing — they stall because **hidden assumptions** look settled until development begins. Generic AI summarizers smooth vague WhatsApp messages or emails into confident prose, hiding undecided payment methods, missing domain requirements, conflicting policies, and unpriced scope drift.

**BriefReady sits between a raw client message and engineering commitment.** The original request (or machine transcript) always remains visible and unchanged, every Confirmed or Unclear requirement links to exact UTF-16 character offsets in the source, and all scoring, dependency analysis, simulations, and version diffs run deterministically in Python — never delegated to an LLM.

---

## Live Product Workflow

Six state-gated stages enforce an honest review lifecycle (downstream routes stay locked until an analyzed project exists):

```text
01 Submit request  →  02 Extract  →  03 Verify evidence  →  04 Resolve engine  →  05 Clarify & test  →  06 Project brief
   Text or EN audio    AI Gateway     UTF-16 offsets        PRS · RRPA · DAG      Answer / simulate     Edit · Diff · PDF
```

| Requirement Review (Live Production) | Resolve Readiness & Dependency Intelligence |
| :---: | :---: |
| <img src="docs/assets/review-evidence.png" alt="Live requirement review with UTF-16 evidence highlighting" width="100%" /> | <img src="docs/assets/resolve-intelligence.png" alt="Live Resolve readiness score and category breakdown" width="100%" /> |

---

## Five Connected Modules

All five modules operate on a single canonical Pydantic `AnalysisResult` schema (`schemaVersion: 1.2.0-stage4`):

1. **BriefReady Resolve** *(Core — Zero AI)*: Conditional checklists across 7 software domains plus generic fallback, weighted **Project Readiness Score (PRS)**, **NetworkX** directed dependency graph (`A → B` means `B` depends on `A`) with cycle/SCC detection, blocker overrides, **RRPA** clarification ranking, and zero-AI recalculation after client answers.
2. **VoiceTrace** *(English-Only Audio)*: Accepts `.wav`, `.mp3`, `.m4a`, `.mp4`, `.ogg`, `.webm`, and `.flac` (`≤ 10 MB`, `≤ 120s`) via Groq `whisper-large-v3-turbo` with pure-Python container validation, PCM silence rejection (`45a8e6c`), mandatory human transcript review, and segment-level UTF-16 audio playback alignment.
3. **BriefReady Recommend**: Context-aware optional scope additions scored deterministically with **ReRPA**, hard exclusion/duplicate filtering, and an explicit approval rail that keeps unapproved suggestions **outside** `PRS` and scope.
4. **What-If Lab** *(Zero AI)*: Simulates clarification answers deterministically using **Marginal Readiness Gain (MRG)**, non-additive multi-prerequisite **Dependency Unlock Count (DUC)**, and an exact bitmask / bounded DP **Smart Clarification Planner** with session scenario comparison and cross-module stale invalidation.
5. **ScopeGuard**: Reviews partial client updates or complete revisions using a 6-stage matcher with hard incompatibility guards, **Scope Change Exposure (SCE)**, unique-descendant **Dependency Blast Radius (DBR)**, `ΔPRS`, and non-destructive `V1 → V2 → V3` version restoration (only `/interpret` calls AI).

---

## What Makes BriefReady Different

- **Bounded AI, deterministic intelligence:** External LLMs (Google Gemini and Groq Cloud) handle language tasks — extraction, English speech-to-text, translation, optional recommendations, and update clause parsing. Python handles evidence offset checking, exclusion separation, scoring, prioritization, graph analysis, simulation, and change impact.
- **No fabricated certainty:** `missing` items never carry invented quotes, derived dates are labeled calculated/inferred, silent PCM WAV clips return `HTTP 422` instead of hallucinated text, and fallback providers are always disclosed via UI banners.
- **Zero-friction access:** Open https://brief-ready-sepia-six.vercel.app/ with no account, login wall, or database required. Includes English, Hindi, and Tamil UI/brief support and print-to-PDF A4 export.

---

## Architecture & Technology Stack

```text
Browser (no login, session memory, opt-in localStorage draft)
   │  HTTPS JSON (no API keys in browser)
   ▼
Vercel Static SPA  ·  React 19 + TypeScript (strict) + Vite + Tailwind CSS v4 + Framer Motion + React Flow
   │  Exact CORS origin allowlist
   ▼
Render Free Tier (--workers 1)  ·  FastAPI + Pydantic v2 + NetworkX 3.6.1 + httpx 0.28.1
   ├── Deterministic Engines (zero AI) : Resolve · Evidence · Audio Aligner · What-If · ScopeGuard
   └── 6-Task AI Gateway               : Google Gemini (gemini-3.5-flash-lite)
                                         → Groq Cloud (openai/gpt-oss-20b / whisper-large-v3-turbo)
                                         → Emergency Python rules (deterministic-rules-v1)
```

Read the full breakdown in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), exact formulas in [docs/ALGORITHMS.md](docs/ALGORITHMS.md), and all 19 endpoints in [docs/API_REFERENCE.md](docs/API_REFERENCE.md).

---

## Local Setup

**Prerequisites:** Python `3.11+` (deployed on `3.11.7`) and Node.js `20+`.

### Backend
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate   |   macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                # Optional: add GEMINI_API_KEY and/or GROQ_API_KEY
uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```
Without API keys, the app still runs cleanly in clearly labeled deterministic rule-based fallback mode.

### Frontend
```bash
cd frontend
npm ci
npm run dev
```
Open `http://localhost:5173`. Leave `VITE_API_BASE_URL` blank locally to use the Vite dev proxy.

### Environment Variables (Names Only — Never Commit Secrets)
- **Backend (`backend/.env`):** `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `ALLOWED_ORIGINS`, `TRUST_PROXY_HEADERS`, `VOICETRACE_ENABLED`, `GROQ_STT_API_KEY`, `GROQ_STT_MODEL`, `RECOMMEND_ENABLED`, `GROQ_RECOMMENDATION_API_KEY`, `GROQ_RECOMMENDATION_MODEL`, `GEMINI_TRANSLATION_API_KEY`, `GEMINI_TRANSLATION_MODEL`, `GEMINI_VERIFICATION_API_KEY`, `GEMINI_VERIFICATION_MODEL`, plus timeout/retry/rate-limit settings documented in `backend/.env.example` and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
- **Frontend (`frontend/.env`):** `VITE_API_BASE_URL` only. Never place AI credentials in `VITE_*` variables.

---

## Testing & Evaluation Summary

```bash
# Backend automated suite (no live AI quota consumed)
cd backend && python -m pytest -q

# Opt-in live provider smoke check (requires server keys)
RUN_LIVE_PROVIDER_TESTS=1 python -m pytest -m live -v

# Frontend checks, production build, and Playwright E2E
cd frontend && npm run typecheck && npm run lint && npm run build
npx playwright test --workers=2
```

- **Backend `pytest`:** `154 passed, 2 skipped, 1 warning` (`pip check` clean).
- **Playwright E2E (Chrome + Edge):** `56 passed` at `523984b` (includes navigation guards, accessibility, multilingual, security, and PDF flows).
- **Live VoiceTrace silence guard:** `HTTP 422` (`431 ms`) on pure digital silence (`45a8e6c`).
- **Human voice prototype evaluation (Stage 7C, `BLK-01: PARTIALLY VERIFIED`):** `15` recordings from `5` anonymized speakers across `.mp3`, `.ogg`, and `.mp4` — `15/15` original-format `HTTP 200`, `15/15` timestamp & UTF-16 checks, `6/6` E2E clips (`34/34` exact alignments, spoken prompt injection defeated), provisional `7.38%` raw / `1.73%` normalized WER, `0.60%` CER, and `73/75` (`97.33%`) critical fact preservation.

Full scope, exact test contexts, and disclaimers: [docs/EVALUATION.md](docs/EVALUATION.md).

---

## Project Structure

```text
BriefReady/
├── frontend/              # React 19 + TypeScript + Vite + Tailwind v4 + Playwright E2E
│   ├── public/            # favicon.svg brand mark
│   ├── src/               # Pages, components, workspace state, services, i18n, types
│   └── e2e/               # Dual-browser E2E, navigation guards, multilingual & a11y specs
├── backend/               # FastAPI + Pydantic v2 + NetworkX + pytest
│   ├── app/api/           # 19 REST endpoints under /api/v1
│   ├── app/intelligence/  # Resolve, exclusion, audio alignment, Recommend, What-If, ScopeGuard
│   ├── app/providers/     # AI Gateway, Gemini, Groq STT/LLM, deterministic fallback
│   ├── app/schemas/       # Strict Pydantic v2 contracts
│   ├── app/utils/         # UTF-16 evidence, audio container validation, WER, security
│   └── tests/             # Unit, security, injection, algorithm, API & eval fixtures
├── docs/                  # Consolidated technical documentation + original proposal PDF
│   ├── ARCHITECTURE.md
│   ├── ALGORITHMS.md
│   ├── API_REFERENCE.md
│   ├── DEPLOYMENT.md
│   ├── EVALUATION.md
│   ├── PRIVACY_AND_SECURITY.md
│   ├── BuildWithBold.pdf  # Original Round 1 proposal (preserved unchanged)
│   └── assets/            # 3 product screenshots used in this README
└── render.yaml            # Render Free Tier blueprint (--workers 1)
```

---

## Current Limitations

- **VoiceTrace human validation (`BLK-01: PARTIALLY VERIFIED`):** Reference transcripts were independently drafted pending final human review of 10 uncertain phrases, and physical desktop/mobile microphone hardware tests remain pending. Voice input is English-only.
- **Heuristic formulas:** `PRS`, `RRPA`, `ReRPA`, `MRG`, `SCE`, and matcher weights are transparent engineering heuristics — not trained ML models or delivery guarantees.
- **Session-only architecture:** No database, user accounts, or cryptographically signed client approvals (version history max 10 and What-If scenarios max 3 live in browser memory; `localStorage` drafts are opt-in).
- **Free-tier hosting & retention:** Render Free Tier sleeps when idle (`30–60s` natural wake-up observed). Google Gemini Free Tier may use inputs to improve models; do not submit confidential data.
- **Minor translation note:** One mixed-script Gemini glitch was observed once in a sample Tamil PDF export; review translated PDFs before client handoff. Manual screen-reader QA (`BLK-09`) remains pending.

## Future Roadmap (Planned, Not Yet Built)

- Complete human reference sign-off and physical desktop/mobile microphone testing (`BLK-01`).
- Optional encrypted persistence, team accounts, and authenticated client sign-offs.
- Issue tracker exports (Linear, Jira, GitHub Issues) and extensible domain rule packs.
- Hindi/Tamil speech recognition once accurately benchmarked, plus empirical weight calibration from consented project outcomes.

---

## Team Supreme Quads

- **Dhanuja V** — Team Leader / AI & NLP Developer
- **Anshif H** — Algorithm & Intelligence Developer
- **Jeevanraj S S** — Backend & API Developer
- **Gayathri P** — Frontend & UI/UX Developer

## Disclosure & Third-Party Attribution

- **AI-assisted development:** Portions of code, tests, and documentation were authored with AI coding assistance and verified through automated suites, live production testing, and team inspection.
- **Third-party design skills** (local only, not bundled in repo):
  - **UI/UX Pro Max** — Next Level Builder ([ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)), MIT License.
  - **Unslop** — Damir Sokolovsky ([heydamir/unslop](https://github.com/heydamir/unslop)), CC BY 4.0.
- *No software license has been assigned to the BriefReady repository itself yet pending team confirmation.*

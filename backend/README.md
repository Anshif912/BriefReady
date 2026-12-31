# BriefReady Backend (Stage 2 + Stage 3)

Python FastAPI backend implementing the validated contract (`1.1.0-stage3`) and the reliable multi-provider AI extraction engine:

**Fallback chain:** `Google Gemini (gemini-3.5-flash-lite)` → `Groq Cloud (openai/gpt-oss-20b)` → `Deterministic Python rule-based fallback`

## Quick Start

Requires Python 3.11+ with the packages in `requirements.txt` installed (already present in the local Python 3.11.7 environment).

```powershell
cd C:\BriefReady\backend
# Optional: copy .env.example to .env and add GEMINI_API_KEY / GROQ_API_KEY
# Backend starts cleanly and falls back to deterministic rules when keys are missing.
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Endpoints:
- `GET /api/v1/health` — service status and non-secret provider availability.
- `GET /api/v1/providers` — configured models, cooldown state, and documented free-tier metadata (no keys).
- `POST /api/v1/analyze` — validates input, runs multi-provider extraction + UTF-16 evidence verification, returns canonical `AnalysisResult`.

## Running Tests

Normal deterministic/mocked test suite (never consumes API quotas):

```powershell
cd C:\BriefReady\backend
python -m pytest
```

Opt-in live smoke tests (requires real API keys in `backend/.env` or shell environment):

```powershell
$env:RUN_LIVE_PROVIDER_TESTS = "1"
python -m pytest -m live
```

## Security & Privacy Notes

- Never commit `backend/.env` or expose `GEMINI_API_KEY` / `GROQ_API_KEY` to frontend code, logs, or error payloads.
- Raw client project requests and generated briefs are **never logged** and **never persisted** on disk or in a database.
- Gemini API Free Tier inputs may be reviewed/used by Google to improve products unless using a paid tier; Groq states inference inputs are transient by default unless retention features are enabled. Review provider consoles before sending confidential material.
- In-memory cooldowns, concurrency semaphores, and IP rate limits are designed for single-instance deployment (e.g., Render free/single dyno); they reset on restart and do not synchronize across multiple worker processes or replicas.

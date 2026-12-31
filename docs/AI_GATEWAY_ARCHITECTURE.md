# BriefReady — Task-Based AI Gateway Architecture

**Branch:** `develop/v2`  
**Implementation:** [ai_gateway.py](file:///C:/BriefReady/backend/app/providers/ai_gateway.py)  
**Note on Stage 6D.0 Prerequisite:** Stage 6D.0 was previously scoped as an architecture plan inside [INNOVATION_ARCHITECTURE_PLAN.md](INNOVATION_ARCHITECTURE_PLAN.md). During Stage 6D.1 prerequisite verification, the minimal executable `TaskGateway` was implemented directly in `backend/app/providers/ai_gateway.py` without breaking existing Stage 1–6C extraction or translation flows.

## 1. Design Principle

Separate **task capabilities** so audio transcription never gets forced through an LLM text interface, quotas and cooldowns remain observable and bounded, and **zero** multi-account rotation or frontend key exposure ever occurs.

```
FastAPI Routes (/api/v1/*)
  ├── POST /api/v1/analyze       ──► ProviderManager (Gemini → Groq → Deterministic Rules)
  ├── POST /api/v1/translate     ──► translation_service (Gemini Translation/Primary → Groq → Original)
  ├── POST /api/v1/transcribe    ──► TaskGateway.stt (Groq Whisper whisper-large-v3-turbo, EN only)
  ├── POST /api/v1/voicetrace/align ──► Deterministic Audio Evidence Alignment Engine (0 AI calls)
  └── POST /api/v1/resolve/recalculate ──► Deterministic BriefReady Resolve Engine (0 AI calls)
```

## 2. Safeguards

- **Feature isolation:** `VOICETRACE_ENABLED=true|false` gates `/api/v1/transcribe` (returns HTTP `503 VOICETRACE_DISABLED` when off) and hides voice UI controls gracefully.
- **Credential handling:** Pydantic `SecretStr` in [config.py](file:///C:/BriefReady/backend/app/config.py) with `secret_values()` redaction; `GROQ_STT_API_KEY` inherits `GROQ_API_KEY` when blank (no extra account required).
- **Single-instance reliability:** Shared `ProviderCooldownTracker`, per-task `asyncio.Semaphore` concurrency caps (`ai_max_concurrent_requests=4`, `stt_max_concurrent_requests=2`), bounded retries, `Retry-After` handling, and safe typed error responses.
- **Health & capability discovery:** `GET /api/v1/health` and `GET /api/v1/providers` expose non-secret `capabilities` metadata only.

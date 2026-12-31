# BriefReady — Task-Based AI Gateway Architecture

**Branch:** `develop/v2`  
**Implementation:** [ai_gateway.py](file:///C:/BriefReady/backend/app/providers/ai_gateway.py)  
**Note on Stage 6D.0 Prerequisite:** Stage 6D.0 was previously scoped as an architecture plan inside [INNOVATION_ARCHITECTURE_PLAN.md](INNOVATION_ARCHITECTURE_PLAN.md). During Stage 6D.1 prerequisite verification, the minimal executable `TaskGateway` was implemented directly in `backend/app/providers/ai_gateway.py` without breaking existing Stage 1–6C extraction or translation flows.

## 1. Design Principle

Separate **task capabilities** so audio transcription never gets forced through an LLM text interface, quotas and cooldowns remain observable and bounded, and **zero** multi-account rotation or frontend key exposure ever occurs.

```
FastAPI Routes (/api/v1/*)
  ├── POST /api/v1/analyze             ──► requirement_extraction (Gemini → Groq → Deterministic Rules)
  │                                        + semantic_evidence_verification (Layers A/C/D/E batched)
  ├── POST /api/v1/translate           ──► content_translation (Gemini → Groq → Localized Passthrough)
  ├── POST /api/v1/transcribe          ──► speech_to_text (dedicated GROQ_STT_API_KEY, Whisper, EN only)
  ├── POST /api/v1/voicetrace/align    ──► Deterministic Audio Evidence Alignment Engine (0 AI calls)
  ├── POST /api/v1/recommendations/generate ──► requirement_recommendation (dedicated GROQ_RECOMMENDATION_API_KEY → Gemini → domain rules)
  ├── POST /api/v1/recommendations/{preview-scope,apply-scope} ──► Deterministic ReRPA / Scope Simulation Engine (0 AI calls)
  ├── POST /api/v1/what-if/{simulate,plan,compare} ──► Deterministic MRG / DUC / Planner Engine (0 AI calls)
  ├── POST /api/v1/scopeguard/interpret ──► scope_change_interpretation (Gemini → Groq → deterministic parser; explicit trigger only)
  ├── POST /api/v1/scopeguard/{diff,preview,apply,compare,restore} ──► Deterministic SCE / DBR / Version Engine (0 AI calls)
  └── POST /api/v1/resolve/recalculate ──► Deterministic BriefReady Resolve Engine (0 AI calls)
```

## 2. Safeguards

- **Feature isolation:** `VOICETRACE_ENABLED=true|false` gates `/api/v1/transcribe` (returns HTTP `503 VOICETRACE_DISABLED` when off) and hides voice UI controls gracefully.
- **Credential handling:** Pydantic `SecretStr` in [config.py](file:///C:/BriefReady/backend/app/config.py) with `secret_values()` redaction; `GROQ_STT_API_KEY` inherits `GROQ_API_KEY` when blank (no extra account required).
- **Single-instance reliability:** Shared `ProviderCooldownTracker`, per-task `asyncio.Semaphore` concurrency caps (`ai_max_concurrent_requests=4`, `stt_max_concurrent_requests=2`), bounded retries, `Retry-After` handling, and safe typed error responses.
- **Health & capability discovery:** `GET /api/v1/health` and `GET /api/v1/providers` expose non-secret `capabilities` metadata only.

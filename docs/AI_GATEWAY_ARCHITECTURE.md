# BriefReady — Task-Based AI Gateway Architecture

**Branch:** `develop/v2`  
**Last Updated:** Stage 6E (December 31, 2026)  
**Implementation:** [ai_gateway.py](file:///C:/BriefReady/backend/app/providers/ai_gateway.py)  
**All Six Active Task Capabilities:** `requirement_extraction`, `content_translation`, `semantic_evidence_verification`, `speech_to_text`, `requirement_recommendation`, and `scope_change_interpretation` (explicit user trigger only).

## 1. Design Principle

Separate **task capabilities** so audio transcription never gets forced through an LLM text interface, quotas and cooldowns remain observable and bounded, and **zero** multi-account rotation or frontend key exposure ever occurs.

| # | Task ID | Route(s) | Primary → Secondary → Fallback | Credential Source |
|---|---|---|---|---|
| 1 | `requirement_extraction` | `POST /api/v1/analyze` | Gemini (`gemini-3.5-flash-lite`) → Groq (`openai/gpt-oss-20b`) → `deterministic_rules` | `GEMINI_API_KEY` / `GROQ_API_KEY` |
| 2 | `content_translation` | `POST /api/v1/translate` | Gemini (`GEMINI_TRANSLATION_*` or inherited) → Groq → localized passthrough | Dedicated optional / inherited |
| 3 | `semantic_evidence_verification` | Internally batched inside `/analyze` | Gemini (`GEMINI_VERIFICATION_*` or inherited) → conservative `unclear` | Dedicated optional / inherited |
| 4 | `speech_to_text` | `POST /api/v1/transcribe` | Groq Whisper (`whisper-large-v3-turbo`, EN only) → preserve local audio + manual text | Dedicated `GROQ_STT_API_KEY` (or inherited) |
| 5 | `requirement_recommendation` | `POST /api/v1/recommendations/generate` | Groq (`openai/gpt-oss-20b`) → Gemini → deterministic `_RULE_CATALOG` | Dedicated `GROQ_RECOMMENDATION_API_KEY` (or inherited) |
| 6 | `scope_change_interpretation` | `POST /api/v1/scopeguard/interpret` | Gemini → Groq → `scopeguard-rules-v1` (explicit user action only) | `GEMINI_API_KEY` / `GROQ_API_KEY` |

**Zero-AI Deterministic Endpoints:** `/resolve/recalculate`, `/voicetrace/align`, `/recommendations/{preview-scope,apply-scope}`, `/what-if/{simulate,plan,compare}`, `/scopeguard/{diff,preview,apply,compare,restore}` (dedicated `compute_rate_limiter`: `120 req/min`; AI routes: `12 req/min`).

## 2. Safeguards

- **Feature isolation:** `VOICETRACE_ENABLED=true|false` gates `/api/v1/transcribe` (returns HTTP `503 VOICETRACE_DISABLED` when off) and hides voice UI controls gracefully.
- **Credential handling:** Pydantic `SecretStr` in [config.py](file:///C:/BriefReady/backend/app/config.py) with `secret_values()` redaction; `GROQ_STT_API_KEY` inherits `GROQ_API_KEY` when blank (no extra account required).
- **Single-instance reliability:** Shared `ProviderCooldownTracker`, per-task `asyncio.Semaphore` concurrency caps (`ai_max_concurrent_requests=4`, `stt_max_concurrent_requests=2`), bounded retries, `Retry-After` handling, and safe typed error responses.
- **Health & capability discovery:** `GET /api/v1/health` and `GET /api/v1/providers` expose non-secret `capabilities` metadata only.

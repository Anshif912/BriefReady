# BriefReady — AI Model Capability Matrix

**Last Verified:** December 31, 2026 (`develop/v2`, Stage 6D.1)

| Task | Provider | Model ID | Verified Availability | Structured Output / Timestamps | Languages Verified | Known Limitations |
|---|---|---|---|---|---|---|
| **Requirement extraction (primary)** | Google Gemini | `gemini-3.5-flash-lite` | Live-verified (Stage 3–6D.1) | Native JSON MIME schema (`response_mime_type="application/json"`) | EN, HI (conservative `weak_lexical_match`), TA-EN | Free-tier inputs may be used by Google to improve products |
| **Requirement extraction (secondary)** | Groq Cloud | `openai/gpt-oss-20b` | Live-verified (Stage 5B–6) | JSON object mode (`reasoning_effort="low"`, `8192` tokens) | EN, TA-EN | Stricter RPM/TPM free-tier rate limits; occasional verbose output |
| **Emergency extraction fallback** | Local Python | `deterministic-rules-v1` | Unit + E2E verified | Canonical Pydantic schema | EN + basic HI/TA hints | Lower semantic coverage; always flagged degraded |
| **Brief translation** | Google Gemini → Groq | `gemini-3.5-flash-lite` (`GEMINI_TRANSLATION_MODEL` override optional) | Live-verified `ML-02→hi`, `ML-06→ta` | JSON schema preserving IDs/numbers/currencies | EN → HI, EN → TA | Status terms like `"To be confirmed"` kept conservative |
| **Speech-to-text (VoiceTrace)** | Groq Cloud | `whisper-large-v3-turbo` (`whisper-large-v3` also confirmed listed on account) | Live-verified via **dedicated `GROQ_STT_API_KEY`** on synthetic TTS WAV (`1,423 ms`, 3 segments) | `verbose_json` with **`segment`** timestamps only (no fabricated word timing) | **English (`en`) ONLY** | Real human Indian English accent validation **pending** (`BLK-01`) |
| **Semantic evidence verification (Layer D)** | Google Gemini | `gemini-3.5-flash-lite` (`GEMINI_VERIFICATION_MODEL` override optional) | Live-verified on `ML-02` HI (`PRS` `24 → 34`) | Single batched JSON verdict (`supported`/`contradicted`/`insufficient_evidence`) | EN, HI, TA, mixed | Falls back conservatively to `unclear` when unavailable |
| **Requirement recommendation (Phase D gated)** | Groq Cloud | `openai/gpt-oss-20b` (`GROQ_RECOMMENDATION_MODEL`) | Credential configured (`dedicated_task_credential`); Phase D awaiting Phase C gate | JSON object mode (planned) | EN / localized UI | Implementation gated behind Phase C |

*Note: All model identifiers are configurable via server-side environment variables only — never supplied by the browser.*

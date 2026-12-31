# Stage 6E — Live Provider Smoke Report

**Date:** December 31, 2026  
**Branch:** `develop/v2`  
**Environment:** Local FastAPI runtime using authorized `backend/.env` credentials (zero secret values printed or committed).  
**Quota Discipline:** Bounded representative smoke sample only — **no** stress/exhaustion loops run.

## 1. Live Smoke Results Across All 6 AI Gateway Tasks

| # | Task | Scenario / Input | Provider | Model | Credential Source | Fallback? | Latency | Outcome & Validation |
|---|---|---|---|---|---|---|---:|---|
| 1a | `requirement_extraction` | EN handmade furniture e-commerce (`300` products, COD, mobile excluded) | `gemini` | `gemini-3.5-flash-lite` | `dedicated_task_credential` (`GEMINI_API_KEY`) | **`false`** | **`7,625 ms`** | `13` reqs (`4` confirmed, `1` excluded), `PRS=37`, **`7/7` exact UTF-16 quotes**, domain `ecommerce` |
| 1b | `requirement_extraction` + `semantic_evidence_verification` | HI clinic booking (5 depts, no account, online consult excluded) | `gemini` | `gemini-3.5-flash-lite` | `dedicated` / `inherited` | **`false`** | **`10,688 ms`** | `8` reqs (`2` confirmed, `1` excluded), `PRS=26`, **`5/5` exact UTF-16 quotes**, **Layer D verdicts `["contradicted","supported","supported"]`**, domain `general_software` |
| 1c | `requirement_extraction` | TA-EN mixed college event + `₹100` + `😊` | `gemini` | `gemini-3.5-flash-lite` | `dedicated_task_credential` | **`false`** | **`4,655 ms`** | `10` reqs (`4` confirmed, `0` excluded), `PRS=38`, **`6/6` exact UTF-16 quotes**, domain `education_platform` |
| 2a | `content_translation` | EN → Hindi (`hi`) | `gemini` | `gemini-3.5-flash-lite` | `inherited_provider_credential` | **`false`** | **`3,436 ms`** | `5` reqs translated; uncertainty prefix **`"पुष्टि शेष"`** verified |
| 2b | `content_translation` | EN → Tamil (`ta`) | `gemini` | `gemini-3.5-flash-lite` | `inherited_provider_credential` | **`false`** | **`6,438 ms`** | `5` reqs translated; uncertainty prefix **`"உறுதிப்படுத்தப்பட வேண்டும்"`** verified |
| 4 | `speech_to_text` *(synthetic TTS WAV ONLY)* | `vt01_synthetic_tts.wav` (`18.084s`) | `groq` | `whisper-large-v3-turbo` | **`dedicated_task_credential`** (`GROQ_STT_API_KEY`) | **`false`** | **`2,000 ms`** | `granularity="segment"`, `3` segments, `215` chars. **Does NOT validate human Indian English speech (`BLK-01` pending).** |
| 5 | `requirement_recommendation` | Context-rich EN e-commerce | `groq` | `openai/gpt-oss-20b` | **`dedicated_task_credential`** (`GROQ_RECOMMENDATION_API_KEY`) | **`false`** | **`2,296 ms`** | **`6` validated candidates** (top: `"Implement a basic email order confirmation template"`) |
| 6 | `scope_change_interpretation` | Partial update (`mobile app mandatory` + `CSV export`) | **`gemini`** | **`gemini-3.5-flash-lite`** | `inherited_provider_credential` | **`false`** | **`2,311 ms`** | **`2` accurate clauses** — Stage 6E `ExtractedUpdateClause` normalizers **resolved the prior Stage 6D.4 Gemini fallback!** |

## 2. Important Scope & Honesty Notes
- **Total live extraction UTF-16 quotes:** **`18/18` exact verbatim matches** across EN, HI, and TA-EN.
- **No broad accuracy claim:** A bounded smoke sample confirms integration routing, schema validity, credential isolation, and UTF-16 integrity — **not** universal semantic accuracy across arbitrary prompts.
- **VoiceTrace human audio:** Only the existing synthetic TTS WAV fixture was run today; **`BLK-01` remains DEFERRED — HUMAN VALIDATION PENDING**.
- **Real failover observation:** Historical live Gemini→Groq failover was captured in Stage 6D.4 (`5,750 ms` on `/scopeguard/interpret`). Controlled failure-mode tests (429, 503, timeout, invalid JSON, network drop) are verified separately via mocked tests.

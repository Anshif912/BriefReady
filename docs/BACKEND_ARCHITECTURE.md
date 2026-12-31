# BriefReady — Backend Architecture (Stage 2 & Stage 3)

**Team:** Supreme Quads  
**Schema Version:** `1.1.0-stage3`  
**Stack:** Python 3.11+, FastAPI 0.115+, Pydantic v2 (`2.9.2`), `pydantic-settings 2.5.2`, `google-genai 1.56.0`, `groq 1.7.0`, `httpx 0.28.1`, Pytest `8.3.3`

## 1. Verified Provider & Model Decisions

Verified on December 31, 2026 against official provider documentation (`ai.google.dev` and `console.groq.com`):

| Role | Provider | Python SDK | Default Model ID | Context Window | Max Output | Structured Output | Free Tier Notes |
|---|---|---|---|---:|---:|---|---|
| Primary | Google Gemini API | `google-genai` (`1.56.0`, `client.aio`) | `gemini-3.5-flash-lite` | ~1,048,576 tokens | 65,536 tokens | Native JSON Schema (`response_mime_type="application/json"`, `response_json_schema`) | Available via Google AI Studio free tier; `gemini-2.5-flash` is deprecated and routes to `gemini-3.5-flash-lite`. Limits vary per project (check AI Studio dashboard). |
| Secondary | Groq Cloud API | `groq` (`1.7.0`, `AsyncGroq`) | `openai/gpt-oss-20b` | 131,072 tokens | 65,536 tokens | Strict JSON Schema (`response_format={"type": "json_schema", "strict": True}`) requiring `additionalProperties: false` and all properties listed in `required` | Free plan baselines cited in docs (~30 RPM, 1,000 RPD, 8K TPM, 200K TPD); actual org caps live in Groq Console. |
| Emergency Fallback | Deterministic Python | Standard library (`re`, `unicodedata`) | `deterministic-rules-v1` | Bounded by `MAX_REQUEST_CHARS` (`12,000`) | Deterministic | Always valid canonical schema | Zero external quota, zero GPU/Ollama, cloud-compatible. Explicitly labelled `rule_based`. |

### Official Documentation References
- Gemini Models & Deprecations: https://ai.google.dev/gemini-api/docs/models
- Gemini Structured Outputs: https://ai.google.dev/gemini-api/docs/structured-output
- Gemini Rate Limits & Pricing/Data Use: https://ai.google.dev/gemini-api/docs/rate-limits and https://ai.google.dev/gemini-api/docs/pricing
- Groq Models (`openai/gpt-oss-20b`): https://console.groq.com/docs/models
- Groq Structured Outputs (Strict Mode): https://console.groq.com/docs/structured-outputs
- Groq Rate Limits & Data Privacy: https://console.groq.com/docs/rate-limits and https://console.groq.com/docs/your-data

### Data-Handling & Privacy Caveats
- **Gemini Free Tier:** Google documentation states data submitted on the free tier may be reviewed and used to improve Google products and machine learning models. BriefReady **does not claim zero retention** for Gemini Free Tier.
- **Groq Default Inference:** Groq documentation states customer prompt inputs and outputs are not retained by default for standard inference (only usage metadata), unless organization retention features are enabled.
- **BriefReady Backend:** Raw client requests and generated briefs are never written to logs, files, or databases.

## 2. Layered Pipeline

```text
POST /api/v1/analyze
  │
  ├─► 1. Input Validation & Security (Pydantic, length bounds, IP sliding-window rate limit, control-char check)
  │
  ├─► 2. ProviderManager (total deadline + concurrency semaphore + in-memory cooldowns)
  │       ├── GeminiProvider (async, native JSON schema, <=1 retry w/ exponential backoff + jitter on transient errors)
  │       │     ├── On SAFETY_BLOCKED → DO NOT forward blocked text to Groq!
  │       │     ├── On QUOTA_EXHAUSTED → activate cooldown, move to Groq
  │       │     ├── On AUTH_ERROR / INVALID_MODEL → no retry, activate cooldown, move to Groq
  │       │     └── On MALFORMED_JSON / INVALID_SCHEMA → at most 1 bounded corrective attempt within deadline
  │       ├── GroqProvider (async, strict JSON schema, same bounded retry & validation rules)
  │       └── RuleBasedProvider (always available when AI_FALLBACK_ENABLED=true)
  │
  ├─► 3. Canonical Pydantic Validation (rejects fabricated fields, unknown enums, extra keys)
  │
  ├─► 4. Unicode-Safe Evidence Verification (app/utils/evidence.py)
  │       ├── Locate exact verbatim substring in unchanged rawText
  │       ├── Resolve repeated quotations via optional context or lexical window scoring
  │       ├── Convert Python code-point indices → JavaScript UTF-16 code units
  │       ├── Check basic semantic lexical grounding (flag unsupported claims)
  │       └── Missing requirements MUST have evidence=[]
  │
  └─► 5. Honest Canonical Assembly (app/services/analysis_service.py)
          ├── Assign stable IDs (R-01.., EV-01.., DEP-01.., Q-01..)
          ├── Build confirmed-only ProjectBrief ("To be confirmed" for unresolved fields)
          ├── Set readiness.score = None (status="pending_stage4") & rrpaScorePlaceholder = None
          └── Return AnalysisResult + non-sensitive AnalysisMetadata
```

## 3. Typed Provider Errors

Every provider failure maps to a typed `ProviderErrorCode` with a **safe user-facing message** — raw SDK tracebacks, HTTP headers, or key material are never surfaced:

`missing_credentials`, `auth_error`, `invalid_model`, `rate_limited`, `quota_exhausted`, `timeout`, `network_error`, `service_unavailable`, `malformed_json`, `invalid_schema`, `safety_blocked`, `cooldown_active`, `budget_exhausted`, `unknown_error`.

## 4. Known Single-Instance Limitations

1. **In-memory state:** Provider cooldowns, concurrency semaphore (`asyncio.Semaphore`), and IP rate-limit buckets live in process memory. They reset on server restart and are not shared across multiple Gunicorn/Uvicorn workers or Render replicas.
2. **No database or authentication:** Intentional for hackathon Stage 3 (judge access without login, zero server-side client text persistence).
3. **Rule-based fallback limits:** Regex/clause extraction cannot rival LLM semantic comprehension for nuanced paraphrases, indirect contradictions, or multi-sentence cross-references. Results are always marked `mode="rule_based"` with explicit limitations.
4. **Deferred deterministic intelligence (Stage 4):** Final Project Readiness Score formula, RRPA numerical weights, authoritative DAG critical-path scoring, and adaptive answer-driven recalculation are **explicitly marked pending** on live custom analyses (never faked).

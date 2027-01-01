# BriefReady V2 — System Architecture

BriefReady V2 separates probabilistic AI language tasks from deterministic requirement engineering. Every module shares one canonical Pydantic v2 state contract (`AnalysisResult`, `schemaVersion: "1.2.0-stage4"`).

## 1. Three-Layer Production Topology

```text
Layer 1: Vercel Static SPA (frontend/)
  React 19 · TypeScript (strict) · Vite · Tailwind CSS v4 · Framer Motion · React Flow
  • State-aware WorkspaceRouteGuard outside <Suspense> (zero empty-screen flashes)
  • Browser-only persistence: in-memory session state, max 10 ScopeGuard snapshots,
    max 3 What-If scenarios, opt-in localStorage draft saving
        │
        │ HTTPS JSON / multipart (exact CORS allowlist; zero API keys in browser)
        ▼
Layer 2: Render Free Tier Web Service (backend/, --workers 1)
  FastAPI · Pydantic v2 · NetworkX 3.6.1 · httpx 0.28.1
  • Rate limiting: 12 req/min AI routes · 120 req/min deterministic zero-AI routes
  • Security: exact CORS, nosniff, DENY, no-referrer, no-store, pure-Python audio parser
  • Stateless: no database, no server authentication, no raw audio or request logging
        ├── Deterministic Engines (zero external API calls)
        │     Resolve (PRS, RRPA, DAG, domain rules, adaptive clarify)
        │     Evidence verification & exclusion separation
        │     Audio segment alignment & PCM WAV silence guard
        │     Recommend ReRPA & hard exclusion/dedup validation
        │     What-If Lab (MRG, union DUC, Smart Clarification Planner)
        │     ScopeGuard (6-stage matcher, SCE, DBR, ΔPRS, version diff/restore)
        └── 6-Task AI Gateway (bounded retries + jitter, 60s per-bucket cooldowns)
              │
              ▼
Layer 3: External Models + Emergency Local Fallback
  • Google Gemini (google-genai 1.56.0): gemini-3.5-flash-lite
  • Groq Cloud (groq 1.7.0): openai/gpt-oss-20b · whisper-large-v3-turbo (EN-only STT)
  • Emergency Fallback: deterministic-rules-v1 / _RULE_CATALOG / scopeguard-rules-v1
```

## 2. Six-Task AI Gateway & Verified Routing Matrix

All model identifiers are server-side environment variables only; browsers cannot choose models or bypass safety checks.

| Task | Primary | Secondary | Emergency Fallback | Credential Bucket |
|---|---|---|---|---|
| **Requirement extraction** | Gemini `gemini-3.5-flash-lite` | Groq `openai/gpt-oss-20b` | `deterministic-rules-v1` | Dedicated `GEMINI_API_KEY` / `GROQ_API_KEY` |
| **Speech-to-text (VoiceTrace)** | Groq `whisper-large-v3-turbo` (`en` only) | — | Explicit `HTTP 422/503` (never fabricated) | Dedicated `GROQ_STT_API_KEY` |
| **Recommendations** | Groq `openai/gpt-oss-20b` | Gemini `gemini-3.5-flash-lite` | Deterministic `_RULE_CATALOG` | Dedicated `GROQ_RECOMMENDATION_API_KEY` |
| **Brief translation (`en`/`hi`/`ta`)** | Gemini `gemini-3.5-flash-lite` | Groq `openai/gpt-oss-20b` | Preserved English + notice | Inherited / optional override |
| **Semantic evidence verifier (Layer D)** | Gemini `gemini-3.5-flash-lite` | — | Conservative `unclear` fallback | Inherited / optional override |
| **ScopeGuard `/interpret`** | Gemini `gemini-3.5-flash-lite` | Groq `openai/gpt-oss-20b` | `scopeguard-rules-v1` | Inherited / optional override |

- **Quota-aware resilience:** Transient errors (`429`, `502–504`, timeout) use bounded retries with jitter before activating a 60-second in-memory cooldown for that specific credential bucket.
- **Safety isolation:** Content blocked by provider safety filters is never forwarded to a secondary provider.
- **Transparency:** Every response attaches provider, model, latency, and `fallbackUsed` metadata displayed directly in the UI.

## 3. Five Connected Modules & Cross-Module Invariants

| Module | Source Entry Points | Key Guarantee |
|---|---|---|
| **Resolve** | `backend/app/intelligence/readiness.py`, `rrpa.py`, `dependency_graph.py`, `domain_rules.py`, `exclusion.py` | Frozen Round 1 `PRS` & `RRPA` formulas; critical blockers override readiness label |
| **VoiceTrace** | `backend/app/providers/stt_provider.py`, `utils/audio_validation.py`, `intelligence/audio_evidence_alignment.py` | Mandatory human transcript review before extraction; immutable machine transcript; segment-only timing |
| **Recommend** | `backend/app/intelligence/recommendations.py` | Accepting a suggestion **never** alters `PRS` or scope until explicit human approval checkboxes commit a revision |
| **What-If Lab** | `backend/app/intelligence/what_if.py` | Pure simulation (zero AI, zero mutation); saved scenarios automatically become **stale** when ScopeGuard commits a new revision |
| **ScopeGuard** | `backend/app/intelligence/scopeguard.py` | Partial mode (default) preserves unmentioned items; restoring `V1` appends `V3` non-destructively |

## 4. Provider-Independent Validation Pipeline

After any LLM extraction (Gemini, Groq, or rules), shared deterministic post-processing enforces:
1. **UTF-16 verbatim offset grounding:** Unverified quotes are downgraded rather than fabricated; `missing` requirements carry zero fake quotes.
2. **Qualitative ambiguity guard:** Flags vague descriptors (`simple`, `modern`, `fast`, `ASAP`, `user-friendly`) while keeping explicit functional capabilities intact.
3. **Conditional configuration splitting:** Separates confirmed conditional capabilities (e.g., conditional COD) from unresolved parameter lists (e.g., eligible postal codes).
4. **Domain isolation:** 7 domain checklists (`ecommerce`, `booking`, `clinic/hospital`, `saas`, `mobile`, `edtech`, `content`) + generic fallback.
5. **Exclusion separation (`exclusion.py`):** Distinguishes scope membership (`active`, `conditional_active`, `excluded`, `optional_unapproved`, `future_phase`, `unresolved_membership`) from evidence certainty (`confirmed`, `unclear`, `missing`).
6. **Multilingual cross-script verification:** Layers C–E prevent false confirmations on Devanagari/Tamil requests while UI strings switch locally with zero AI calls.

## 5. Key Repository Locations
- **Backend orchestrator & gateway:** `backend/app/services/`, `backend/app/providers/ai_gateway.py`
- **Frontend state & guards:** `frontend/src/state/`, `frontend/src/components/`
- **Multilingual dictionaries:** `frontend/src/i18n/`
- **Prompt isolation envelope:** `backend/app/prompts/`

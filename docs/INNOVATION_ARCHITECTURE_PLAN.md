# BriefReady Version 2.0 — Task-Based AI Gateway & Innovation Architecture Plan

**Branch:** `develop/v2`  
**Status:** **All five BriefReady v2.0 intelligence components (`Resolve`, `VoiceTrace`, `Recommend`, `What-If Lab`, `ScopeGuard`) are implemented and integrated on `develop/v2`.** Protected `v1.0.0` (`main` at `ae1b082`) remains unchanged until explicit production release approval. **Note:** Real human English voice evaluation (`BLK-01`) is **deferred — human validation pending**.

## 1. Task-Based AI Gateway Configuration Plan

To keep latency, free-tier quotas, and model capabilities cleanly decoupled without account rotation or frontend key exposure, future v2.0 backend services route through a central `TaskGateway` configuration layer:

| Task | Primary Provider / Env Vars | Fallback Strategy | Model Verification Notes |
|---|---|---|---|
| **Requirement extraction** | `GEMINI_API_KEY` / `GEMINI_MODEL` (`gemini-3.5-flash-lite`) | `GROQ_API_KEY` / `GROQ_MODEL` (`openai/gpt-oss-20b`) → `deterministic_rules` | Live-verified in Stage 3–6B (`reasoning_effort="low"`, `8192` tokens). |
| **Multilingual translation** | `GEMINI_TRANSLATION_API_KEY` / `GEMINI_TRANSLATION_MODEL` *(falls back to `GEMINI_API_KEY` / `GEMINI_MODEL` if unset)* | `GROQ_API_KEY` / `GROQ_MODEL` → untranslated original + explicit fallback notice | Native structured JSON schema preserves numbers, dates, currencies, exclusions, and uncertainty. |
| **Speech-to-text (VoiceTrace)** | `GROQ_STT_API_KEY` / `GROQ_STT_MODEL` (`whisper-large-v3-turbo`, live-verified on synthetic TTS WAV only) | Preserve local audio + manual transcript / typed request input *(no browser Web Speech API fallback implemented)* | **English (`en`) speech only**; returns segment-level timestamps (`verbose_json`). Human Indian English accent validation pending (`BLK-01`). |
| **Semantic evidence verification** | `GEMINI_VERIFICATION_API_KEY` / `GEMINI_VERIFICATION_MODEL` *(falls back to `GEMINI_API_KEY` / `GEMINI_MODEL`)* | Conservative `unclear` retention for human review | Single batched cross-script JSON verdict (`Layer D`); live-verified on `ML-02` Hindi. |
| **Requirement recommendation** | `GROQ_RECOMMENDATION_API_KEY` / `GROQ_RECOMMENDATION_MODEL` *(falls back to `GROQ_MODEL` → `GEMINI_MODEL`)* | Curated deterministic domain checklist | Strict separation: suggestions NEVER enter confirmed scope without explicit human approval. |
| **Scope change interpretation (ScopeGuard)** | Reuse `GEMINI_API_KEY` / `GEMINI_MODEL` (low-temp structured diff) | Deterministic token/ID diff | Server-side dependency impact & PRS delta computed strictly by Resolve. |

**Security & Quota Rules:**
- Zero provider credentials in frontend code or `VITE_*` variables.
- Distinct optional `*_API_KEY` env vars allow authorized **task-specific** quota separation (e.g., separate service credentials), **never** multi-account rotation for quota circumvention.
- Single-worker in-memory cooldowns and per-task rate limits remain transparent and cloud-compatible.

---

## 2. Four Signature Innovations (Design for Stages 6D+)

### Innovation 1: VoiceTrace (English Voice → Timestamped Requirement Evidence) — **Implemented in Stage 6D.1 (`develop/v2`; Human Voice Validation Pending)**
- **Updated scope:** English speech recognition **only** (HI/TA/mixed remain text-only; real human Indian English accent accuracy is **not yet validated** — `BLK-01` pending).
- **Implemented:** `POST /api/v1/transcribe` (`whisper-large-v3-turbo`), `POST /api/v1/voicetrace/align` (deterministic interval + `SequenceMatcher` revision engine), `MediaRecorder` + drag-and-drop upload, mandatory transcript review, segment-level playback, PDF provenance section. See [VOICETRACE_ARCHITECTURE.md](VOICETRACE_ARCHITECTURE.md).
- **Privacy:** Explicit consent notice before sending audio to Groq Cloud Whisper; session-only in-memory Blobs; one-click **Delete recording**.

### Innovation 2: Recommend (Context-Aware Suggestions with Explicit Human Approval) — **Implemented in Stage 6D.2 (`develop/v2`)**
- **Implemented:** `POST /api/v1/recommendations/{generate,preview-scope,apply-scope}` routed through dedicated `GROQ_RECOMMENDATION_API_KEY` (`openai/gpt-oss-20b`, `reasoning_effort="low"`) → Gemini fallback → deterministic domain `_RULE_CATALOG`.
- **Explainable ranking (`ReRPA`):** `100 × (0.30V + 0.25F + 0.20R + 0.15D + 0.10(1 − E))` computed strictly on the backend after hard validation (exclusions, semantic duplicates, nonexistent IDs, prompt injection, unsupported guarantees, rejected titles, diversity).
- **Human-controlled lifecycle:** `pending` | `accepted` (PRS unchanged) | `deferred` | `rejected` | `approved_for_scope` (`R-ADD-xx`, explicit approval gate + `409` optimistic revision lock + idempotency) | `withdrawn` (protects original `R-xx`). See [RECOMMEND_ARCHITECTURE.md](RECOMMEND_ARCHITECTURE.md).

### Innovation 3: What-If Lab (Deterministic Readiness Simulation & Planning) — **Implemented in Stage 6D.3 (`develop/v2`)**
- **Implemented:** `POST /api/v1/what-if/{simulate,plan,compare}` with **zero external AI calls** and pure deep-copy simulation against frozen Slide 6 formulas (`PRS` with `s_i ∈ {1,0}`, `RRPA = 0.4C + 0.35D + 0.25R`, `A → B` means `B` depends on `A`).
- **Metrics:** Exact **Marginal Readiness Gain (`MRG_i = 100 × w_i × (1 − s_i) / W`)** and **Dependency Unlock Count (`DUC(S)`)** using authoritative unresolved prerequisites only.
- **Smart Clarification Planner:** Exact rational ceiling (`Fraction`), `minimum_questions` & `blocker_first` (policy-guided) modes, exact bitmask branch-and-bound (`pool ≤ 12` evaluating true union `DUC(S)`), bounded DP (`12 < pool ≤ 18`, `G ≤ 250`, `25,000` states / `0.50 s` — approximate `DUC` tie-breaking), and honest `greedy_heuristic` fallback.
- **Safety & comparison:** Session-memory-only scenarios (max 3), automatic `scopeRevisionId` bump on real clarification recalc for stale detection, hypothetical `SIM-ADD-xx` recommendation previews, zero mutation of canonical brief or audio evidence. See [WHAT_IF_LAB_ARCHITECTURE.md](WHAT_IF_LAB_ARCHITECTURE.md).

### Innovation 4: ScopeGuard (Versioned Snapshots & Downstream Change Impact) — **Implemented in Stage 6D.4 (`develop/v2`)**
- **Implemented:** `POST /api/v1/scopeguard/{interpret,diff,preview,apply,compare,restore}`. Only `/interpret` invokes AI (explicit user action; `Gemini → Groq → deterministic parser`); all diff, preview, apply, compare, and restore calls use **zero external AI calls**.
- **Modes & matching:** Explicit `partial_update` (safe default — omission ≠ removal) vs `complete_revision` (omission → `potentially_removed`). Deterministic 6-stage matcher (`M = 0.35T + 0.25L + 0.20C + 0.20A`) with hard incompatibility overrides (`dev budget` vs `reg fee`, `customer` vs `admin auth`, `native mobile app` vs `responsive web`).
- **Metrics & versioning:** Exact `SCE` (`100 × SUM(w*_i × c_i) / SUM(w*_i)`), `DBR` (`|D \ C|` computed independently on baseline & proposed authoritative graphs then unioned), and `ΔPRS`. Immutable **session-memory snapshots** (max `10` — *not authenticated or cryptographically signed server records*), non-destructive restore (`V1→V2→V3→Restore V1 as V4`), audio-deletion preservation, and automatic What-If stale marking. See [SCOPEGUARD_ARCHITECTURE.md](SCOPEGUARD_ARCHITECTURE.md).

## 3. Shared Data-Contract Readiness (Prepared in Stage 6C)
- `RequirementOrigin` (`source`, `domain_rule`, `ai_gap`, `user_edit`) is cleanly extensible to `audio_transcript` and `ai_recommendation`.
- `BriefListItem` distinguishes `isConfirmed`, `isClarified`, `isUserEdited`, and `excludedScope`.
- `TranslationLayer` (`POST /api/v1/translate`) keeps translated strings strictly separate from canonical `AnalysisResult` fields — guaranteeing every future innovation operates solely on immutable canonical IDs and exact UTF-16 source evidence.

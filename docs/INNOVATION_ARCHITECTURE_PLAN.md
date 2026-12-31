# BriefReady Version 2.0 — Task-Based AI Gateway & Innovation Architecture Plan

**Branch:** `develop/v2`  
**Status:** **Architecture plan ONLY — do NOT implement VoiceTrace, Recommend, What-If Lab, or ScopeGuard in Stage 6C.**

## 1. Task-Based AI Gateway Configuration Plan

To keep latency, free-tier quotas, and model capabilities cleanly decoupled without account rotation or frontend key exposure, future v2.0 backend services route through a central `TaskGateway` configuration layer:

| Task | Primary Provider / Env Vars | Fallback Strategy | Model Verification Notes |
|---|---|---|---|
| **Requirement extraction** | `GEMINI_API_KEY` / `GEMINI_MODEL` (`gemini-3.5-flash-lite`) | `GROQ_API_KEY` / `GROQ_MODEL` (`openai/gpt-oss-20b`) → `deterministic_rules` | Live-verified in Stage 3–6B (`reasoning_effort="low"`, `8192` tokens). |
| **Multilingual translation** | `GEMINI_TRANSLATION_API_KEY` / `GEMINI_TRANSLATION_MODEL` *(falls back to `GEMINI_API_KEY` / `GEMINI_MODEL` if unset)* | `GROQ_API_KEY` / `GROQ_MODEL` → untranslated original + explicit fallback notice | Native structured JSON schema preserves numbers, dates, currencies, exclusions, and uncertainty. |
| **Speech-to-text (VoiceTrace)** | `GROQ_STT_API_KEY` / `GROQ_STT_MODEL` *(e.g. `whisper-large-v3-turbo` — verify live before Stage 6D)* | Browser Web Speech API preview / manual transcript upload | Whisper supports EN/HI/TA; returns segment-level timestamps for audio evidence. |
| **Requirement recommendation** | `GROQ_RECOMMENDATION_API_KEY` / `GROQ_RECOMMENDATION_MODEL` *(falls back to `GROQ_MODEL` → `GEMINI_MODEL`)* | Curated deterministic domain checklist | Strict separation: suggestions NEVER enter confirmed scope without explicit human approval. |
| **Scope change interpretation (ScopeGuard)** | Reuse `GEMINI_API_KEY` / `GEMINI_MODEL` (low-temp structured diff) | Deterministic token/ID diff | Server-side dependency impact & PRS delta computed strictly by Resolve. |

**Security & Quota Rules:**
- Zero provider credentials in frontend code or `VITE_*` variables.
- Distinct optional `*_API_KEY` env vars allow authorized **task-specific** quota separation (e.g., separate service credentials), **never** multi-account rotation for quota circumvention.
- Single-worker in-memory cooldowns and per-task rate limits remain transparent and cloud-compatible.

---

## 2. Four Signature Innovations (Design for Stages 6D+)

### Innovation 1: VoiceTrace (Multilingual Voice → Timestamped Requirement Evidence)
- **User flow:** Record client discovery call / voice note via browser `MediaRecorder` (WebM/MP4/WAV size-capped, e.g., ≤ 10 MB / 5 min) OR upload existing audio → transcribe via backend `POST /api/v1/voicetrace/transcribe` → reviewer edits transcript before extraction → extract requirements linked to **both** UTF-16 transcript offsets **and** audio `[startMs, endMs]` timestamps.
- **Provenance extension:** Add optional `audioEvidence: { segmentId, startMs, endMs, transcriptExcerpt, provenance: 'audio_transcript' }` on `Requirement` (audio blobs stay ephemeral in memory, never persisted on server; one-click clear/delete in browser).
- **Privacy:** Explicit consent notice before sending audio to external STT providers; warn against confidential recordings.

### Innovation 2: Recommend (Context-Aware Suggestions with Explicit Human Approval)
- **User flow:** Given current domain, confirmed scope, and missing gaps, `POST /api/v1/recommend` proposes up to 5–8 context-aware, non-duplicative suggestions (e.g., allergen note, GST invoice, backup policy, accessibility WCAG check) — never duplicating excluded scope!
- **Explainable ranking:** Deterministic score combining domain relevance, risk-avoidance impact, and implementation effort tier (`low`/`medium`/`high`).
- **States:** `pending` | `accepted` (moves to `source`/clarified scope **only after explicit click + review**) | `rejected` | `deferred`.
- **Excluded-scope protection:** Hard server filter checks `excludedScope` keywords/topics so rejected/excluded items (e.g., mobile app excluded in Phase 1) are never re-suggested as required deliverables.
- **Provenance:** `origin="ai_recommendation"` with `approvalActor="reviewer_local"` (explicitly non-authenticated).

### Innovation 3: What-If Lab (Deterministic Readiness Simulation & Planning)
- **Core idea:** **Zero external AI calls** — pure local/backend simulation over the exact frozen Slide 6 formulas!
- **Metrics:**
  - **Marginal Readiness Gain (MRG):** `ΔPRS_i = round(100 × w_i / SUM(w), 1)` if unresolved item `i` is resolved cleanly.
  - **Dependency Unlock Count:** How many blocked downstream items become unblocked if prerequisite `i` resolves.
  - **Target-Readiness Clarification Plan:** Greedy knapsack / priority-ordered smallest subset of questions needed to lift PRS from current value to target (e.g., `70%` or `85%`) while clearing all critical blockers.
- **Safety:** Simulation runs against a deep-copied state (`isSimulation=true`) — **never** mutates actual project scope, saved drafts, or `rawText`.

### Innovation 4: ScopeGuard (Versioned Snapshots & Downstream Change Impact)
- **User flow:** Save named immutable client-side snapshots (`v1`, `v2`, ... inside opt-in browser storage / JSON export) → paste revised client request or add new message → `POST /api/v1/scopeguard/diff` matches requirements using stable IDs + lexical similarity + topic keys.
- **Outputs:**
  - **Added / Removed / Modified / Unchanged** requirement diff with side-by-side quote evidence.
  - **Conflict detection:** Flags newly contradicted commitments (e.g., `v1` `"guest checkout only"` vs `v2` `"mandatory account signup"`).
  - **Downstream blast radius:** NetworkX traversal listing every dependent deliverable/timeline impacted + exact **`ΔPRS`** and newly triggered critical blockers.
- **Human gate:** Reviewer explicitly approves or rejects each proposed scope change before creating the next canonical snapshot.

## 3. Shared Data-Contract Readiness (Prepared in Stage 6C)
- `RequirementOrigin` (`source`, `domain_rule`, `ai_gap`, `user_edit`) is cleanly extensible to `audio_transcript` and `ai_recommendation`.
- `BriefListItem` distinguishes `isConfirmed`, `isClarified`, `isUserEdited`, and `excludedScope`.
- `TranslationLayer` (`POST /api/v1/translate`) keeps translated strings strictly separate from canonical `AnalysisResult` fields — guaranteeing every future innovation operates solely on immutable canonical IDs and exact UTF-16 source evidence.

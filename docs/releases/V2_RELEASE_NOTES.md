# BriefReady v2.0 — Draft Release Notes

**Status:** Draft Release Candidate on `develop/v2` *(NOT yet merged to `main`; `v1.0.0` remains live and protected at `ae1b082`)*  
**Team:** Supreme Quads · **Date:** December 31, 2026

## Highlights Since `v1.0.0`

1. **Multilingual UI & Cross-Script Verification (`EN` / `HI` / `TA`)**
   - Independent interface language (`en`, `hi`, `ta`), brief translation (`POST /api/v1/translate`), and verbatim source language preservation.
   - Localized uncertainty labels (`"To be confirmed"` / `"पुष्टि शेष"` / `"உறுதிப்படுத்தப்பட வேண்டும்"`).
   - Layers C/D/E cross-script semantic evidence verification (`gemini-3.5-flash-lite` batched verdict) plus Noto Sans Devanagari/Tamil print typography.
2. **VoiceTrace — English Voice Input & Audio Evidence Alignment**
   - Record (`MediaRecorder` + `AnalyserNode` meter) or upload English audio (WAV, MP3, M4A, MP4, WebM, OGG, FLAC; `≤ 10 MB`, `≤ 120s`).
   - Mandatory immutable-vs-editable transcript review with explicit local consent and one-click audio deletion.
   - Deterministic `POST /api/v1/voicetrace/align` maps verbatim quotes to genuine Groq Whisper `segment` timestamps.
   - **Disclosure:** English speech recognition **only**. Real human Indian English accent validation (`BLK-01`) is **pending**.
3. **BriefReady Recommend (`ReRPA` + Explicit Scope Approval)**
   - Optional context-aware suggestions generated via dedicated `GROQ_RECOMMENDATION_API_KEY` (`openai/gpt-oss-20b`), hard-filtered against exclusions, duplicates, and prompt injection.
   - Accept/defer/reject never changes PRS or confirmed scope; scope mutation requires explicit approval checkbox and optimistic revision lock (`HTTP 409`).
4. **What-If Lab (`MRG`, `DUC`, Smart Clarification Planner)**
   - Pure zero-AI simulation of hypothetical confirmations and `SIM-ADD-xx` recommendation denominator impact.
   - Exact rational ceiling (`Fraction`), exact bitmask branch-and-bound (`pool ≤ 12`), bounded DP (`12 < pool ≤ 18`), and honest `greedy_heuristic` fallback.
   - Session-memory-only scenarios (max 3) with automatic stale detection when real scope revisions change.
5. **ScopeGuard (Versioned Change Intelligence & Blast Radius)**
   - `partial_update` (safe default: omission ≠ removal) vs `complete_revision` (omission → `potentially_removed`).
   - Deterministic 6-stage matcher with hard incompatibility guards, `SCE`, independent-graph `DBR`, `ΔPRS`, duplicate-clause collision blocking, retained-contradiction `unclear` enforcement, immutable session snapshots (max 10), and non-destructive restore (`V1→V2→V3→Restore V1 as V4`).
6. **Stage 6E Hardening & Fixes**
   - `ExtractedUpdateClause` synonym normalizers eliminated the Stage 6D.4 Gemini fallback on `/scopeguard/interpret` (`2,311 ms`, `isFallback: false`).
   - `compute_dbr()` traverses baseline and proposed graphs independently before unioning descendants (zero cross-version phantom paths).
   - Retained simultaneous contradictions are forced to `status = "unclear"` and never enter confirmed implementation scope.
   - WebM validation rejects invalid EBML `DocType` and zero `TimestampScale`; STT enforces `max(container_duration, provider_duration)`.
   - `ScopeGuardPage` prevents deleted-audio resurrection across BOTH target snapshot and current analysis on restore, and warns explicitly when active revision is ahead of the last ScopeGuard commit.

## Known Limitations & Pending Validations
- **`BLK-01` (Deferred):** Real human English recordings (`VT-01`–`VT-12`) & physical mobile microphone check scheduled for Jan 1, 2027.
- **`BLK-07` (Pending):** Genuine idle Render Free Tier cold start not yet timed.
- **`BLK-08` (Manual):** GitHub Release UI entry for `v1.0.0` tag awaits 1-click publication.
- **`BLK-09` (Manual):** NVDA/VoiceOver manual screen-reader pass pending.
- **Stateless session snapshots:** Not authenticated or cryptographically signed server records; `localStorage` draft opt-in only.
- **Single-worker memory state:** Cooldowns, concurrency semaphores, and IP rate limits reset on container restart (`--workers 1`).

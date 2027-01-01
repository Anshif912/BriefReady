# BriefReady V2 — Privacy & Security Controls

## 1. Data Minimization & Persistence
- **No database / no server accounts:** BriefReady processes requests statelessly in memory. Raw client project text and uploaded audio are **never** logged or written to disk on the backend.
- **Browser-only session state:** ScopeGuard version snapshots (`max 10`) and What-If scenarios (`max 3`) exist strictly in React memory; `localStorage` draft saving is **opt-in**.
- **Third-party provider retention:** Google states Gemini API Free Tier inputs may be used to improve Google products; Groq states standard inference inputs are transient by default unless retention features are enabled. **Do not submit passwords, API keys, personal IDs, or confidential client contracts.**

## 2. VoiceTrace Audio Privacy & Upload Hardening
- **No automatic mic access:** `getUserMedia()` runs only after an explicit click on **Start recording**.
- **Explicit consent gate:** Audio is never transmitted to `/api/v1/transcribe` until the user checks the consent checkbox (`consent=true`).
- **In-memory `Blob` lifecycle:** Browser object URLs stay only in React memory. **Delete recording** revokes the URL, stops playback, clears the `Blob`, removes **Play evidence** buttons, and marks evidence `audio_deleted` while keeping unrelated requirement text. Starting a new project clears `voiceSession`.
- **Bounded server reads & pure-Python container checks (`backend/app/utils/audio_validation.py`):** Reads in `64 KB` chunks up to `10 MB + 1`, verifies magic bytes and durations (`≤ 120s`) across WAV, FLAC, OGG, MP3, MP4/M4A (`mvhd`), and WebM (`EBML` + `Segment`/`Cluster`), strips user filenames (passing synthetic `voicetrace_audio<ext>` in memory), accepts direct bytes only (no URL fetching / SSRF), and enforces `language="en"` server-side.
- **Private evaluation hygiene:** Real human evaluation recordings and private transcripts are excluded from Git via `.gitignore` and never published inside public documentation.

## 3. Application Security Controls
- **Zero browser secrets:** All provider API keys live exclusively in server-side Render environment variables (`SecretStr`); zero AI keys enter `VITE_*` variables or the compiled bundle.
- **Exact CORS & headers:** `ALLOWED_ORIGINS` allows only the exact deployed Vercel HTTPS origin (no wildcards; unapproved origins return `HTTP 400`). Responses set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Cache-Control: no-store`.
- **Prompt-injection isolation:** Client text and spoken transcripts are wrapped in untrusted data delimiters and treated strictly as data (verified live on spoken injection clip `S01-02`).
- **Safe rendering:** Plain-text React rendering only (no `dangerouslySetInnerHTML`); malformed payloads return clean `HTTP 400` JSON without stack traces.
- **Honest approval boundaries:** Local reviewer checkboxes (transcript approval, Recommend accept, ScopeGuard V2 commit) represent session-local human review — **not** cryptographically authenticated client sign-offs or legal agreements.

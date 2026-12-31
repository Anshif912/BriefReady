# Stage 6E — Security, Privacy & Audio Validation Report

**Date:** December 31, 2026  
**Branch:** `develop/v2`

## 1. Secret & Credential Hygiene
- **Secret scan (`secret_scan.py`):** `FILES_CHECKED=16 FORBIDDEN_HITS=0` across updated release candidate files *(prior Stage 6D.4 full scan: `FILES_CHECKED=46 FORBIDDEN_HITS=0`)*.
- **Zero frontend keys:** All provider keys live exclusively inside server-side Pydantic `SecretStr` settings (`backend/.env` locally; Render dashboard env vars in deployment).
- **`/api/v1/health` verification:** Verified by `test_health_capabilities_lists_all_six_tasks_without_secrets` — exposes all 6 task blocks with zero secret substrings.

## 2. Audio Upload Container & Duration Security (All 7 Formats)

Pure-Python validation (`backend/app/utils/audio_validation.py`, zero GPL/ffmpeg/PyTorch dependencies):

| Format | Magic Signature | Duration Parser | Stage 6E Hardening |
|---|---|---|---|
| WAV | `RIFF....WAVE` | `fmt` + `data` chunks | Verified valid & oversized rejected |
| FLAC | `fLaC` | `STREAMINFO` `total_samples / sample_rate` | Verified valid & oversized rejected |
| M4A / MP4 | `ftyp` | ISO BMFF `moov → mvhd` (v0 & v1) | Verified valid & oversized rejected |
| OGG | `OggS` | `OpusHead` / `vorbis` + tail `granule_position` | Verified valid & oversized rejected |
| MP3 | `ID3` / MPEG sync | Synchsafe ID3v2 skip + bounded frame walk | Verified valid & oversized rejected |
| WebM | `\x1a\x45\xdf\xa3` | EBML `Info.Duration × TimestampScale` or last `Cluster` timestamp | **Stage 6E:** Rejects invalid EBML `DocType`; ignores `TimestampScale = 0`; requires `Segment` + `Cluster` when `Info.Duration` absent; **STT enforces `max(container_duration, provider_duration)`** so spoofed short `Cluster` timestamps cannot bypass `120s`. |

- **Streaming upload cap:** `_read_bounded_upload()` stops at `stt_max_upload_bytes + 1` bytes (`10 MB`) to avoid unbounded memory allocation.
- **Residual note:** Streaming WebM blobs lacking *both* `Info.Duration` and `Cluster Timestamp` still defer duration verification to post-STT `provider_duration` (`duration_source="deferred_to_provider_duration"`). Size cap (`10 MB`) and request timeout (`30s`) remain enforced pre-STT.

## 3. Public API Abuse Protection & Trust Boundaries
- **Separated rate limiters (single-worker in-memory):** External AI routes `12 req/min` · Deterministic zero-AI compute routes `120 req/min`.
- **Proxy headers:** `TRUST_PROXY_HEADERS=false` locally (`true` in `render.yaml` for Render single-hop proxy, taking rightmost `X-Forwarded-For` hop only).
- **XSS / prompt injection:** Plain-text React rendering only (`0` `dangerouslySetInnerHTML`); `strip_unsafe_markup()` and untrusted-data prompt envelopes; verified by `e2e/security.spec.ts` on Chrome & Edge.
- **Server-side recomputation:** Client-supplied PRS, RRPA, ReRPA, MRG, DUC, SCE, DBR, and weights are ignored/recomputed on the backend.
- **Stateless snapshot limitation:** Client-carried JSON snapshots (`versionSnapshots`, `AnalysisResult`) are **not** authenticated or cryptographically signed server records. Local reviewer confirmation checkboxes do **not** prove client identity or legal agreement.
- **External provider disclosure:** Explicitly submitted text or English audio is transmitted to Google Gemini / Groq Cloud; zero raw client requests or audio bytes are logged by BriefReady backend.
- **Security headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.

## 4. Controlled Failure & Safety Checks
- Safety-blocked provider content is **never** forwarded to a secondary provider (`HTTP 422 SAFETY_BLOCKED`).
- `429`/`500`/`503`/timeout/malformed-JSON/network-drop/cancellation/stale-revision (`409`)/feature-flag disabled (`503 VOICETRACE_DISABLED`) all verified via Playwright (`resilience.spec.ts`, `recommend.spec.ts`, `voicetrace.spec.ts`) and pytest.

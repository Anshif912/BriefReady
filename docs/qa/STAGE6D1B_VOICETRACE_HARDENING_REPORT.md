# Stage 6D.1B — VoiceTrace Hardening Report

**Branch:** `develop/v2` · **Date:** 2026-12-31

## 1. All-7-Format Pure-Python Server-Side Duration Enforcement

[audio_validation.py](file:///C:/BriefReady/backend/app/utils/audio_validation.py) now enforces size (`≤ 10 MB`), magic-byte signatures, extension/MIME agreement, **AND** server-side duration (`≤ 120s`) across **all 7 advertised formats** with zero heavyweight ML, GPL, or `ffmpeg` dependencies:

| Format | Parser | Verified Valid & Oversized (`>120s`) Rejection |
|---|---|---|
| WAV | `fmt ` byte_rate + `data` size | Pass |
| FLAC | `STREAMINFO` `total_samples / sample_rate` | Pass |
| M4A / MP4 | ISO BMFF `moov → mvhd` (v0 32-bit & v1 64-bit) | Pass |
| OGG | `OpusHead` (48 kHz minus pre-skip) / `vorbis` + final `OggS` `granule_position` | Pass |
| MP3 | ID3v2 skip + MPEG Layer III CBR/VBR frame scan | Pass |
| WebM | EBML `Info.Duration × TimestampScale` + final `Cluster` `Timestamp` fallback | Pass (streaming WebM lacking both falls back to strict post-STT duration check) |

Static containers (`wav`, `flac`, `mp3`, `m4a`, `mp4`, `ogg`) with corrupt or unparseable duration metadata are rejected with `HTTP 400 UNVERIFIABLE_AUDIO_DURATION`.

## 2. Alignment Complexity Honesty & Trust-Boundary Hardening

- Corrected complexity documentation in [audio_evidence_alignment.py](file:///C:/BriefReady/backend/app/intelligence/audio_evidence_alignment.py): `O(E (log S + K))` for non-overlapping ordered segments; `O(E · S)` worst-case when arbitrary intervals overlap.
- Added strict validation on `POST /api/v1/voicetrace/align` rejecting duplicate `segment.id`, duplicate `(requirementId, evidenceId)`, and non-finite/negative `audioDurationSeconds` (`HTTP 400 INVALID_ALIGNMENT_PAYLOAD`).
- Stateless trust-boundary disclosure: client-carried timestamps and transcripts are validated structurally, not cryptographically authenticated.

## 3. Dedicated STT Credential Live Smoke

- `credentialSource = dedicated_task_credential` (`GROQ_STT_API_KEY` active, zero secret printed).
- `provider=groq`, `model=whisper-large-v3-turbo`, **`1,423 ms` wall**, `dur=18.084s`, `segs=3`, `dur_src=wav_header`.
- Speech recognition remains **English-only**; Hindi/Tamil/mixed stay text-only.

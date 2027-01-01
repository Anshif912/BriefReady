# BriefReady V2 — REST API Reference

**Base URL (Production):** `https://briefready-v2-preview.onrender.com/api/v1`  
**Schema Version:** `1.2.0-stage4`  
**Source:** `backend/app/api/routes.py` and `backend/app/schemas/`

All endpoints accept and return JSON (except `POST /transcribe`, which accepts `multipart/form-data`). Error responses never include stack traces, secrets, or raw client request text.

## Rate Limits & Security Headers
- **AI-backed routes:** `12 req/min` per client IP (`RATE_LIMIT_REQUESTS_PER_MINUTE`).
- **Deterministic zero-AI compute routes:** `120 req/min` per client IP (`compute_rate_limiter`).
- **Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.
- **CORS:** Exact allowlist (`ALLOWED_ORIGINS`); unapproved origins receive `HTTP 400`.

## Endpoints (19 Total)

### System & Health
| Method & Path | AI? | Purpose |
|---|---|---|
| `GET /health` | No | Service status, `schemaVersion`, provider readiness, and 6-task AI Gateway capabilities. |
| `GET /providers` | No | Configured provider metadata, roles, cooldown status, and non-secret model IDs. |

### Core Extraction, Resolve & Translation
| Method & Path | AI? | Key Inputs / Validation | Output / Behavior |
|---|---|---|---|
| `POST /analyze` | Yes | `projectName`, `rawText` (`20–12,000` chars), optional `voiceSource` | Full canonical `AnalysisResult` (requirements, UTF-16 evidence, domain gaps, `PRS`, `RRPA`, DAG, questions, brief). Safety blocks return `HTTP 422` without forwarding. |
| `POST /resolve/recalculate` | **No** | `analysis` (`≤ 60` reqs), `answerUpdates` | Recomputes statuses, provenance (`client_clarification`), blockers, `PRS`, `RRPA`, and remaining questions; ignores client-supplied scores. |
| `POST /translate` | Yes | Target language (`en`/`hi`/`ta`) + brief content | Translates brief fields while preserving IDs, numbers, currencies, and localized `"To be confirmed"` prefixes. |

### VoiceTrace (English-Only Speech)
| Method & Path | AI? | Key Inputs / Validation | Output / Behavior |
|---|---|---|---|
| `POST /transcribe` | Yes | `multipart/form-data`: `audio` (`≤ 10 MB`, `≤ 120s`, 7 formats), `language="en"`, `consent="true"` | `TranscriptionResponse` (`transcriptionId`, canonical `transcript`, monotonic `segments` with UTF-16 bounds, `reviewHighlights`, `warnings`). Pure silence returns `HTTP 422`; non-English returns `HTTP 400`; missing consent returns `HTTP 400`. |
| `POST /voicetrace/align` | **No** | `originalTranscript`, `reviewedTranscript`, `segments` (unique IDs), `evidenceItems` (unique `(req,ev)` pairs), `audioDeleted` | Conservative segment-level mapping (`exact_segment_alignment`, `unchanged_span_alignment`, `reviewer_edited`, `ambiguous_alignment`, `timestamp_unavailable`, `audio_deleted`). |

### BriefReady Recommend
| Method & Path | AI? | Key Inputs / Validation | Output / Behavior |
|---|---|---|---|
| `POST /recommendations/generate` | Yes | `analysis`, optional `rejectedTitles` (`≤ 30`) | Up to 6 validated optional suggestions ranked by `ReRPA`; excludes duplicates/exclusions. |
| `POST /recommendations/preview-scope` | **No** | `analysis`, `recommendations` (`≤ 12`), `markConfirmedIds` | Deterministic preview of scope & `PRS` impact without mutating live project. |
| `POST /recommendations/apply-scope` | **No** | `analysis`, `payload` (explicit human approval flags) | Commits approved items into a new project revision. |

### What-If Lab (Zero AI)
| Method & Path | AI? | Key Inputs / Validation | Output / Behavior |
|---|---|---|---|
| `POST /what-if/simulate` | **No** | `analysis`, hypothetical resolution IDs | Instant `PRS` delta, `MRG`, and union `DUC` without mutating state. |
| `POST /what-if/plan` | **No** | `analysis`, target readiness `%`, mode (`minimum_questions` / `balanced` / `risk_first`) | Optimal/bounded clarification subset with honest strategy label (`exact`, `bounded_exact`, `greedy_heuristic`). |
| `POST /what-if/compare` | **No** | `analysis`, saved scenario snapshots (`≤ 3`) | Side-by-side comparison detecting stale revision IDs. |

### ScopeGuard (Versioned Change Review)
| Method & Path | AI? | Key Inputs / Validation | Output / Behavior |
|---|---|---|---|
| `POST /scopeguard/interpret` | Yes | Baseline summary + raw update text (`partial` / `complete`) | Structured update clauses (`gemini → groq → scopeguard-rules-v1`); explicit user trigger only. |
| `POST /scopeguard/diff` | **No** | Baseline `analysis` + interpreted clauses + mode | 6-stage matched diff, conflicts, `SCE`, unique-descendant `DBR`, and `ΔPRS`. |
| `POST /scopeguard/preview` | **No** | Approved change selections | Previews resulting revision metrics without committing. |
| `POST /scopeguard/apply` | **No** | Explicit reviewer confirmation | Appends new snapshot (`V2`, max `10` in session) and updates revision ID. |
| `POST /scopeguard/compare` | **No** | Two snapshots (`V_a`, `V_b`) | Deterministic delta (`SCE`, `DBR`, `ΔPRS`). |
| `POST /scopeguard/restore` | **No** | Target historical snapshot | Non-destructively restores selected snapshot as the next version (e.g., `V1 → V3`). |

## Common Error Format
```json
{
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many analysis requests from this client. Wait a moment and try again.",
    "recoverable": true
  }
}
```
Typical status codes: `400` (validation / consent / unsupported language / CORS), `413` (payload/audio too large or >`120s`), `422` (safety block / empty or silent transcription), `429` (rate limit or cooldown), `503` (provider unavailable / missing credentials), `504` (timeout).

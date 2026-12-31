# Project Version & Multi-Source Provenance Model

**Implementation:** [scopeguard.py (schemas)](file:///C:/BriefReady/backend/app/schemas/scopeguard.py) · [scopeguard.py (engine)](file:///C:/BriefReady/backend/app/intelligence/scopeguard.py)

## 1. Immutable Snapshots

Each committed version produces a `ProjectVersionSnapshot`:
- `projectId`, `snapshotId`, `versionNumber` (`V1`, `V2`, ...), `parentSnapshotId`, `restoredFromSnapshotId`, `scopeRevisionId`, `createdAt`, `versionName`, `note`, `sourceDocuments`, `analysis`, `changeCount`, `audioUnavailableIds`.
- Bounded to **`MAX_WORKSPACE_VERSIONS = 10`** per workspace in **session memory** (never persisted to `localStorage` automatically). Exceeding 10 versions returns an explicit capacity message instead of silently discarding history.

## 2. Multi-Source Evidence Integrity

- Every client input (`original_request`, `voice_transcript`, `partial_update`, `complete_revision`, `clarification_answer`, `approved_recommendation`) receives a stable `sourceId`.
- Evidence offsets (`startUtf16`, `endUtf16`) are verified strictly against **their own `sourceId` document** — never concatenated across documents or pasted into original `rawText`.
- **VoiceTrace audio immutability:** Text updates never receive fabricated `audioEvidence`. Deleting a recording marks affected IDs in `audioUnavailableIds`; restoring an earlier version **never resurrects deleted audio**.

## 3. Non-Destructive Restoration

Restoring `V1` from `V3` creates **`V4 — Restored from V1`** with `restoredFromSnapshotId = SNAP-V1` and a new `scopeRevisionId` — preserving `V2` and `V3` intact and automatically marking prior What-If scenarios stale.

> *Stateless trust note:* Client-carried snapshots are not cryptographically signed server records; revision checks detect accidental staleness rather than proving authenticated client identity.

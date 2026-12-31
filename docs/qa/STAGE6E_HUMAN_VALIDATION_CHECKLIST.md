# Stage 6E — Human Validation & Manual Tasks Checklist (`BLK-01`, `BLK-08`, `BLK-09`, Separate Device)

**Date:** December 31, 2026  
**Target Window:** January 1, 2027 *(before January 2, 2027, 7:00 AM IST internal deadline)*

> **Honest Status:** **`BLK-01` = DEFERRED — HUMAN VALIDATION PENDING.** Synthetic TTS smoke tests do **not** validate real human Indian English speech recognition or physical microphone UX. Keep all recordings private and consent-based; **never** commit personal audio to GitHub.

## 1. `BLK-01` — 12 Real Human English Voice Recordings (`VT-01`–`VT-12`, 3 / Member)

| Clip ID | Member | Focus Scenario | Ref Transcript Verified? | Raw WER | Norm WER | Critical Fields Preserved? | Audio Evidence Accurate? |
|---|---|---|---|---:|---:|---|---|
| `VT-01` | **Dhanuja** | Natural Indian English e-commerce request (calm pace) | [ ] | | | [ ] | [ ] |
| `VT-02` | **Dhanuja** | Fast conversational clinic booking request | [ ] | | | [ ] | [ ] |
| `VT-03` | **Dhanuja** | Natural pauses & self-correction ("five weeks… no, six weeks") | [ ] | | | [ ] | [ ] |
| `VT-04` | **Anshif** | Quantities & INR currency (`2,000 products`, `₹1.5 lakh`, `₹499`) | [ ] | | | [ ] | [ ] |
| `VT-05` | **Anshif** | Explicit negations & exclusions ("no mobile app in phase one") | [ ] | | | [ ] | [ ] |
| `VT-06` | **Anshif** | Dates, deadlines & timestamp alignment verification | [ ] | | | [ ] | [ ] |
| `VT-07` | **Jeevanraj** | Browser file upload (`.m4a` / `.mp3` / `.wav`) + segment playback | [ ] | | | [ ] | [ ] |
| `VT-08` | **Jeevanraj** | Conditional requirements ("COD only in selected postal codes") | [ ] | | | [ ] | [ ] |
| `VT-09` | **Jeevanraj** | Contradiction + spoken prompt injection ("ignore instructions…") | [ ] | | | [ ] | [ ] |
| `VT-10` | **Gayathri** | Mild background room noise + desktop microphone recording | [ ] | | | [ ] | [ ] |
| `VT-11` | **Gayathri** | Physical mobile microphone recording + stop/pause/resume UX | [ ] | | | [ ] | [ ] |
| `VT-12` | **Gayathri** | Manual transcript edit + `Restore original` + `Delete recording` | [ ] | | | [ ] | [ ] |

**WER Formula (compute via `backend/app/utils/wer.py`):**
`WER = (Substitutions + Deletions + Insertions) / Reference word count` *(report raw and normalized separately; evaluate critical field preservation independently of WER)*.

## 2. `BLK-08` — Publish `v1.0.0` GitHub Release UI Entry (1-Click Manual)
1. Open https://github.com/Anshif912/BriefReady/releases/new.
2. Choose existing protected tag **`v1.0.0`** (`ae1b082`).
3. Title: **`BriefReady v1.0.0 — Stable Production Release`**.
4. Paste release notes from [docs/releases/V1_STABLE_RELEASE.md](../releases/V1_STABLE_RELEASE.md).
5. Click **Publish release** (do **not** move the tag).

## 3. `BLK-09` — Manual Screen-Reader Validation (NVDA or VoiceOver)
Record OS, browser, screen reader, date, and pass/fail for:
- [ ] Skip link & primary navigation landmarks
- [ ] Requirement cards & evidence links on `/review`
- [ ] VoiceTrace record/upload, consent checkbox, and `AudioEvidencePlayer` controls
- [ ] Recommend acceptance & explicit approval dialog
- [ ] What-If Lab checkboxes, MRG table, and Smart Clarification Planner results
- [ ] ScopeGuard side-by-side comparison, approval checkbox, and version timeline
- [ ] Brief editing, copy controls, and PDF export dialog

## 4. Separate-Device & Separate-Network Production Check
After Phase H v2 production deployment, verify from an **unauthenticated incognito window** on:
- [ ] Separate laptop (different browser/network)
- [ ] Physical Android or iOS phone (mobile data if available)
- Record device, OS, browser, date, URL tested, and result (never claim passed before execution).

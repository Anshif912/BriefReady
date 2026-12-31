# Stage 6D.2B — Previous Limitations & Defect Closure Report

**Branch:** `develop/v2`  
**Base Commit:** `f64ab4e` (protected `main` and `v1.0.0` untouched at `ae1b082`)  
**External Backup Verified:** `C:\BriefReady-backups\briefready-v1.0.0.bundle` (`6,488,105 bytes`, `git bundle verify` OK)

## 1. Complete Limitation Register & Closure Status

| ID | Severity | Area | Issue / Limitation | Root Cause | Fix / Mitigation | Test / Evidence | Status | Human Needed? |
|---|---|---|---|---|---|---|---|---|
| **EX-DEF-01** | **P1** | Exclusion Classification | Saved `RC-01` returned `"Excluded mobile application in phase one"` with `excludedFromScore: false`, placing it inside `Confirmed scope`, `Constraints`, and PRS denominator | Evidence certainty (`status`) was conflated with active scope membership; `_OPTIONAL_HINTS` missed `"excluded mobile ..."` title lead-in | Created canonical semantic classifier [exclusion.py](file:///C:/BriefReady/backend/app/intelligence/exclusion.py) returning `scopeMembership` (`active` / `conditional_active` / `excluded` / `optional_unapproved` / `future_phase` / `unresolved_membership`); guards data-filter constraints (`"Exclude inactive users from export"`), mixed contrastive clauses, and EN/HI/TA/Hinglish/Tanglish cues; wired into `contract.py`, `deduplication.py`, `engine.py` | 22/22 adversarial cases + `RC-01` exact replay in `test_stage6d2b_closures.py` | **Fixed and verified** | No |
| **REC-LINK-01** | **P2** | Recommend Linking | Live Groq `openai/gpt-oss-20b` frequently returned `relatedRequirementIds: []` | Prompt alone did not produce deterministic ID links for requirement-specific suggestions | Added `link_related_requirements()` in [recommendations.py](file:///C:/BriefReady/backend/app/intelligence/recommendations.py) + `relationshipType` (`requirement_specific` / `project_wide` / `uncertain`) + `relationshipReason`; preserves `[]` honestly on cross-cutting suggestions (SEO, analytics, performance) | `test_recommendation_contextual_linking_and_project_wide_honesty` | **Fixed and verified** | No |
| **ML-01** | **P2** | Multilingual | Cross-script HI/TA evidence parity & negation protection | Earlier lexical overlap downgraded Devanagari/Tamil quotes | Verified Layer C negation guard (`check_multilingual_consistency`) + Layer D/E batched verifier + localized uncertainty prefixes (`"पुष्टि शेष"` / `"உறுதிப்படுத்தப்பட வேண்டும்"`) | `test_multilingual_negation_guard_prevents_false_confirmations_and_false_downgrades` + prior `ML-02` `24→34` | **Fixed and verified** (conservative human review retained) | No |
| **VT-DUR-01** | **P1** | VoiceTrace | Verify server-side container & duration enforcement across all 7 advertised formats | Needed audit confirmation vs historical claim | Audited [audio_validation.py](file:///C:/BriefReady/backend/app/utils/audio_validation.py): pure-Python parsers implemented for WAV, FLAC, M4A/MP4 (`mvhd` v0/v1), OGG (`OpusHead`/Vorbis `granule_position`), MP3 (ID3v2 skip + MPEG Layer III scan), WebM (EBML) | Covered by `test_duration_validation_all_7_formats` in existing pytest suite | **Fixed and verified** | No |
| **BLK-01** | **P1 (Human)** | VoiceTrace | 12 real human English recordings (`VT-01`–`VT-12`) + physical desktop/mobile microphone checks | No human speakers or physical mobile mic inside automated session | Protocol ready (`voicetrace_eval_protocol.json`, `wer.py`); checklist retained in Section 2 below; synthetic TTS never claimed as human accent validation | `STAGE6D1B_HUMAN_VOICE_EVALUATION.md` | **Human validation pending** *(authorized to proceed)* | **Yes (Supreme Quads)** |
| **BLK-07** | **P2 (Prod)** | Production | Genuine Render idle cold-start timing measurement | Protected v1.0.0 must remain untouched | Cold-start messaging + cancel + retry verified locally | Stage 6E preview/prod | **Production validation pending** | Stage 6E |
| **BLK-08** | **P3** | Repo / Release | GitHub Release UI entry for `v1.0.0` | `gh` CLI absent locally | Annotated tag `v1.0.0` pushed; notes in `V1_STABLE_RELEASE.md` | Git tag verified | **Accepted / manual 1-click** | Team leader |
| **BLK-09** | **P3** | Accessibility | Manual NVDA / VoiceOver screen-reader pass | Automated `axe-core` cannot certify full assistive-tech UX | 0 serious/critical `axe-core` violations across EN/HI/TA, VoiceTrace, Recommend | E2E specs | **Human validation pending** | Team QA |
| **BLK-10** | **P3** | Dependencies | Upstream `starlette 0.38.6` `import multipart` deprecation warning | Upstream alias | Clean Python `3.11.7` venv `pip check` green | pytest output | **Accepted limitation** | No |

## 2. Human Voice Evaluation Checklist (`BLK-01` — Team Supreme Quads)

Record 3 English clips per member (`VT-01`–`VT-12`), covering normal speech, Indian English accents, numbers/INR amounts, dates, negations (`"do not build a mobile app"`), and noisy/quiet environments. For each clip record:
1. Clip ID (`VT-01`..`VT-12`), device, browser, mic type.
2. Exact manual reference transcript.
3. Actual Groq Whisper (`whisper-large-v3-turbo`) transcript.
4. Raw & normalized WER (`backend/app/utils/wer.py`).
5. Negation preservation, number/currency preservation, date preservation.
6. Requirement extraction correctness & audio evidence timestamp alignment correctness.

## 3. Pre-Implementation Gate Verdict

All actionable P0/P1 implementation defects are closed and verified (`test_stage6d2b_closures.py` + `test_recommend.py`: **`29 passed, 1 warning`**). Proceeding directly to **Phase C — What-If Lab**.

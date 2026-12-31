# BriefReady Stage 6D.1 — Audio Evidence Alignment Report

**Module:** [audio_evidence_alignment.py](file:///C:/BriefReady/backend/app/intelligence/audio_evidence_alignment.py)  
**Test Suite:** [test_voicetrace_alignment.py](file:///C:/BriefReady/backend/tests/test_voicetrace_alignment.py)

## 1. Test Coverage Matrix (25/25 Scenarios Independently Verified)

| # | Scenario | Expected Outcome | Result |
|---|---|---|---|
| 1 | Evidence inside single segment | `exact_segment_alignment`, `['SEG-001']`, `(0.0, 4.0)` | Pass |
| 2 | Evidence spanning two adjacent segments (`gap=0.1s`) | Merged single range `(0.0, 8.5)` | Pass |
| 3 | Evidence spanning multiple segments with `gap=1.5s` | Two separate ranges `(0.0, 8.5)` and `(10.0, 14.0)` | Pass |
| 4 | Independent evidence range (`R-04`) | `['SEG-004']` | Pass |
| 5–6 | Evidence starting/ending at exact segment boundary | Exact intersecting segment IDs | Pass |
| 7 | Repeated identical phrases | Exact occurrence (`SEG-001` vs `SEG-002`) | Pass |
| 8–9 | Invalid UTF-16 offset & fabricated quote | `ambiguous_alignment`, `ranges=[]` | Pass |
| 10–11 | Empty transcript & missing timestamps | `timestamp_unavailable`, `ranges=[]` | Pass |
| 12–14 | Negative, reversed, and out-of-duration timestamps | Dropped safely before lookup | Pass |
| 15 | Unsorted input segments | Sorted deterministically prior to binary search | Pass |
| 16 | Unicode currency & emoji (`₹1.5 lakh 😀`) | Exact UTF-16 surrogate pair offset round-trip | Pass |
| 17–18 | Insertion & deletion before evidence | `unchanged_span_alignment` retains valid segment | Pass |
| 19–20 | Substantive replacement inside evidence (`Razorpay → Stripe`) & multiple edits | `reviewer_edited`, `ranges=[]`, explicit warning | Pass |
| 21 | Ambiguous repeated quote inside edited transcript | `ambiguous_alignment`, `ranges=[]` | Pass |
| 22 | Audio deleted | `audio_deleted`, `ranges=[]` | Pass |
| 23 | New project reset | Clears `voiceSession` & revokes ObjectURL (verified in `WorkspaceProvider.tsx`) | Pass |
| 24 | Missing requirement with empty evidence | Never emitted in alignments | Pass |
| 25 | Unclear requirement with valid evidence | Retains valid `exact_segment_alignment` | Pass |

## 2. Live Alignment Verification (Synthetic TTS Smoke Run)

- `R-01`, `R-02`, `R-03` → `SEG-001` (`0.0–5.6s`, `exact_segment_alignment`)
- `R-04`, `R-05` → `SEG-002` (`6.56–12.08s`, `exact_segment_alignment`)
- `R-06` → `SEG-003` (`13.12–17.36s`, `exact_segment_alignment`)
- `R-07` (`missing`) → excluded from audio evidence (`0` fabricated players).

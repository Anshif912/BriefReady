# BriefReady — Audio Evidence Alignment Engine

**Implementation:** [audio_evidence_alignment.py](file:///C:/BriefReady/backend/app/intelligence/audio_evidence_alignment.py)  
**Endpoint:** `POST /api/v1/voicetrace/align` (deterministic, zero external AI calls)

## 1. Problem Statement

Requirement extraction runs on the **reviewer-approved transcript**, whereas genuine speech-to-text timestamps belong to the **immutable original machine transcript**. Naively guessing offsets after a user edits names, amounts (`fifteen thousand → fifty thousand`), or negations would falsely attach original audio to words the model never transcribed.

## 2. Algorithm Pseudocode

```text
INPUT: original_tx, reviewed_tx, segments[], audio_duration, granularity, audio_deleted, evidence_items[]

1. valid_segments = filter(segments where finite, start>=0, end>start, start<=duration+0.75, valid UTF-16)
   sort valid_segments by (startUtf16, endUtf16, startSeconds)
   precompute seg_starts[] and seg_prefix_max_end[]

2. if original_tx != reviewed_tx:
     equal_blocks = SequenceMatcher(original_tx, reviewed_tx, autojunk=False).get_opcodes() where tag=="equal"
                  converted to (rev_s_u16, rev_e_u16, orig_s_u16, orig_e_u16)

3. FOR EACH item in evidence_items:
     if item.status == "missing": skip   // never attach audio to missing requirements
     if audio_deleted: emit audio_deleted (ranges=[])
     if granularity == "none" or no valid_segments: emit timestamp_unavailable (ranges=[])
     if reviewed_tx[u16(start):u16(end)] != item.quote: emit ambiguous_alignment (ranges=[])

     if original_tx == reviewed_tx:
         (orig_s, orig_e) = (item.startOffset, item.endOffset)
         status = "exact_segment_alignment"
     else:
         block = unique equal_block strictly containing [item.startOffset, item.endOffset)
         if none: emit reviewer_edited ("Reviewer-edited transcript — automatic audio alignment unavailable.")
         if item.quote repeats in original_tx and block provides no disambiguating context:
             emit ambiguous_alignment
         (orig_s, orig_e) = block.orig_start + (item.startOffset - block.rev_start) ..
         status = "unchanged_span_alignment"

     // Binary search + prefix-max pruning on half-open UTF-16 intervals
     // E = [orig_s, orig_e) intersects S_i = [u_i, v_i) iff max(orig_s, u_i) < min(orig_e, v_i)
     hits = lookup_intersecting_segments(orig_s, orig_e)
     ranges = merge adjacent hits ONLY when gap <= 0.6s (preserve separate ranges across pauses)
     emit alignment(status, ranges, segmentIds)
```

## 3. Complexity & Guarantees

- **Interval lookup:** `O(E (log S + K))` for non-overlapping ordered segments (`E` = evidence items, `S` = sorted segments, `K` = intersecting segments) using `bisect_right` + prefix-max pruning; **`O(E · S)` worst-case** when arbitrary intervals overlap.
- **Stateless trust boundary:** `POST /api/v1/voicetrace/align` rejects duplicate `segment.id`, duplicate `(requirementId, evidenceId)`, and non-finite/negative `audioDurationSeconds` (`HTTP 400`), but client-carried timestamps/transcripts are **not** cryptographically authenticated.
- **Revision diff:** `O(L_orig + L_rev)` typical via `difflib.SequenceMatcher(autojunk=False)` on capped transcripts (`≤ 50,000` chars).
- **Strict non-fabrication guarantees:**
  - Never synthesizes word timestamps from segment durations.
  - Never attaches original audio to substantively edited quotes (`reviewer_edited`).
  - Never fuzzy-matches repeated identical phrases into the wrong occurrence (`ambiguous_alignment`).
  - Never emits audio evidence for `missing` requirements or deleted audio (`audio_deleted`).
  - Does **not** award extra PRS points because audio evidence exists.

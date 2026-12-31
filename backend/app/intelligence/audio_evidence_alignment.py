"""Deterministic Audio Evidence Alignment Engine (BriefReady VoiceTrace).

Maps exact UTF-16 requirement evidence intervals from a reviewer-approved transcript
back to genuine timestamped segments of the original machine-generated transcript.

Algorithm & Complexity:
1. Original segments are validated and sorted by UTF-16 start offset `S_i = [u_i, v_i)`.
2. For unchanged transcripts, binary search (`bisect_right` on `u_i`) finds the
   rightmost candidate segment starting before `b`, then scans backwards with prefix-max
   pruning checking `max(a, u_i) < min(b, v_i)`.
   Exact complexity: `O(E (log S + K))` for non-overlapping ordered segments;
   `O(E · S)` worst-case when intervals overlap arbitrarily.
3. For reviewer-edited transcripts, `difflib.SequenceMatcher(autojunk=False)` maps ONLY
   exact `equal` blocks between original and reviewed Python indices (converted to UTF-16
   offsets). If an evidence span intersects ANY insert/delete/replace region — or maps
   ambiguously — NO original audio timestamp is silently attached (`reviewer_edited` or
   `ambiguous_alignment`).
4. Missing requirements and deleted audio NEVER receive fabricated audio evidence.
"""

from bisect import bisect_right
import difflib
import math
import re
from typing import Dict, List, Optional, Tuple

from app.schemas.voicetrace import (
    AlignmentEvidenceItem,
    AudioAlignmentResponse,
    AudioEvidenceRange,
    RequirementAudioEvidence,
    TimestampGranularity,
    TranscriptReviewHighlight,
    TranscriptSegment,
)
from app.utils.evidence import py_index_to_utf16_offset

_ADJACENT_MERGE_GAP_SECONDS = 0.6
_DURATION_TOLERANCE_SECONDS = 0.75

# Deterministic review highlight patterns (aids only — NOT error probability estimates)
_HIGHLIGHT_RULES: List[Tuple[str, re.Pattern[str], str]] = [
    (
        "currency",
        re.compile(
            r"(?:[₹$€£]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|l|lakh|lakhs|crore|crores|thousand))?|"
            r"\b\d[\d,]*(?:\.\d+)?\s?(?:rupees?|inr|usd|eur|gbp|lakhs?|crores?)\b|"
            r"\b(?:one|two|three|four|five|ten|fifteen|twenty|thirty|forty|fifty|hundred|thousand|lakh)\s+"
            r"(?:hundred|thousand|lakh|lakhs|crore|rupees?|dollars?)\b)",
            re.I,
        ),
        "Verify exact currency amount and units against the recording.",
    ),
    (
        "date_deadline",
        re.compile(
            r"\b(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|"
            r"aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*,?\s*\d{4})?|"
            r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|"
            r"aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(?:first|second|third|fourth|fifth|sixth|tenth|twentieth)(?:\s*,?\s*(?:twenty\s+twenty[- ]\w+|\d{4}))?|"
            r"\d+\s+(?:days?|weeks?|months?)|asap|deadline|launch date|by\s+\w+\s+\d{1,2})\b",
            re.I,
        ),
        "Confirm exact date, year, or deadline phrasing (e.g., March 1 vs March 10).",
    ),
    (
        "negation_exclusion",
        re.compile(
            r"\b(?:do not|don'?t|does not|doesn'?t|should not|shouldn'?t|must not|cannot|can'?t|"
            r"without|exclude[ds]?|not required|not needed|not part of|no mobile|no login|no payment|never)\b",
            re.I,
        ),
        "Confirm negation or exclusion was not dropped or flipped during transcription.",
    ),
    (
        "conditional_optional",
        re.compile(
            r"\b(?:optional|phase\s*(?:two|2|three|3)|if budget allows|maybe|might|possibly|"
            r"only for|only if|depends? on|not decided|undecided|not finalized|not finalised|tbd)\b",
            re.I,
        ),
        "Verify conditional, optional, or future-phase wording.",
    ),
    (
        "technical_product",
        re.compile(
            r"\b(?:Razorpay|Stripe|PayPal|UPI|PostgreSQL|MySQL|FastAPI|React|Django|Node\.?js|"
            r"WhatsApp|SMS|API|OAuth|RBAC|role-based|WCAG|CSV|PDF|QR|audit log|admin dashboard)\b",
            re.I,
        ),
        "Confirm proper spelling of product, gateway, or technical term.",
    ),
    (
        "number",
        re.compile(r"\b\d[\d,]*(?:\.\d+)?\b"),
        "Double-check numeric quantity (e.g., 15 vs 50, 5 vs 25).",
    ),
]


def detect_review_highlights(transcript: str) -> List[TranscriptReviewHighlight]:
    """Identify consequential passages in an English transcript for careful reviewer inspection."""
    if not transcript.strip():
        return []
    occupied: List[Tuple[int, int]] = []
    results: List[TranscriptReviewHighlight] = []

    for kind, pattern, reason in _HIGHLIGHT_RULES:
        for match in pattern.finditer(transcript):
            s, e = match.start(), match.end()
            # Skip duplicate/nested overlap already claimed by a higher-priority category (e.g., currency before number)
            if any(max(s, os) < min(e, oe) for os, oe in occupied):
                continue
            occupied.append((s, e))
            results.append(
                TranscriptReviewHighlight(
                    kind=kind,  # type: ignore[arg-type]
                    text=match.group(0),
                    startUtf16=py_index_to_utf16_offset(transcript, s),
                    endUtf16=py_index_to_utf16_offset(transcript, e),
                    reason=reason,
                )
            )

    results.sort(key=lambda h: (h.startUtf16, h.endUtf16))
    return results[:120]


def _utf16_to_py_index(text: str, utf16_offset: int) -> Optional[int]:
    """Convert a UTF-16 code-unit offset strictly to a Python string index (or None if invalid)."""
    if utf16_offset < 0:
        return None
    acc = 0
    for idx, ch in enumerate(text):
        if acc == utf16_offset:
            return idx
        acc += 2 if ord(ch) > 0xFFFF else 1
        if acc > utf16_offset:
            # Offset landed inside a surrogate pair
            return None
    return len(text) if acc == utf16_offset else None


def _filter_valid_segments(
    segments: List[TranscriptSegment],
    original_transcript: str,
    audio_duration_seconds: Optional[float],
) -> Tuple[List[TranscriptSegment], int]:
    """Keep strictly valid segments sorted by (startUtf16, startSeconds); return (valid, dropped_count)."""
    max_utf16 = py_index_to_utf16_offset(original_transcript, len(original_transcript))
    valid: List[TranscriptSegment] = []
    dropped = 0
    for seg in segments:
        if not (math.isfinite(seg.startSeconds) and math.isfinite(seg.endSeconds)):
            dropped += 1
            continue
        if seg.startSeconds < 0 or seg.endSeconds <= seg.startSeconds:
            dropped += 1
            continue
        if audio_duration_seconds is not None and math.isfinite(audio_duration_seconds):
            if seg.startSeconds > audio_duration_seconds + _DURATION_TOLERANCE_SECONDS:
                dropped += 1
                continue
        if seg.startUtf16 < 0 or seg.endUtf16 <= seg.startUtf16 or seg.endUtf16 > max_utf16:
            dropped += 1
            continue
        if not seg.text.strip():
            dropped += 1
            continue
        valid.append(seg)

    valid.sort(key=lambda s: (s.startUtf16, s.endUtf16, s.startSeconds))
    return valid, dropped


def _build_equal_span_map(
    original: str,
    reviewed: str,
) -> List[Tuple[int, int, int, int]]:
    """Return sorted exact unchanged blocks as (rev_start_u16, rev_end_u16, orig_start_u16, orig_end_u16)."""
    if original == reviewed:
        tot = py_index_to_utf16_offset(original, len(original))
        return [(0, tot, 0, tot)] if tot > 0 else []

    matcher = difflib.SequenceMatcher(a=original, b=reviewed, autojunk=False)
    blocks: List[Tuple[int, int, int, int]] = []
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal" and i2 > i1 and j2 > j1:
            blocks.append(
                (
                    py_index_to_utf16_offset(reviewed, j1),
                    py_index_to_utf16_offset(reviewed, j2),
                    py_index_to_utf16_offset(original, i1),
                    py_index_to_utf16_offset(original, i2),
                )
            )
    blocks.sort(key=lambda b: b[0])
    return blocks


def _map_reviewed_to_original_span(
    rev_start_u16: int,
    rev_end_u16: int,
    equal_blocks: List[Tuple[int, int, int, int]],
) -> Optional[Tuple[int, int]]:
    """Return original UTF-16 range ONLY if [rev_start_u16, rev_end_u16) lies strictly inside one equal block."""
    for b_rev_s, b_rev_e, b_orig_s, _ in equal_blocks:
        if b_rev_s <= rev_start_u16 and rev_end_u16 <= b_rev_e:
            delta = rev_start_u16 - b_rev_s
            orig_s = b_orig_s + delta
            orig_e = orig_s + (rev_end_u16 - rev_start_u16)
            return orig_s, orig_e
    return None


def _lookup_intersecting_segments(
    start_u16: int,
    end_u16: int,
    sorted_segments: List[TranscriptSegment],
    seg_starts: List[int],
    seg_prefix_max_end: List[int],
) -> List[TranscriptSegment]:
    """O(log S + K) lookup of segments intersecting half-open [start_u16, end_u16)."""
    if not sorted_segments or end_u16 <= start_u16:
        return []
    # Rightmost segment index whose startUtf16 < end_u16
    hi = bisect_right(seg_starts, end_u16 - 1) - 1
    if hi < 0:
        return []

    hits: List[TranscriptSegment] = []
    idx = hi
    while idx >= 0:
        # Pruning: no segment at or before idx can reach start_u16
        if seg_prefix_max_end[idx] <= start_u16:
            break
        seg = sorted_segments[idx]
        if max(start_u16, seg.startUtf16) < min(end_u16, seg.endUtf16):
            hits.append(seg)
        idx -= 1

    hits.reverse()
    return hits


def _merge_ranges(
    segments: List[TranscriptSegment],
    audio_duration_seconds: Optional[float],
) -> List[AudioEvidenceRange]:
    """Group adjacent intersecting segments without bridging unrelated gaps."""
    if not segments:
        return []
    by_time = sorted(segments, key=lambda s: (s.startSeconds, s.endSeconds))
    merged: List[AudioEvidenceRange] = []

    for seg in by_time:
        seg_end = seg.endSeconds
        if audio_duration_seconds is not None and math.isfinite(audio_duration_seconds):
            seg_end = min(seg_end, max(seg.startSeconds + 0.01, audio_duration_seconds))
        if (
            merged
            and seg.startSeconds - merged[-1].endSeconds <= _ADJACENT_MERGE_GAP_SECONDS
        ):
            prev = merged[-1]
            merged[-1] = AudioEvidenceRange(
                segmentIds=prev.segmentIds + ([seg.id] if seg.id not in prev.segmentIds else []),
                startSeconds=min(prev.startSeconds, seg.startSeconds),
                endSeconds=max(prev.endSeconds, seg_end),
                originalStartUtf16=min(prev.originalStartUtf16 or seg.startUtf16, seg.startUtf16),
                originalEndUtf16=max(prev.originalEndUtf16 or seg.endUtf16, seg.endUtf16),
            )
        else:
            merged.append(
                AudioEvidenceRange(
                    segmentIds=[seg.id],
                    startSeconds=round(seg.startSeconds, 3),
                    endSeconds=round(seg_end, 3),
                    originalStartUtf16=seg.startUtf16,
                    originalEndUtf16=seg.endUtf16,
                )
            )
    return merged


def align_evidence_to_audio(
    *,
    original_transcript: str,
    reviewed_transcript: str,
    transcript_revision_id: str,
    segments: List[TranscriptSegment],
    audio_duration_seconds: Optional[float],
    timestamp_granularity: TimestampGranularity,
    audio_deleted: bool,
    evidence_items: List[AlignmentEvidenceItem],
) -> AudioAlignmentResponse:
    """Align validated requirement evidence quotes conservatively to original audio segments."""
    if audio_duration_seconds is not None and (
        not math.isfinite(audio_duration_seconds) or audio_duration_seconds < 0
    ):
        raise ValueError("audioDurationSeconds must be a finite non-negative number.")

    seen_seg_ids: set[str] = set()
    for seg in segments:
        if seg.id in seen_seg_ids:
            raise ValueError(f"Duplicate segment id: {seg.id}")
        seen_seg_ids.add(seg.id)

    seen_ev_keys: set[tuple[str, str]] = set()
    for item in evidence_items:
        key = (item.requirementId, item.evidenceId)
        if key in seen_ev_keys:
            raise ValueError(f"Duplicate evidence pair: {item.requirementId}/{item.evidenceId}")
        seen_ev_keys.add(key)

    valid_segments, _ = _filter_valid_segments(
        segments, original_transcript, audio_duration_seconds
    )
    seg_starts = [s.startUtf16 for s in valid_segments]
    seg_prefix_max_end: List[int] = []
    running = 0
    for s in valid_segments:
        running = max(running, s.endUtf16)
        seg_prefix_max_end.append(running)

    transcripts_identical = original_transcript == reviewed_transcript
    equal_blocks = (
        _build_equal_span_map(original_transcript, reviewed_transcript)
        if (original_transcript and reviewed_transcript)
        else []
    )

    # Pre-count occurrences in original transcript for repeated-phrase ambiguity detection
    alignments: List[RequirementAudioEvidence] = []
    counts = {
        "exact": 0,
        "unchanged": 0,
        "edited": 0,
        "ambiguous": 0,
        "unavailable": 0,
    }

    for item in evidence_items:
        # Missing requirements MUST NEVER receive fabricated audio evidence
        if item.status == "missing" or not item.quote.strip():
            continue

        base_kwargs = dict(
            requirementId=item.requirementId,
            evidenceId=item.evidenceId,
            quote=item.quote,
            reviewedStartUtf16=item.startOffset,
            reviewedEndUtf16=item.endOffset,
            granularity=timestamp_granularity,
        )

        if audio_deleted:
            counts["unavailable"] += 1
            alignments.append(
                RequirementAudioEvidence(
                    **base_kwargs,
                    alignmentStatus="audio_deleted",
                    reason="Original audio recording was deleted; textual evidence remains preserved.",
                )
            )
            continue

        if timestamp_granularity == "none" or not valid_segments or not original_transcript.strip():
            counts["unavailable"] += 1
            alignments.append(
                RequirementAudioEvidence(
                    **base_kwargs,
                    alignmentStatus="timestamp_unavailable",
                    reason="Timestamped audio segments are unavailable for this transcription.",
                )
            )
            continue

        # Validate reviewed offsets against actual reviewed transcript (UTF-16 safe)
        py_s = _utf16_to_py_index(reviewed_transcript, item.startOffset)
        py_e = _utf16_to_py_index(reviewed_transcript, item.endOffset)
        if (
            py_s is None
            or py_e is None
            or py_e <= py_s
            or reviewed_transcript[py_s:py_e] != item.quote
        ):
            counts["ambiguous"] += 1
            alignments.append(
                RequirementAudioEvidence(
                    **base_kwargs,
                    alignmentStatus="ambiguous_alignment",
                    reason="Evidence offsets do not match the cited quote in the reviewed transcript.",
                )
            )
            continue

        if transcripts_identical:
            orig_span: Optional[Tuple[int, int]] = (item.startOffset, item.endOffset)
        else:
            orig_span = _map_reviewed_to_original_span(item.startOffset, item.endOffset, equal_blocks)
            if orig_span is None:
                counts["edited"] += 1
                alignments.append(
                    RequirementAudioEvidence(
                        **base_kwargs,
                        alignmentStatus="reviewer_edited",
                        reason="Reviewer-edited transcript — automatic audio alignment unavailable.",
                    )
                )
                continue

        orig_s, orig_e = orig_span
        # Guard repeated identical quotes when transcript was edited and context could shift
        if not transcripts_identical and original_transcript.count(item.quote) > 1:
            # Verify the equal block surrounding the quote gives a unique context anchor (>= 3 chars extra or non-split)
            containing = [
                b for b in equal_blocks if b[0] <= item.startOffset and item.endOffset <= b[1]
            ]
            if not containing or (containing[0][1] - containing[0][0]) <= (item.endOffset - item.startOffset):
                counts["ambiguous"] += 1
                alignments.append(
                    RequirementAudioEvidence(
                        **base_kwargs,
                        originalStartUtf16=orig_s,
                        originalEndUtf16=orig_e,
                        alignmentStatus="ambiguous_alignment",
                        reason="Repeated phrase inside edited transcript could not be disambiguated uniquely; human review required.",
                    )
                )
                continue

        hits = _lookup_intersecting_segments(orig_s, orig_e, valid_segments, seg_starts, seg_prefix_max_end)
        if not hits:
            counts["unavailable"] += 1
            alignments.append(
                RequirementAudioEvidence(
                    **base_kwargs,
                    originalStartUtf16=orig_s,
                    originalEndUtf16=orig_e,
                    alignmentStatus="timestamp_unavailable",
                    reason="No valid timestamped audio segment intersected this evidence range.",
                )
            )
            continue

        ranges = _merge_ranges(hits, audio_duration_seconds)
        seg_ids = [seg.id for seg in hits]

        if transcripts_identical:
            counts["exact"] += 1
            status = "exact_segment_alignment"
            reason = (
                f"Matched {len(seg_ids)} original {timestamp_granularity}-level segment(s) verbatim."
            )
        else:
            counts["unchanged"] += 1
            status = "unchanged_span_alignment"
            reason = (
                f"Evidence lies inside an unchanged span mapped to {len(seg_ids)} original {timestamp_granularity}-level segment(s)."
            )

        alignments.append(
            RequirementAudioEvidence(
                **base_kwargs,
                originalStartUtf16=orig_s,
                originalEndUtf16=orig_e,
                ranges=ranges,
                segmentIds=seg_ids,
                alignmentStatus=status,  # type: ignore[arg-type]
                reason=reason,
            )
        )

    return AudioAlignmentResponse(
        transcriptRevisionId=transcript_revision_id,
        alignments=alignments,
        exactCount=counts["exact"],
        unchangedSpanCount=counts["unchanged"],
        reviewerEditedCount=counts["edited"],
        ambiguousCount=counts["ambiguous"],
        unavailableCount=counts["unavailable"],
    )

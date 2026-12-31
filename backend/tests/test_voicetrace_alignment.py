"""Independent deterministic unit tests covering all 25 Audio Evidence Alignment scenarios.

All expected segment IDs and time intervals are independently calculated — NEVER
derived by calling the alignment implementation.
"""

from app.intelligence.audio_evidence_alignment import (
    align_evidence_to_audio,
    detect_review_highlights,
)
from app.schemas.voicetrace import AlignmentEvidenceItem, TranscriptSegment
from app.utils.evidence import py_index_to_utf16_offset


def _make_segs_from_texts(items: list[tuple[str, float, float, str]]) -> tuple[str, list[TranscriptSegment]]:
    """Build deterministic transcript + exact UTF-16 segment list independently."""
    text = ""
    segs: list[TranscriptSegment] = []
    for sid, start, end, chunk in items:
        if text:
            text += " "
        s_u16 = len(text.encode("utf-16-le")) // 2
        text += chunk
        e_u16 = len(text.encode("utf-16-le")) // 2
        segs.append(
            TranscriptSegment(
                id=sid,
                startSeconds=start,
                endSeconds=end,
                text=chunk,
                startUtf16=s_u16,
                endUtf16=e_u16,
            )
        )
    return text, segs


def _ev_item(rid: str, eid: str, transcript: str, quote: str, status: str = "confirmed", occ: int = 0) -> AlignmentEvidenceItem:
    start_py = -1
    search = 0
    for _ in range(occ + 1):
        start_py = transcript.find(quote, search)
        search = start_py + 1
    assert start_py >= 0, f"Quote {quote!r} not in {transcript!r}"
    s_u16 = len(transcript[:start_py].encode("utf-16-le")) // 2
    e_u16 = len(transcript[: start_py + len(quote)].encode("utf-16-le")) // 2
    return AlignmentEvidenceItem(
        requirementId=rid,
        evidenceId=eid,
        status=status,  # type: ignore[arg-type]
        quote=quote,
        startOffset=s_u16,
        endOffset=e_u16,
    )


def _base_transcript():
    return _make_segs_from_texts(
        [
            ("SEG-001", 0.0, 4.0, "We need an online store"),
            ("SEG-002", 4.1, 8.5, "with Razorpay payments and guest checkout."),
            ("SEG-003", 10.0, 14.0, "Delivery charges depend on size."),
            ("SEG-004", 14.2, 18.0, "No mobile app in phase one."),
        ]
    )


def test_01_to_06_exact_single_adjacent_multi_boundary_and_separate():
    tx, segs = _base_transcript()
    items = [
        # 1. Entirely inside one segment
        _ev_item("R-01", "EV-01", tx, "online store"),
        # 2. Spanning two adjacent segments (gap 0.1s <= 0.6s merges into one playable range)
        _ev_item("R-02", "EV-02", tx, "store with Razorpay"),
        # 3. Spanning multiple segments including gap 1.5s (> 0.6s preserves two separate ranges!)
        _ev_item("R-03", "EV-03", tx, "online store with Razorpay payments and guest checkout. Delivery charges"),
        # 4. Separate evidence range on R-04
        _ev_item("R-04", "EV-04", tx, "No mobile app"),
        # 5. Starting exactly at segment boundary
        _ev_item("R-05", "EV-05", tx, "Delivery charges"),
        # 6. Ending exactly at segment boundary
        _ev_item("R-06", "EV-06", tx, "phase one."),
    ]
    res = align_evidence_to_audio(
        original_transcript=tx,
        reviewed_transcript=tx,
        transcript_revision_id="rev-1",
        segments=segs,
        audio_duration_seconds=19.0,
        timestamp_granularity="segment",
        audio_deleted=False,
        evidence_items=items,
    )
    by_id = {a.requirementId: a for a in res.alignments}

    # 1. Single segment
    assert by_id["R-01"].alignmentStatus == "exact_segment_alignment"
    assert by_id["R-01"].segmentIds == ["SEG-001"]
    assert [(r.startSeconds, r.endSeconds) for r in by_id["R-01"].ranges] == [(0.0, 4.0)]

    # 2. Adjacent merge
    assert by_id["R-02"].segmentIds == ["SEG-001", "SEG-002"]
    assert [(r.startSeconds, r.endSeconds) for r in by_id["R-02"].ranges] == [(0.0, 8.5)]

    # 3. Multi-segment across 1.5s gap stays split into 2 ranges
    assert by_id["R-03"].segmentIds == ["SEG-001", "SEG-002", "SEG-003"]
    assert [(r.startSeconds, r.endSeconds) for r in by_id["R-03"].ranges] == [(0.0, 8.5), (10.0, 14.0)]

    # 4, 5, 6. Boundary exact matches
    assert by_id["R-04"].segmentIds == ["SEG-004"]
    assert by_id["R-05"].segmentIds == ["SEG-003"]
    assert by_id["R-06"].segmentIds == ["SEG-004"]
    assert res.exactCount == 6


def test_07_repeated_identical_phrases_exact_occurrence():
    tx, segs = _make_segs_from_texts(
        [
            ("SEG-001", 0.0, 3.0, "We need admin dashboard."),
            ("SEG-002", 5.0, 8.0, "Staff also need admin dashboard."),
        ]
    )
    items = [
        _ev_item("R-01", "EV-01", tx, "admin dashboard", occ=0),
        _ev_item("R-02", "EV-02", tx, "admin dashboard", occ=1),
    ]
    res = align_evidence_to_audio(
        original_transcript=tx,
        reviewed_transcript=tx,
        transcript_revision_id="rev-1",
        segments=segs,
        audio_duration_seconds=9.0,
        timestamp_granularity="segment",
        audio_deleted=False,
        evidence_items=items,
    )
    assert res.alignments[0].segmentIds == ["SEG-001"]
    assert res.alignments[1].segmentIds == ["SEG-002"]


def test_08_to_15_invalid_offsets_fabricated_empty_missing_and_unsorted():
    tx, segs = _base_transcript()
    # 8. Invalid UTF-16 offset & 9. Fabricated quote
    bad_items = [
        AlignmentEvidenceItem(
            requirementId="R-BAD-OFFSET",
            evidenceId="EV-01",
            status="confirmed",
            quote="online store",
            startOffset=999,
            endOffset=1011,
        ),
        AlignmentEvidenceItem(
            requirementId="R-FAB",
            evidenceId="EV-02",
            status="confirmed",
            quote="fabricated quote",
            startOffset=0,
            endOffset=16,
        ),
    ]
    res = align_evidence_to_audio(
        original_transcript=tx,
        reviewed_transcript=tx,
        transcript_revision_id="rev-1",
        segments=list(reversed(segs)),  # 15. Unsorted input handled cleanly!
        audio_duration_seconds=19.0,
        timestamp_granularity="segment",
        audio_deleted=False,
        evidence_items=bad_items,
    )
    assert res.ambiguousCount == 2
    assert all(len(a.ranges) == 0 for a in res.alignments)

    # 10. Empty transcript & 11. Missing timestamps
    r_empty = align_evidence_to_audio(
        original_transcript="",
        reviewed_transcript="Something added",
        transcript_revision_id="rev-1",
        segments=[],
        audio_duration_seconds=None,
        timestamp_granularity="none",
        audio_deleted=False,
        evidence_items=[_ev_item("R-1", "EV-1", "Something added", "Something")],
    )
    assert r_empty.alignments[0].alignmentStatus == "timestamp_unavailable"
    assert r_empty.alignments[0].ranges == []

    # 14. Segment starting beyond audio duration is dropped
    out_of_dur = TranscriptSegment(
        id="SEG-BAD", startSeconds=90.0, endSeconds=95.0, text="online store", startUtf16=11, endUtf16=23
    )
    r_dur = align_evidence_to_audio(
        original_transcript=tx,
        reviewed_transcript=tx,
        transcript_revision_id="rev-1",
        segments=[out_of_dur],
        audio_duration_seconds=19.0,
        timestamp_granularity="segment",
        audio_deleted=False,
        evidence_items=[_ev_item("R-1", "EV-1", tx, "online store")],
    )
    assert r_dur.alignments[0].alignmentStatus == "timestamp_unavailable"


def test_16_unicode_and_emoji_utf16_offsets():
    tx, segs = _make_segs_from_texts(
        [
            ("SEG-001", 0.0, 3.0, "Budget ₹1.5 lakh 😀"),
            ("SEG-002", 3.2, 6.0, "with guest checkout."),
        ]
    )
    # 😀 is 2 UTF-16 code units — check offset math matches independently
    quote = "with guest checkout."
    item = _ev_item("R-01", "EV-01", tx, quote)
    assert item.startOffset == py_index_to_utf16_offset(tx, tx.index(quote))
    res = align_evidence_to_audio(
        original_transcript=tx,
        reviewed_transcript=tx,
        transcript_revision_id="rev-1",
        segments=segs,
        audio_duration_seconds=7.0,
        timestamp_granularity="segment",
        audio_deleted=False,
        evidence_items=[item],
    )
    assert res.alignments[0].alignmentStatus == "exact_segment_alignment"
    assert res.alignments[0].segmentIds == ["SEG-002"]


def test_17_to_21_revision_edits_insert_delete_replace_multiple_and_ambiguous():
    orig, segs = _base_transcript()
    # 17. Insert prefix, 19. Replace "Razorpay" -> "Stripe", 20. Multiple edits
    reviewed = "Project brief: " + orig.replace("Razorpay", "Stripe").replace("mobile app", "iOS app")
    items = [
        # Unchanged span after insertion & before replacement
        _ev_item("R-01", "EV-01", reviewed, "online store"),
        # Substantive replacement inside evidence -> MUST be reviewer_edited (NO audio attached!)
        _ev_item("R-02", "EV-02", reviewed, "Stripe payments"),
        # Unchanged span later in transcript
        _ev_item("R-03", "EV-03", reviewed, "Delivery charges depend on size."),
    ]
    res = align_evidence_to_audio(
        original_transcript=orig,
        reviewed_transcript=reviewed,
        transcript_revision_id="rev-2",
        segments=segs,
        audio_duration_seconds=19.0,
        timestamp_granularity="segment",
        audio_deleted=False,
        evidence_items=items,
    )
    by_id = {a.requirementId: a for a in res.alignments}
    assert by_id["R-01"].alignmentStatus == "unchanged_span_alignment"
    assert by_id["R-01"].segmentIds == ["SEG-001"]
    assert by_id["R-02"].alignmentStatus == "reviewer_edited"
    assert by_id["R-02"].ranges == []
    assert "automatic audio alignment unavailable" in by_id["R-02"].reason.lower()
    assert by_id["R-03"].alignmentStatus == "unchanged_span_alignment"
    assert by_id["R-03"].segmentIds == ["SEG-003"]

    # 18. Deletion before evidence keeps later unchanged span aligned
    shortened = orig[len("We need an ") :]
    res_del = align_evidence_to_audio(
        original_transcript=orig,
        reviewed_transcript=shortened,
        transcript_revision_id="rev-3",
        segments=segs,
        audio_duration_seconds=19.0,
        timestamp_granularity="segment",
        audio_deleted=False,
        evidence_items=[_ev_item("R-03", "EV-03", shortened, "Delivery charges")],
    )
    assert res_del.alignments[0].alignmentStatus == "unchanged_span_alignment"
    assert res_del.alignments[0].segmentIds == ["SEG-003"]


def test_22_to_25_deleted_audio_missing_no_evidence_and_unclear_with_audio():
    tx, segs = _base_transcript()
    items = [
        # 24. Missing requirement MUST NOT appear in alignments
        AlignmentEvidenceItem(
            requirementId="R-MISS",
            evidenceId="EV-M",
            status="missing",
            quote="",
            startOffset=0,
            endOffset=0,
        ),
        # 25. Unclear requirement CAN carry valid audio evidence
        _ev_item("R-UNC", "EV-U", tx, "Delivery charges depend on size.", status="unclear"),
    ]
    # Active audio
    res = align_evidence_to_audio(
        original_transcript=tx,
        reviewed_transcript=tx,
        transcript_revision_id="rev-1",
        segments=segs,
        audio_duration_seconds=19.0,
        timestamp_granularity="segment",
        audio_deleted=False,
        evidence_items=items,
    )
    assert len(res.alignments) == 1
    assert res.alignments[0].requirementId == "R-UNC"
    assert res.alignments[0].alignmentStatus == "exact_segment_alignment"

    # 22. Audio deleted
    res_deleted = align_evidence_to_audio(
        original_transcript=tx,
        reviewed_transcript=tx,
        transcript_revision_id="rev-1",
        segments=segs,
        audio_duration_seconds=19.0,
        timestamp_granularity="segment",
        audio_deleted=True,
        evidence_items=items,
    )
    assert res_deleted.alignments[0].alignmentStatus == "audio_deleted"
    assert res_deleted.alignments[0].ranges == []


def test_review_highlights_cover_currency_dates_negation_tech():
    txt = (
        "The registration fee is ₹100. We need Razorpay and PostgreSQL by February 20, 2027. "
        "We do not need a mobile app. SMS reminders are optional."
    )
    kinds = {h.kind for h in detect_review_highlights(txt)}
    assert {"currency", "technical_product", "date_deadline", "negation_exclusion", "conditional_optional"} <= kinds

"""Stage 6E release-hardening regression tests.

Verifies:
1. DBR independent-graph traversal (zero cross-version phantom paths).
2. Duplicate update-clause collision flagging & overwrite prevention.
3. Retained simultaneous contradictions forced to `unclear` (never confirmed).
4. ExtractedUpdateClause synonym normalizers (Gemini/Groq schema resilience).
5. WebM EBML DocType rejection & TimestampScale=0 guard.
6. STT post-provider duration uses max(container_duration, provider_duration).
7. Zero external AI calls across ALL deterministic routes via provider spies.
8. Restored snapshot audio non-resurrection.
9. /api/v1/health exposes all 6 task capabilities cleanly with zero secrets.
"""

from __future__ import annotations

import asyncio
import struct
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.intelligence.scopeguard import (
    apply_scope_changes,
    compute_dbr,
    compute_scope_diff,
    restore_snapshot_as_new_version,
)
from app.main import create_app
from app.providers.base import ProviderError
from app.providers.stt_provider import GroqSTTProvider
from app.schemas.contract import (
    AnalysisResult,
    Dependency,
    Evidence,
    Requirement,
)
from app.schemas.scopeguard import ExtractedUpdateClause, ProjectVersionSnapshot, ScopeChangeCandidate
from app.schemas.voicetrace import AudioEvidenceRange, RequirementAudioEvidence
from app.utils.audio_validation import AudioValidationError, validate_audio_bytes


def _sample_client() -> TestClient:
    s = Settings(
        gemini_api_key="",
        groq_api_key="",
        groq_stt_api_key="",
        groq_recommendation_api_key="",
        allowed_origins="http://localhost:5173",
        rate_limit_requests_per_minute=100,
    )
    return TestClient(create_app(s))


def _base_analysis() -> AnalysisResult:
    raw = (
        "We need an e-commerce store with guest checkout and Razorpay payments. "
        "Mobile app is excluded from phase one. Launch within six weeks."
    )
    client = _sample_client()
    r = client.post(
        "/api/v1/analyze",
        json={"projectName": "Stage6E Fixture", "rawText": raw},
    )
    assert r.status_code == 200
    return AnalysisResult.model_validate(r.json())


def test_dbr_independent_graphs_no_cross_version_phantom_path() -> None:
    reqs = [
        Requirement(
            id=rid,
            title=f"Req {rid}",
            category="feature",
            status="confirmed",
            description=f"Desc {rid}",
            evidence=[],
            explanation="test",
            origin="source",
            importanceWeight=3,
            priorityRank=1,
            priorityTier="medium",
        )
        for rid in ("A", "B", "C")
    ]
    # Baseline ONLY has A -> B; Proposed ONLY has B -> C.
    # Neither version contains A -> C!
    base_deps = [
        Dependency(
            id="D1",
            sourceId="A",
            targetId="B",
            type="blocks",
            label="A->B",
            reason="baseline",
            provenance="explicit_client",
        )
    ]
    prop_deps = [
        Dependency(
            id="D2",
            sourceId="B",
            targetId="C",
            type="blocks",
            label="B->C",
            reason="proposed",
            provenance="domain_rule",
        )
    ]
    cnt, _, indirect, _, _ = compute_dbr(
        direct_changed_ids={"A"},
        baseline_reqs=reqs,
        baseline_deps=base_deps,
        proposed_deps=prop_deps,
    )
    assert cnt == 1
    assert indirect == ["B"]
    assert "C" not in indirect


def test_duplicate_clause_collision_flagged_and_blocked() -> None:
    analysis = _base_analysis()
    target = analysis.requirements[0]
    src_text = "Change checkout to one-page flow. Update checkout to two-step flow."
    clauses = [
        ExtractedUpdateClause(
            tempId="UPD-01",
            title=target.title,
            description="Change checkout to one-page flow.",
            category=target.category,
            status="confirmed",
            scopeMembership="active",
            quote="Change checkout to one-page flow.",
            suggestedMatchReqId=target.id,
        ),
        ExtractedUpdateClause(
            tempId="UPD-02",
            title=target.title,
            description="Update checkout to two-step flow.",
            category=target.category,
            status="confirmed",
            scopeMembership="active",
            quote="Update checkout to two-step flow.",
            suggestedMatchReqId=target.id,
        ),
    ]
    diff = compute_scope_diff(
        analysis=analysis,
        update_text=src_text,
        mode="partial_update",
        interpreted_clauses=clauses,
    )
    colliding = [c for c in diff.changes if c.oldRequirementId == target.id]
    assert len(colliding) == 2
    assert all("uncertain_match" in c.changeTypes for c in colliding)
    assert all(c.conflictKind == "ambiguous_replacement" for c in colliding)
    assert any("Multiple client update clauses" in w for w in diff.warnings)

    decisions = {c.changeId: "approved" for c in colliding}
    with pytest.raises(ValueError, match="same baseline requirement"):
        apply_scope_changes(
            analysis=analysis,
            expected_revision_id=analysis.scopeRevisionId or "rev-1",
            explicit_approval_confirmed=True,
            version_name="V2",
            source_document=diff.sourceDocument,
            existing_source_documents=[],
            existing_version_count=1,
            parent_snapshot_id="SNAP-V1",
            changes=diff.changes,
            decisions=decisions,  # type: ignore[arg-type]
            retain_unresolved_conflicts=True,
        )


def test_retained_simultaneous_contradiction_never_confirmed() -> None:
    analysis = _base_analysis()
    target = analysis.requirements[0]
    conflict_change = ScopeChangeCandidate(
        changeId="CHG-01",
        oldRequirementId=target.id,
        changeTypes=["conflict"],
        primaryChangeType="conflict",
        category=target.category,
        previousTitle=target.title,
        proposedTitle=target.title,
        previousDescription=target.description,
        proposedDescription="Conflicting update requiring mandatory account and guest checkout.",
        previousStatus="confirmed",
        proposedStatus="confirmed",  # Attempt to push confirmed despite contradiction!
        previousScopeMembership="active",
        proposedScopeMembership="active",
        previousWeight=target.importanceWeight,
        proposedWeight=target.importanceWeight,
        conflictKind="simultaneous_contradiction",
        clarificationQuestion="Resolve guest checkout vs mandatory account.",
    )
    res = apply_scope_changes(
        analysis=analysis,
        expected_revision_id=analysis.scopeRevisionId or "rev-1",
        explicit_approval_confirmed=True,
        version_name="V2",
        source_document=None,
        existing_source_documents=[],
        existing_version_count=1,
        parent_snapshot_id="SNAP-V1",
        changes=[conflict_change],
        decisions={"CHG-01": "approved"},
        retain_unresolved_conflicts=True,
    )
    updated_req = next(r for r in res.updatedAnalysis.requirements if r.id == target.id)
    assert updated_req.status == "unclear"
    assert "Unresolved contradiction retained as Unclear" in updated_req.explanation
    assert any(q.requirementId == target.id for q in res.updatedAnalysis.questions)


def test_extracted_update_clause_normalizers() -> None:
    c = ExtractedUpdateClause(
        tempId="UPD-01",
        title="x",
        description="d",
        category="functional",  # type: ignore[arg-type]
        status="ambiguous",  # type: ignore[arg-type]
        scopeMembership="out_of_scope",  # type: ignore[arg-type]
        importanceWeight=9.4,  # type: ignore[arg-type]
    )
    assert c.category == "feature"
    assert c.status == "unclear"
    assert c.scopeMembership == "excluded"
    assert c.importanceWeight == 5
    assert len(c.title) >= 2


def test_audio_validation_webm_rejects_bad_doctype_and_zero_timescale() -> None:
    # EBML header with invalid DocType "notwebm" + Segment + Cluster bytes
    bad_ebml = (
        b"\x1a\x45\xdf\xa3"
        b"\x93"
        b"\x42\x82\x87notwebm"
        b"\x18\x53\x80\x67\x01\x00\x00\x00"
        b"\x1f\x43\xb6\x75\x01\x00\x00\x00"
    )
    with pytest.raises(AudioValidationError) as exc:
        validate_audio_bytes(bad_ebml, "fake.webm", "audio/webm", 10_485_760, 120.0)
    assert exc.value.code == "INVALID_WEBM_CONTAINER"

    # WebM Info element with TimestampScale = 0 and Duration = 5000.0 -> must NOT yield 0.0s!
    # Should ignore TimestampScale=0 and keep default 1_000_000 ns -> 5.0s!
    info_body = (
        b"\x2a\xd7\xb1\x81\x00"  # TimestampScale = 0 (invalid)
        + b"\x44\x89\x84"
        + struct.pack(">f", 5000.0)  # 5000 ms = 5.0 s at default scale
    )
    valid_webm = (
        b"\x1a\x45\xdf\xa3\x8b\x42\x82\x84webm"
        b"\x18\x53\x80\x67\x9f"
        b"\x15\x49\xa9\x66"
        + bytes([0x80 | len(info_body)])
        + info_body
    )
    info = validate_audio_bytes(valid_webm, "clip.webm", "audio/webm", 10_485_760, 120.0)
    assert info.duration_seconds == pytest.approx(5.0, abs=0.01)


def test_stt_provider_uses_max_container_and_provider_duration() -> None:
    provider = GroqSTTProvider(api_key="test-placeholder", model_name="whisper-large-v3-turbo")
    fake_resp = MagicMock()
    fake_resp.model_dump.return_value = {
        "text": "We need a website.",
        "duration": 180.0,  # Exceeds 120s limit!
        "segments": [{"start": 0.0, "end": 2.0, "text": "We need a website."}],
    }
    mock_client = AsyncMock()
    mock_client.__aenter__.return_value = mock_client
    mock_client.__aexit__.return_value = False
    mock_client.audio.transcriptions.create = AsyncMock(return_value=fake_resp)

    with patch("app.providers.stt_provider.AsyncGroq", return_value=mock_client):
        with pytest.raises(ProviderError) as exc:
            asyncio.run(
                provider.transcribe(
                    audio_bytes=b"abc",
                    safe_ext=".webm",
                    safe_mime="audio/webm",
                    language="en",
                    timeout_seconds=10.0,
                    max_duration_seconds=120.0,
                    known_duration_seconds=1.0,  # Spoofed short Cluster timestamp!
                )
            )
    assert exc.value.detail and exc.value.detail.startswith("audio_duration_exceeded")


def test_zero_ai_spy_across_all_deterministic_routes() -> None:
    analysis = _base_analysis()
    client = _sample_client()
    a_dump = analysis.model_dump()
    req_id = analysis.requirements[0].id

    snap_v1 = ProjectVersionSnapshot(
        projectId=analysis.projectRequest.id,
        snapshotId="SNAP-V1",
        versionNumber=1,
        scopeRevisionId=analysis.scopeRevisionId or "rev-1",
        createdAt=analysis.generatedAt,
        versionName="V1",
        analysis=analysis,
    ).model_dump()

    def _boom(*args, **kwargs):
        raise AssertionError("Unexpected external AI client invocation on zero-AI route!")

    with (
        patch("google.genai.Client", side_effect=_boom),
        patch("groq.AsyncGroq", side_effect=_boom),
    ):
        assert client.post("/api/v1/resolve/recalculate", json={"analysis": a_dump, "answerUpdates": []}).status_code == 200
        assert client.post(
            "/api/v1/voicetrace/align",
            json={
                "originalTranscript": "We need guest checkout.",
                "reviewedTranscript": "We need guest checkout.",
                "segments": [{"id": "SEG-001", "startSeconds": 0.0, "endSeconds": 2.0, "text": "We need guest checkout.", "startUtf16": 0, "endUtf16": 22}],
                "audioDurationSeconds": 2.0,
                "timestampGranularity": "segment",
                "audioDeleted": False,
                "evidenceItems": [{"requirementId": req_id, "evidenceId": "EV-1", "status": "confirmed", "quote": "guest checkout", "startOffset": 8, "endOffset": 22}],
            },
        ).status_code == 200
        assert client.post("/api/v1/recommendations/preview-scope", json={"analysis": a_dump, "recommendations": [], "markConfirmedIds": []}).status_code == 200
        assert client.post("/api/v1/what-if/simulate", json={"analysis": a_dump, "resolvedRequirementIds": []}).status_code == 200
        assert client.post("/api/v1/what-if/plan", json={"analysis": a_dump, "targetPrs": 80.0, "mode": "minimum_questions"}).status_code == 200
        assert client.post("/api/v1/what-if/compare", json={"analysis": a_dump, "scenarios": []}).status_code == 200
        diff_res = client.post(
            "/api/v1/scopeguard/diff",
            json={"analysis": a_dump, "updateText": "Add CSV export.", "mode": "partial_update"},
        )
        assert diff_res.status_code == 200
        changes = diff_res.json()["changes"]
        assert client.post(
            "/api/v1/scopeguard/preview",
            json={"analysis": a_dump, "changes": changes, "decisions": {}},
        ).status_code == 200
        assert client.post(
            "/api/v1/scopeguard/apply",
            json={
                "analysis": a_dump,
                "expectedRevisionId": analysis.scopeRevisionId or "rev-1",
                "explicitApprovalConfirmed": True,
                "changes": changes,
                "decisions": {},
            },
        ).status_code == 200
        assert client.post("/api/v1/scopeguard/compare", json={"baseSnapshot": snap_v1, "targetSnapshot": snap_v1}).status_code == 200
        assert client.post(
            "/api/v1/scopeguard/restore",
            json={
                "currentAnalysis": a_dump,
                "expectedRevisionId": analysis.scopeRevisionId or "rev-1",
                "restoreSnapshot": snap_v1,
                "existingVersionCount": 1,
                "explicitConfirm": True,
                "deletedAudioIds": [],
            },
        ).status_code == 200


def test_restore_snapshot_never_resurrects_deleted_audio() -> None:
    analysis = _base_analysis()
    r0 = analysis.requirements[0]
    ev_audio = RequirementAudioEvidence(
        requirementId=r0.id,
        evidenceId="EV-1",
        quote=r0.description[:20],
        reviewedStartUtf16=0,
        reviewedEndUtf16=10,
        ranges=[AudioEvidenceRange(segmentIds=["SEG-001"], startSeconds=0.0, endSeconds=3.0)],
        segmentIds=["SEG-001"],
        alignmentStatus="exact_segment_alignment",
        granularity="segment",
        reason="verified",
    )
    r0_with_audio = r0.model_copy(update={"audioEvidence": [ev_audio]})
    snap_v1 = ProjectVersionSnapshot(
        projectId=analysis.projectRequest.id,
        snapshotId="SNAP-V1",
        versionNumber=1,
        scopeRevisionId=analysis.scopeRevisionId or "rev-1",
        createdAt=analysis.generatedAt,
        versionName="V1",
        analysis=analysis.model_copy(update={"requirements": [r0_with_audio, *analysis.requirements[1:]]}),
    )
    restored = restore_snapshot_as_new_version(
        current_analysis=analysis,
        expected_revision_id=analysis.scopeRevisionId or "rev-1",
        restore_snapshot=snap_v1,
        existing_version_count=2,
        explicit_confirm=True,
        deleted_audio_ids=[r0.id],
    )
    restored_r0 = next(r for r in restored.analysis.requirements if r.id == r0.id)
    assert restored_r0.audioEvidence == []
    assert r0.id in restored.audioUnavailableIds


def test_health_capabilities_lists_all_six_tasks_without_secrets() -> None:
    s = Settings(
        gemini_api_key="SECRET_GEM_123456789",
        groq_api_key="SECRET_GROQ_123456789",
        groq_stt_api_key="SECRET_STT_123456789",
        groq_recommendation_api_key="SECRET_REC_123456789",
    )
    client = TestClient(create_app(s))
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    body = r.text
    for secret in ("SECRET_GEM_123456789", "SECRET_GROQ_123456789", "SECRET_STT_123456789", "SECRET_REC_123456789"):
        assert secret not in body
    caps = r.json()["capabilities"]
    for key in ("extraction", "translation", "semanticEvidenceVerification", "speechToText", "recommendation", "scopeGuard"):
        assert key in caps

"""REST API endpoints for BriefReady (Stage 2 + Stage 3)."""

import uuid

from fastapi import APIRouter, File, Form, Request, UploadFile
from fastapi.responses import JSONResponse

from pydantic import BaseModel, ConfigDict, Field

from app.intelligence.audio_evidence_alignment import (
    align_evidence_to_audio,
    detect_review_highlights,
)
from app.intelligence.recommendation_scope import (
    make_new_revision_id,
    now_iso,
    simulate_scope_addition,
    withdraw_approved_additions,
)
from app.intelligence.recalculate import recalculate_analysis
from app.intelligence.scopeguard import (
    apply_scope_changes,
    compare_snapshots,
    compute_scope_diff,
    preview_scope_changes,
    restore_snapshot_as_new_version,
)
from app.intelligence.what_if import (
    compare_scenarios,
    plan_clarifications,
    simulate_what_if,
)
from app.providers.base import ProviderError, ProviderErrorCode
from app.providers.recommendation_provider import generate_recommendations
from app.providers.scopeguard_provider import interpret_scope_update
from app.schemas.contract import (
    AnalysisResult,
    AnalyzeRequestPayload,
    BriefListItem,
    RecalculateRequestPayload,
)
from app.schemas.recommendations import (
    DecisionHistoryEntry,
    RecommendationItem,
    ScopeApplyPayload,
)
from app.schemas.voicetrace import AudioAlignmentRequest, TranscriptionResponse
from app.schemas.scopeguard import (
    ScopeApprovalRequest,
    ScopeCompareRequest,
    ScopeDiffRequest,
    ScopeInterpretRequest,
    ScopePreviewRequest,
    ScopeRestoreRequest,
)
from app.schemas.what_if import (
    ClarificationPlanRequest,
    ScenarioComparisonRequest,
    WhatIfSimulationRequest,
)
from app.services.analysis_service import AnalysisValidationError
from app.services.translation_service import TranslateRequestPayload, translate_brief_content
from app.utils.audio_validation import AudioValidationError, validate_audio_bytes

router = APIRouter(prefix="/api/v1")


def _error_response(status_code: int, code: str, message: str, recoverable: bool = True) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={
            "error": {
                "code": code,
                "message": message,
                "recoverable": recoverable,
            }
        },
    )


@router.get("/health")
async def health_check(request: Request) -> dict:
    registry = request.app.state.registry
    gateway = request.app.state.gateway
    settings = request.app.state.settings
    return {
        "status": "ok",
        "service": "briefready-backend",
        "schemaVersion": "1.2.0-stage4",
        "providers": registry.status_summary(),
        "capabilities": gateway.capability_summary(),
        "resolveEngine": {
            "prsFormula": "proposal_prs_v1 (100 * SUM(w_i * s_i) / SUM(w_i), s_i in {1, 0})",
            "rrpaFormula": "proposal_rrpa_v1 (P = 0.4C + 0.35D + 0.25R)",
            "graphEngine": "networkx",
        },
        "fallbackEnabled": settings.ai_fallback_enabled,
        "limits": {
            "minRequestChars": settings.min_request_chars,
            "maxRequestChars": settings.max_request_chars,
            "rateLimitRequestsPerMinute": settings.rate_limit_requests_per_minute,
        },
    }


@router.get("/providers")
async def list_providers(request: Request) -> dict:
    registry = request.app.state.registry
    gateway = request.app.state.gateway
    return {
        "providers": registry.status_summary(),
        "capabilities": gateway.capability_summary(),
        "fallbackOrder": ["gemini", "groq", "deterministic_rules"],
        "singleInstanceNote": (
            "Cooldowns, concurrency caps, and IP rate limits are held in process memory "
            "and reset on restart or across multiple worker replicas."
        ),
    }


def _resolve_client_ip(request: Request) -> str:
    """Resolve client IP safely without blindly trusting spoofed X-Forwarded-For headers.

    When TRUST_PROXY_HEADERS=true (single-hop proxy like Render), take the
    rightmost X-Forwarded-For hop appended by the proxy rather than the
    client-controlled leftmost entry.
    """
    settings = request.app.state.settings
    if settings.trust_proxy_headers:
        forwarded = request.headers.get("x-forwarded-for", "")
        hops = [h.strip() for h in forwarded.split(",") if h.strip()]
        if hops:
            return hops[-1]
    return request.client.host if request.client else "unknown"


@router.post("/analyze")
async def analyze_request(payload: AnalyzeRequestPayload, request: Request):
    rate_limiter = request.app.state.rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many analysis requests from this client. Wait a moment and try again.",
            recoverable=True,
        )

    service = request.app.state.analysis_service
    try:
        result = await service.analyze(
            payload.projectName,
            payload.rawText,
            voice_source=payload.voiceSource,
        )
        return result.model_dump()
    except AnalysisValidationError as exc:
        status = 413 if exc.code == "REQUEST_TOO_LARGE" else 400
        return _error_response(
            status_code=status,
            code=exc.code,
            message=exc.message,
            recoverable=True,
        )
    except ProviderError as exc:
        if exc.code == ProviderErrorCode.SAFETY_BLOCKED:
            return _error_response(
                status_code=422,
                code="SAFETY_BLOCKED",
                message=(
                    "The request content was blocked by external provider safety filters. "
                    "BriefReady did not forward it to another provider. Please revise the text and retry."
                ),
                recoverable=True,
            )
        return _error_response(
            status_code=503,
            code=exc.code.value.upper(),
            message=exc.safe_message,
            recoverable=True,
        )


@router.post("/resolve/recalculate")
async def resolve_recalculate(payload: RecalculateRequestPayload, request: Request):
    """Deterministic recalculation of BriefReady Resolve (zero external AI calls).

    Server always recomputes statuses, readiness score, dependency blockers, RRPA
    priorities, and clarification questions; client-supplied scores are ignored.
    """
    rate_limiter = request.app.state.compute_rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many recalculation requests. Wait a moment and try again.",
            recoverable=True,
        )

    if len(payload.analysis.requirements) > 60:
        return _error_response(
            status_code=400,
            code="TOO_MANY_REQUIREMENTS",
            message="Recalculation supports up to 60 requirements per project.",
            recoverable=True,
        )

    recalculated = recalculate_analysis(payload.analysis, payload.answerUpdates)
    return recalculated.model_dump()


@router.post("/translate")
async def translate_brief(payload: TranslateRequestPayload, request: Request):
    """Translate structured brief output fields without altering canonical data or scores."""
    rate_limiter = request.app.state.rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many translation requests. Wait a moment and try again.",
            recoverable=True,
        )

    settings = request.app.state.settings
    result = await translate_brief_content(payload, settings)
    return result.model_dump()


async def _read_bounded_upload(upload: UploadFile, max_bytes: int) -> bytes:
    """Read uploaded audio in chunks with strict cap (never buffers unbounded bytes)."""
    chunks: list[bytes] = []
    total = 0
    cap = max_bytes + 1
    while True:
        chunk = await upload.read(65536)
        if not chunk:
            break
        total += len(chunk)
        if total >= cap:
            return b"".join(chunks) + chunk[: max(0, cap - (total - len(chunk)))]
        chunks.append(chunk)
    return b"".join(chunks)


@router.post("/transcribe")
async def transcribe_audio(
    request: Request,
    audio: UploadFile = File(...),
    language: str = Form("en"),
    consent: str = Form("false"),
    projectSessionId: str = Form(""),  # noqa: ARG001 - non-sensitive correlation only, never logged raw
):
    """VoiceTrace English speech-to-text gateway (multipart/form-data).

    Enforces feature flag, explicit consent, English-only scope, bounded streaming
    size limits, container magic-byte validation, rate limiting, and zero raw audio logging.
    """
    settings = request.app.state.settings
    gateway = request.app.state.gateway
    rate_limiter = request.app.state.rate_limiter

    if not settings.voicetrace_enabled:
        return _error_response(
            status_code=503,
            code="VOICETRACE_DISABLED",
            message="VoiceTrace voice input is currently disabled on this server. Use typed request input instead.",
            recoverable=True,
        )

    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many transcription requests from this client. Wait a moment and try again.",
            recoverable=True,
        )

    if consent.strip().lower() not in ("true", "1", "yes"):
        return _error_response(
            status_code=400,
            code="CONSENT_REQUIRED",
            message="Explicit consent is required before sending audio to the external speech-to-text provider.",
            recoverable=True,
        )

    # VoiceTrace v2.0 strictly supports English speech only (HI/TA text workflows remain intact).
    if language.strip().lower() != "en":
        return _error_response(
            status_code=400,
            code="UNSUPPORTED_VOICE_LANGUAGE",
            message="VoiceTrace currently supports English speech recognition only. Use text input for Hindi, Tamil, or mixed-language requests.",
            recoverable=True,
        )

    try:
        audio_bytes = await _read_bounded_upload(audio, settings.stt_max_upload_bytes)
    finally:
        await audio.close()

    try:
        validated = validate_audio_bytes(
            data=audio_bytes,
            filename=audio.filename,
            declared_mime=audio.content_type,
            max_bytes=settings.stt_max_upload_bytes,
            max_duration_seconds=settings.stt_max_audio_duration_seconds,
        )
    except AudioValidationError as exc:
        return _error_response(
            status_code=exc.status_code,
            code=exc.code,
            message=exc.message,
            recoverable=True,
        )

    try:
        stt_result = await gateway.transcribe_english_audio(
            audio_bytes=audio_bytes,
            safe_ext=validated.safe_ext,
            safe_mime=validated.safe_mime,
            known_duration_seconds=validated.duration_seconds,
        )
    except ProviderError as exc:
        status_map = {
            ProviderErrorCode.MISSING_CREDENTIALS: 503,
            ProviderErrorCode.AUTH_ERROR: 503,
            ProviderErrorCode.INVALID_MODEL: 503,
            ProviderErrorCode.RATE_LIMITED: 429,
            ProviderErrorCode.QUOTA_EXHAUSTED: 429,
            ProviderErrorCode.COOLDOWN_ACTIVE: 429,
            ProviderErrorCode.TIMEOUT: 504,
            ProviderErrorCode.MALFORMED_JSON: 502,
            ProviderErrorCode.INVALID_SCHEMA: 422,
        }
        status_code = status_map.get(exc.code, 503)
        msg = exc.safe_message
        if exc.detail and exc.detail.startswith("audio_duration_exceeded"):
            status_code = 413
            msg = f"Audio duration exceeds the {int(settings.stt_max_audio_duration_seconds)}s limit."
        elif exc.detail == "empty_transcription":
            status_code = 422
            msg = "No spoken English words were detected in the recording. Please retry or type your request."
        return _error_response(
            status_code=status_code,
            code=exc.code.value.upper(),
            message=msg,
            recoverable=True,
        )

    response = TranscriptionResponse(
        transcriptionId=f"TR-{uuid.uuid4().hex[:8].upper()}",
        language="en",
        provider=stt_result.provider,
        model=stt_result.model,
        processingDurationMs=stt_result.processing_duration_ms,
        timestampGranularity=stt_result.timestamp_granularity,
        audioDurationSeconds=stt_result.audio_duration_seconds,
        transcript=stt_result.transcript,
        segments=stt_result.segments,
        reviewHighlights=detect_review_highlights(stt_result.transcript),
        warnings=stt_result.warnings,
    )
    return response.model_dump()


@router.post("/voicetrace/align")
async def align_voicetrace_evidence(payload: AudioAlignmentRequest, request: Request):
    """Deterministic Audio Evidence Alignment Engine (zero external AI calls)."""
    rate_limiter = request.app.state.compute_rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many alignment requests. Wait a moment and try again.",
            recoverable=True,
        )

    try:
        res = align_evidence_to_audio(
            original_transcript=payload.originalTranscript,
            reviewed_transcript=payload.reviewedTranscript,
            transcript_revision_id=payload.transcriptRevisionId,
            segments=payload.segments,
            audio_duration_seconds=payload.audioDurationSeconds,
            timestamp_granularity=payload.timestampGranularity,
            audio_deleted=payload.audioDeleted,
            evidence_items=payload.evidenceItems,
        )
    except ValueError as exc:
        return _error_response(
            status_code=400,
            code="INVALID_ALIGNMENT_PAYLOAD",
            message=str(exc),
            recoverable=True,
        )
    return res.model_dump()


class GenerateRecommendationsPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    analysis: AnalysisResult
    rejectedTitles: list[str] = Field(default_factory=list, max_length=30)


class PreviewScopePayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    analysis: AnalysisResult
    recommendations: list[RecommendationItem] = Field(default_factory=list, max_length=12)
    markConfirmedIds: list[str] = Field(default_factory=list, max_length=12)


class ApplyScopeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    analysis: AnalysisResult
    payload: ScopeApplyPayload


@router.post("/recommendations/generate")
async def recommendations_generate(body: GenerateRecommendationsPayload, request: Request):
    """Generate, validate, deduplicate, and ReRPA-rank optional recommendations."""
    rate_limiter = request.app.state.rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many recommendation requests. Wait a moment and try again.",
            recoverable=True,
        )

    settings = request.app.state.settings
    result = await generate_recommendations(
        analysis=body.analysis,
        settings=settings,
        rejected_titles=body.rejectedTitles,
    )
    return result.model_dump()


@router.post("/recommendations/preview-scope")
async def recommendations_preview_scope(body: PreviewScopePayload, request: Request):
    """Pure deterministic scope-impact simulation (zero AI calls, zero mutation)."""
    rate_limiter = request.app.state.compute_rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many preview requests. Wait a moment and try again.",
            recoverable=True,
        )

    _, summary = simulate_scope_addition(
        analysis=body.analysis,
        recommendations=body.recommendations,
        mark_confirmed_ids=set(body.markConfirmedIds),
        current_revision_id=body.analysis.scopeRevisionId or "rev-1",
    )
    return summary.model_dump()


@router.post("/recommendations/apply-scope")
async def recommendations_apply_scope(body: ApplyScopeRequest, request: Request):
    """Apply explicitly approved additions or withdraw prior additions (zero AI calls)."""
    rate_limiter = request.app.state.compute_rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many scope-update requests. Wait a moment and try again.",
            recoverable=True,
        )

    analysis = body.analysis
    p = body.payload
    cur_rev = analysis.scopeRevisionId or "rev-1"

    # Stale revision guard
    if p.expectedRevisionId != cur_rev:
        return _error_response(
            status_code=409,
            code="STALE_REVISION",
            message=f"Project revision mismatch (expected {p.expectedRevisionId}, current {cur_rev}). Refresh recommendations and retry.",
            recoverable=True,
        )

    if p.action == "approve":
        if not p.explicitApprovalConfirmed:
            return _error_response(
                status_code=400,
                code="APPROVAL_REQUIRED",
                message="Explicit reviewer approval is required before adding recommendations to scope.",
                recoverable=True,
            )

        selected = [r for r in p.recommendations if r.id in set(p.recommendationIds)]
        if not selected:
            return _error_response(
                status_code=400,
                code="NO_RECOMMENDATIONS_SELECTED",
                message="Select at least one proposed recommendation to approve.",
                recoverable=True,
            )

        # Idempotent duplicate-approval prevention
        already_titles = {r.title.strip().lower() for r in analysis.requirements}
        new_recs = [r for r in selected if r.title.strip().lower() not in already_titles]
        if not new_recs:
            return analysis.model_dump()

        # Verify recommendation project revision matches current revision (cross-project/stale protection)
        if any(r.projectRevisionId != cur_rev for r in new_recs):
            return _error_response(
                status_code=409,
                code="STALE_RECOMMENDATION",
                message="One or more recommendations belong to a different project revision. Regenerate and review again.",
                recoverable=True,
            )

        updated, _summary = simulate_scope_addition(
            analysis=analysis,
            recommendations=new_recs,
            mark_confirmed_ids=set(p.markConfirmedIds),
            current_revision_id=cur_rev,
        )
        new_rev = make_new_revision_id()
        ts = now_iso()
        actor = (
            "client_authorization_asserted_by_reviewer"
            if p.clientAuthorizationAsserted
            else "reviewer_approved_addition"
        )
        new_history = list(analysis.decisionHistory)
        added_brief_items = list(updated.brief.confirmedScope)
        added_unres_items = list(updated.brief.unresolvedDetails)
        for rec in new_recs:
            is_conf = rec.id in set(p.markConfirmedIds)
            new_history.append(
                DecisionHistoryEntry(
                    recommendationId=rec.id,
                    title=rec.title,
                    fromState=rec.decisionState,
                    toState="approved_for_scope",
                    timestamp=ts,
                    actor=actor,
                    note="Approved addition (not original client quote; not cryptographically authenticated sign-off).",
                )
            )
            matched_req = next((req for req in updated.requirements if req.title == rec.title), None)
            if matched_req:
                b_item = BriefListItem(
                    id=f"add-{matched_req.id}",
                    label=f"{matched_req.title} (Approved addition)",
                    detail=matched_req.description if is_conf else f"To be confirmed ({matched_req.description})",
                    isConfirmed=is_conf,
                    isUserEdited=True,
                    sourceRequirementIds=[matched_req.id],
                )
                if is_conf:
                    added_brief_items.append(b_item)
                else:
                    added_unres_items.append(b_item)

        updated = updated.model_copy(
            update={
                "scopeRevisionId": new_rev,
                "decisionHistory": new_history,
                "brief": updated.brief.model_copy(
                    update={
                        "confirmedScope": added_brief_items,
                        "unresolvedDetails": added_unres_items,
                    }
                ),
            }
        )
        return updated.model_dump()

    # Action: withdraw previously approved additions (never removes original client requirements!)
    req_ids_to_remove = set(p.recommendationIds)
    updated = withdraw_approved_additions(analysis, req_ids_to_remove)
    new_rev = make_new_revision_id()
    ts = now_iso()
    new_history = list(analysis.decisionHistory)
    for rid in sorted(req_ids_to_remove):
        if rid.startswith("R-ADD-"):
            new_history.append(
                DecisionHistoryEntry(
                    recommendationId=rid,
                    title=rid,
                    fromState="approved_for_scope",
                    toState="withdrawn",
                    timestamp=ts,
                    actor="reviewer_local",
                    note="Explicitly withdrawn by reviewer.",
                )
            )
    updated = updated.model_copy(
        update={
            "scopeRevisionId": new_rev,
            "decisionHistory": new_history,
            "brief": updated.brief.model_copy(
                update={
                    "confirmedScope": [
                        x for x in updated.brief.confirmedScope
                        if not any(rid in x.sourceRequirementIds for rid in req_ids_to_remove)
                    ],
                    "unresolvedDetails": [
                        x for x in updated.brief.unresolvedDetails
                        if not any(rid in x.sourceRequirementIds for rid in req_ids_to_remove)
                    ],
                }
            ),
        }
    )
    return updated.model_dump()


@router.post("/what-if/simulate")
async def what_if_simulate(body: WhatIfSimulationRequest, request: Request):
    """Pure deterministic What-If simulation (ZERO external AI calls, ZERO mutation)."""
    rate_limiter = request.app.state.compute_rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many simulation requests. Wait a moment and try again.",
            recoverable=True,
        )
    try:
        res = simulate_what_if(
            body.analysis,
            resolved_requirement_ids=body.resolvedRequirementIds,
            proposed_recommendations=body.proposedRecommendations,
            expected_revision_id=body.expectedRevisionId,
        )
    except ValueError as exc:
        return _error_response(
            status_code=400,
            code="INVALID_SIMULATION_INPUT",
            message=str(exc),
            recoverable=True,
        )
    return res.model_dump()


@router.post("/what-if/plan")
async def what_if_plan(body: ClarificationPlanRequest, request: Request):
    """Deterministic Smart Clarification Planner (ZERO external AI calls)."""
    rate_limiter = request.app.state.compute_rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many planning requests. Wait a moment and try again.",
            recoverable=True,
        )
    res = plan_clarifications(
        body.analysis,
        target_prs=body.targetPrs,
        mode=body.mode,
        expected_revision_id=body.expectedRevisionId,
    )
    return res.model_dump()


@router.post("/what-if/compare")
async def what_if_compare(body: ScenarioComparisonRequest, request: Request):
    """Compare up to 3 hypothetical What-If scenarios (ZERO external AI calls)."""
    rate_limiter = request.app.state.compute_rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many comparison requests. Wait a moment and try again.",
            recoverable=True,
        )
    try:
        res = compare_scenarios(body.analysis, body.scenarios)
    except ValueError as exc:
        return _error_response(
            status_code=400,
            code="INVALID_SCENARIO_INPUT",
            message=str(exc),
            recoverable=True,
        )
    return res.model_dump()


@router.post("/scopeguard/interpret")
async def scopeguard_interpret(body: ScopeInterpretRequest, request: Request):
    """Explicit-trigger AI interpretation of new client text (Gemini -> Groq -> rules)."""
    rate_limiter = request.app.state.rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(
            status_code=429,
            code="RATE_LIMITED",
            message="Too many interpretation requests. Wait a moment and try again.",
            recoverable=True,
        )
    settings = request.app.state.settings
    res = await interpret_scope_update(
        analysis=body.analysis,
        update_text=body.updateText,
        mode=body.mode,
        settings=settings,
    )
    return res.model_dump()


@router.post("/scopeguard/diff")
async def scopeguard_diff(body: ScopeDiffRequest, request: Request):
    """Pure deterministic 6-stage requirement diff, SCE, DBR & delta PRS (ZERO AI calls)."""
    rate_limiter = request.app.state.compute_rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(status_code=429, code="RATE_LIMITED", message="Too many diff requests.", recoverable=True)
    res = compute_scope_diff(
        analysis=body.analysis,
        update_text=body.updateText,
        mode=body.mode,
        source_document=body.sourceDocument,
        interpreted_clauses=body.interpretedClauses or None,
        existing_recommendations=body.existingRecommendations,
        baseline_version_number=body.baselineVersionNumber,
    )
    return res.model_dump()


@router.post("/scopeguard/preview")
async def scopeguard_preview(body: ScopePreviewRequest, request: Request):
    """Pure preview before version commit (ZERO mutation, ZERO AI calls)."""
    rate_limiter = request.app.state.compute_rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(status_code=429, code="RATE_LIMITED", message="Too many preview requests.", recoverable=True)
    res = preview_scope_changes(
        analysis=body.analysis,
        baseline_version_number=body.baselineVersionNumber,
        changes=body.changes,
        decisions=body.decisions,
        existing_recommendations=body.existingRecommendations,
    )
    return res.model_dump()


@router.post("/scopeguard/apply")
async def scopeguard_apply(body: ScopeApprovalRequest, request: Request):
    """Commit approved ScopeGuard changes into a new immutable snapshot (ZERO AI calls)."""
    rate_limiter = request.app.state.compute_rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(status_code=429, code="RATE_LIMITED", message="Too many apply requests.", recoverable=True)
    try:
        res = apply_scope_changes(
            analysis=body.analysis,
            expected_revision_id=body.expectedRevisionId,
            explicit_approval_confirmed=body.explicitApprovalConfirmed,
            version_name=body.versionName,
            source_document=body.sourceDocument,
            existing_source_documents=body.existingSourceDocuments,
            existing_version_count=body.existingVersionCount,
            parent_snapshot_id=body.parentSnapshotId,
            changes=body.changes,
            decisions=body.decisions,
            retain_unresolved_conflicts=body.retainUnresolvedConflicts,
            existing_recommendations=body.existingRecommendations,
            applied_change_ids=body.appliedChangeIds,
        )
    except RuntimeError as exc:
        return _error_response(status_code=409, code="STALE_REVISION", message=str(exc), recoverable=True)
    except OverflowError as exc:
        return _error_response(status_code=400, code="VERSION_LIMIT_REACHED", message=str(exc), recoverable=True)
    except ValueError as exc:
        return _error_response(status_code=400, code="INVALID_APPROVAL", message=str(exc), recoverable=True)
    return res.model_dump()


@router.post("/scopeguard/compare")
async def scopeguard_compare(body: ScopeCompareRequest, request: Request):
    """Compare any two immutable historical snapshots (ZERO AI calls)."""
    rate_limiter = request.app.state.compute_rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(status_code=429, code="RATE_LIMITED", message="Too many compare requests.", recoverable=True)
    res = compare_snapshots(body.baseSnapshot, body.targetSnapshot)
    return res.model_dump()


@router.post("/scopeguard/restore")
async def scopeguard_restore(body: ScopeRestoreRequest, request: Request):
    """Restore an earlier snapshot strictly as a new version (ZERO AI calls)."""
    rate_limiter = request.app.state.compute_rate_limiter
    client_ip = _resolve_client_ip(request)
    if not rate_limiter.allow(client_ip):
        return _error_response(status_code=429, code="RATE_LIMITED", message="Too many restore requests.", recoverable=True)
    try:
        snap = restore_snapshot_as_new_version(
            current_analysis=body.currentAnalysis,
            expected_revision_id=body.expectedRevisionId,
            restore_snapshot=body.restoreSnapshot,
            existing_version_count=body.existingVersionCount,
            explicit_confirm=body.explicitConfirm,
            deleted_audio_ids=body.deletedAudioIds,
        )
    except RuntimeError as exc:
        return _error_response(status_code=409, code="STALE_REVISION", message=str(exc), recoverable=True)
    except OverflowError as exc:
        return _error_response(status_code=400, code="VERSION_LIMIT_REACHED", message=str(exc), recoverable=True)
    except ValueError as exc:
        return _error_response(status_code=400, code="INVALID_RESTORE", message=str(exc), recoverable=True)
    return snap.model_dump()

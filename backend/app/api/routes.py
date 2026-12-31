"""REST API endpoints for BriefReady (Stage 2 + Stage 3)."""

import uuid

from fastapi import APIRouter, File, Form, Request, UploadFile
from fastapi.responses import JSONResponse

from app.intelligence.audio_evidence_alignment import (
    align_evidence_to_audio,
    detect_review_highlights,
)
from app.intelligence.recalculate import recalculate_analysis
from app.providers.base import ProviderError, ProviderErrorCode
from app.schemas.contract import AnalyzeRequestPayload, RecalculateRequestPayload
from app.schemas.voicetrace import AudioAlignmentRequest, TranscriptionResponse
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
    rate_limiter = request.app.state.rate_limiter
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
    rate_limiter = request.app.state.rate_limiter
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

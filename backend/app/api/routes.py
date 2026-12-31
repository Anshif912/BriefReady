"""REST API endpoints for BriefReady (Stage 2 + Stage 3)."""

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.intelligence.recalculate import recalculate_analysis
from app.providers.base import ProviderError, ProviderErrorCode
from app.schemas.contract import AnalyzeRequestPayload, RecalculateRequestPayload
from app.services.analysis_service import AnalysisValidationError
from app.services.translation_service import TranslateRequestPayload, translate_brief_content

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
    settings = request.app.state.settings
    return {
        "status": "ok",
        "service": "briefready-backend",
        "schemaVersion": "1.2.0-stage4",
        "providers": registry.status_summary(),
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
    return {
        "providers": registry.status_summary(),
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
        result = await service.analyze(payload.projectName, payload.rawText)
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

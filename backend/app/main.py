"""FastAPI application factory for BriefReady backend."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import router as api_v1_router
from app.config import Settings, get_settings
from app.providers.ai_gateway import TaskGateway
from app.providers.registry import ProviderRegistry
from app.services.analysis_service import AnalysisService
from app.utils.security import InMemoryRateLimiter, redact_secrets

# Configure minimal metadata-only logging; NEVER log raw client requests or API keys.
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("briefready")


def create_app(settings_override: Settings | None = None) -> FastAPI:
    settings = settings_override or get_settings()
    app = FastAPI(
        title="BriefReady API",
        version="2.0.0",
        description="BriefReady v2.0 — Explainable Project Requirement Intelligence API (Resolve, VoiceTrace, Recommend, What-If Lab, ScopeGuard).",
    )

    registry = ProviderRegistry(settings)
    app.state.settings = settings
    app.state.registry = registry
    app.state.gateway = TaskGateway(settings, registry)
    app.state.analysis_service = AnalysisService(settings, registry)
    app.state.rate_limiter = InMemoryRateLimiter(
        max_requests=settings.rate_limit_requests_per_minute,
        window_seconds=60.0,
    )
    # Dedicated higher limit for zero-AI deterministic compute routes so rapid
    # What-If checkbox toggling never consumes the external AI-endpoint quota.
    app.state.compute_rate_limiter = InMemoryRateLimiter(
        max_requests=120,
        window_seconds=60.0,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):  # noqa: ARG001
        return JSONResponse(
            status_code=400,
            content={
                "error": {
                    "code": "INVALID_PAYLOAD",
                    "message": "Request payload is invalid. Provide a valid projectName and rawText.",
                    "recoverable": True,
                }
            },
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):  # noqa: ARG001
        safe_msg = redact_secrets(type(exc).__name__, settings.secret_values())
        logger.error("Unhandled server error type=%s", safe_msg)
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": "An unexpected server error occurred. Please retry.",
                    "recoverable": True,
                }
            },
        )

    app.include_router(api_v1_router)
    return app


app = create_app()

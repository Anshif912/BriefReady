"""Common provider interface and typed error hierarchy."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
from enum import Enum
from typing import Optional

from app.schemas.contract import AIProvider, AnalysisMode
from app.schemas.extraction import RawExtractionPayload


class ProviderErrorCode(str, Enum):
    MISSING_CREDENTIALS = "missing_credentials"
    AUTH_ERROR = "auth_error"
    INVALID_MODEL = "invalid_model"
    RATE_LIMITED = "rate_limited"
    QUOTA_EXHAUSTED = "quota_exhausted"
    TIMEOUT = "timeout"
    NETWORK_ERROR = "network_error"
    SERVICE_UNAVAILABLE = "service_unavailable"
    MALFORMED_JSON = "malformed_json"
    INVALID_SCHEMA = "invalid_schema"
    SAFETY_BLOCKED = "safety_blocked"
    COOLDOWN_ACTIVE = "cooldown_active"
    BUDGET_EXHAUSTED = "budget_exhausted"
    UNKNOWN_ERROR = "unknown_error"


SAFE_ERROR_MESSAGES: dict[ProviderErrorCode, str] = {
    ProviderErrorCode.MISSING_CREDENTIALS: "Provider credentials are not configured on the server.",
    ProviderErrorCode.AUTH_ERROR: "Provider authentication failed; verify server credentials.",
    ProviderErrorCode.INVALID_MODEL: "Configured AI model identifier is unavailable or invalid.",
    ProviderErrorCode.RATE_LIMITED: "Provider rate limit was reached temporarily.",
    ProviderErrorCode.QUOTA_EXHAUSTED: "Provider quota has been exhausted for the current period.",
    ProviderErrorCode.TIMEOUT: "Provider request timed out before returning a response.",
    ProviderErrorCode.NETWORK_ERROR: "Network communication with the AI provider failed.",
    ProviderErrorCode.SERVICE_UNAVAILABLE: "The AI provider service is temporarily unavailable.",
    ProviderErrorCode.MALFORMED_JSON: "Provider returned malformed JSON output.",
    ProviderErrorCode.INVALID_SCHEMA: "Provider output did not satisfy the required extraction schema.",
    ProviderErrorCode.SAFETY_BLOCKED: "Request content was blocked by provider safety filters.",
    ProviderErrorCode.COOLDOWN_ACTIVE: "Provider is temporarily paused following a recent failure or quota limit.",
    ProviderErrorCode.BUDGET_EXHAUSTED: "Total analysis time budget was exhausted before completing this step.",
    ProviderErrorCode.UNKNOWN_ERROR: "Provider could not complete the extraction request.",
}


class ProviderError(Exception):
    """Typed error safe to map into user-facing status/fallback telemetry."""

    def __init__(
        self,
        provider: AIProvider,
        code: ProviderErrorCode,
        retryable: bool = False,
        activates_cooldown: bool = False,
        detail: Optional[str] = None,
    ) -> None:
        self.provider = provider
        self.code = code
        self.retryable = retryable
        self.activates_cooldown = activates_cooldown
        self.safe_message = SAFE_ERROR_MESSAGES[code]
        # Internal short diagnostic only (never expose raw provider exception or secrets externally)
        self.detail = detail
        super().__init__(self.safe_message)


@dataclass(frozen=True)
class RawProviderResult:
    """Raw structured text returned by a provider prior to strict Pydantic validation."""

    provider: AIProvider
    mode: AnalysisMode
    model_used: str
    raw_json_text: str


@dataclass(frozen=True)
class ValidatedExtractionResult:
    """Validated canonical extraction payload from any provider."""

    provider: AIProvider
    mode: AnalysisMode
    model_used: str
    payload: RawExtractionPayload


class BaseExtractionProvider(ABC):
    """Provider-independent extraction interface."""

    provider_id: AIProvider
    mode: AnalysisMode
    model_name: str

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True when the provider has everything needed to serve requests."""

    @abstractmethod
    async def extract_raw(
        self,
        project_name: str,
        raw_text: str,
        timeout_seconds: float,
        repair_feedback: Optional[str] = None,
    ) -> RawProviderResult:
        """Perform extraction and return raw JSON text (or raise ProviderError)."""

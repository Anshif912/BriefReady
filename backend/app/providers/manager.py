"""Controlled multi-provider fallback orchestrator.

Sequence: Primary (Gemini) -> Secondary (Groq) -> Emergency fallback (Deterministic Python rules).

Guarantees:
- Bounded retries with exponential backoff + jitter for transient failures only.
- No retry storms on invalid credentials, invalid model IDs, or quota exhaustion.
- Provider safety blocks NEVER forward blocked content to another external provider.
- At most 1 bounded corrective attempt on malformed JSON/schema mismatch within time budget.
- Enforces an overall request deadline (`ai_total_timeout_seconds`) and concurrency cap.
- Single-instance in-memory cooldowns (reset on restart; not shared across replicas).
"""

import asyncio
import json
import random
import time
from dataclasses import dataclass
from typing import Dict, List, Optional

from pydantic import ValidationError

from app.config import Settings
from app.providers.base import (
    BaseExtractionProvider,
    ProviderError,
    ProviderErrorCode,
    ValidatedExtractionResult,
)
from app.schemas.contract import AIProvider, ProviderAttemptInfo
from app.schemas.extraction import RawExtractionPayload


@dataclass(frozen=True)
class ManagerOutcome:
    result: ValidatedExtractionResult
    attempts: List[ProviderAttemptInfo]
    fallback_used: bool
    fallback_reason: Optional[str]
    degraded_reason: Optional[str]
    total_duration_ms: int


class ProviderCooldownTracker:
    """In-memory per-provider cooldown state (single-instance)."""

    def __init__(self, cooldown_seconds: float) -> None:
        self._cooldown_seconds = cooldown_seconds
        self._until: Dict[AIProvider, float] = {}

    def is_cooling_down(self, provider: AIProvider) -> bool:
        deadline = self._until.get(provider)
        if deadline is None:
            return False
        if time.monotonic() >= deadline:
            del self._until[provider]
            return False
        return True

    def remaining_seconds(self, provider: AIProvider) -> float:
        deadline = self._until.get(provider)
        if deadline is None:
            return 0.0
        return max(0.0, deadline - time.monotonic())

    def trip(self, provider: AIProvider) -> None:
        self._until[provider] = time.monotonic() + self._cooldown_seconds

    def clear(self) -> None:
        self._until.clear()


class ProviderManager:
    def __init__(
        self,
        settings: Settings,
        primary: BaseExtractionProvider,
        secondary: BaseExtractionProvider,
        fallback: BaseExtractionProvider,
        cooldown_tracker: Optional[ProviderCooldownTracker] = None,
    ) -> None:
        self._settings = settings
        self._primary = primary
        self._secondary = secondary
        self._fallback = fallback
        self._cooldowns = cooldown_tracker or ProviderCooldownTracker(
            cooldown_seconds=settings.ai_provider_cooldown_seconds
        )
        self._semaphore = asyncio.Semaphore(settings.ai_max_concurrent_requests)

    @property
    def cooldowns(self) -> ProviderCooldownTracker:
        return self._cooldowns

    async def extract(self, project_name: str, raw_text: str) -> ManagerOutcome:
        started_at = time.monotonic()
        deadline = started_at + self._settings.ai_total_timeout_seconds
        attempts: List[ProviderAttemptInfo] = []
        external_providers = [self._primary, self._secondary]
        last_failure_reason: Optional[str] = None
        safety_blocked_seen = False

        async with self._semaphore:
            for provider in external_providers:
                if not provider.is_configured():
                    attempts.append(
                        ProviderAttemptInfo(
                            provider=provider.provider_id,
                            outcome="skipped",
                            durationMs=0,
                            errorCode=ProviderErrorCode.MISSING_CREDENTIALS.value,
                            note="API key not configured on server.",
                        )
                    )
                    if last_failure_reason is None:
                        last_failure_reason = "No external AI provider credentials are configured."
                    continue

                if self._cooldowns.is_cooling_down(provider.provider_id):
                    remaining = int(round(self._cooldowns.remaining_seconds(provider.provider_id)))
                    attempts.append(
                        ProviderAttemptInfo(
                            provider=provider.provider_id,
                            outcome="skipped",
                            durationMs=0,
                            errorCode=ProviderErrorCode.COOLDOWN_ACTIVE.value,
                            note=f"Cooling down for approximately {remaining}s.",
                        )
                    )
                    last_failure_reason = f"{provider.provider_id} is temporarily in cooldown."
                    continue

                remaining_budget = deadline - time.monotonic()
                if remaining_budget <= 0.25:
                    attempts.append(
                        ProviderAttemptInfo(
                            provider=provider.provider_id,
                            outcome="skipped",
                            durationMs=0,
                            errorCode=ProviderErrorCode.BUDGET_EXHAUSTED.value,
                            note="Overall analysis time budget reached.",
                        )
                    )
                    last_failure_reason = "Total analysis time budget was exhausted."
                    break

                provider_started = time.monotonic()
                try:
                    validated, attempt_ms = await self._run_provider_with_policy(
                        provider=provider,
                        project_name=project_name,
                        raw_text=raw_text,
                        deadline=deadline,
                    )
                    attempts.append(
                        ProviderAttemptInfo(
                            provider=provider.provider_id,
                            outcome="succeeded",
                            durationMs=attempt_ms,
                            note=f"Model: {validated.model_used}",
                        )
                    )
                    fallback_used = provider.provider_id != self._primary.provider_id
                    return ManagerOutcome(
                        result=validated,
                        attempts=attempts,
                        fallback_used=fallback_used,
                        fallback_reason=last_failure_reason if fallback_used else None,
                        degraded_reason=None,
                        total_duration_ms=int((time.monotonic() - started_at) * 1000),
                    )
                except ProviderError as err:
                    attempts.append(
                        ProviderAttemptInfo(
                            provider=provider.provider_id,
                            outcome="failed",
                            durationMs=int((time.monotonic() - provider_started) * 1000),
                            errorCode=err.code.value,
                            note=err.safe_message,
                        )
                    )
                    if err.activates_cooldown:
                        self._cooldowns.trip(provider.provider_id)

                    last_failure_reason = err.safe_message

                    # Safety policy compliance: DO NOT forward blocked content to another external AI provider.
                    if err.code == ProviderErrorCode.SAFETY_BLOCKED:
                        safety_blocked_seen = True
                        break

            if not self._settings.ai_fallback_enabled:
                raise ProviderError(
                    provider=self._primary.provider_id,
                    code=ProviderErrorCode.SAFETY_BLOCKED
                    if safety_blocked_seen
                    else ProviderErrorCode.SERVICE_UNAVAILABLE,
                    detail="All AI providers failed and fallback is disabled.",
                )

            if safety_blocked_seen:
                # Raise typed safety block so API never silently attempts to bypass restrictions.
                raise ProviderError(
                    provider=self._primary.provider_id,
                    code=ProviderErrorCode.SAFETY_BLOCKED,
                    detail="Blocked content was not forwarded to another provider.",
                )

            # Emergency deterministic fallback
            fb_start = time.monotonic()
            fb_raw = await self._fallback.extract_raw(
                project_name=project_name,
                raw_text=raw_text,
                timeout_seconds=max(1.0, deadline - time.monotonic()),
            )
            fb_payload = _parse_and_validate_json(self._fallback.provider_id, fb_raw.raw_json_text)
            fb_ms = int((time.monotonic() - fb_start) * 1000)
            attempts.append(
                ProviderAttemptInfo(
                    provider=self._fallback.provider_id,
                    outcome="succeeded",
                    durationMs=fb_ms,
                    note="Deterministic rule-based fallback executed.",
                )
            )
            degraded_msg = (
                f"{last_failure_reason or 'External AI providers were unavailable.'} "
                "Using limited deterministic rule-based extraction; please review carefully."
            )
            return ManagerOutcome(
                result=ValidatedExtractionResult(
                    provider=self._fallback.provider_id,
                    mode=self._fallback.mode,
                    model_used=self._fallback.model_name,
                    payload=fb_payload,
                ),
                attempts=attempts,
                fallback_used=True,
                fallback_reason=last_failure_reason,
                degraded_reason=degraded_msg,
                total_duration_ms=int((time.monotonic() - started_at) * 1000),
            )

    async def _run_provider_with_policy(
        self,
        provider: BaseExtractionProvider,
        project_name: str,
        raw_text: str,
        deadline: float,
    ) -> tuple[ValidatedExtractionResult, int]:
        start = time.monotonic()
        max_transient_attempts = 1 + self._settings.ai_max_retries
        repair_attempted = False
        repair_feedback: Optional[str] = None
        transient_attempt = 0

        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0.2:
                raise ProviderError(
                    provider=provider.provider_id,
                    code=ProviderErrorCode.BUDGET_EXHAUSTED,
                    retryable=False,
                )
            per_call_timeout = min(self._settings.ai_request_timeout_seconds, remaining)

            try:
                raw_result = await provider.extract_raw(
                    project_name=project_name,
                    raw_text=raw_text,
                    timeout_seconds=per_call_timeout,
                    repair_feedback=repair_feedback,
                )
            except ProviderError as err:
                if err.retryable and transient_attempt < max_transient_attempts - 1:
                    transient_attempt += 1
                    backoff = _compute_backoff_seconds(transient_attempt)
                    if deadline - time.monotonic() > backoff + 0.5:
                        await asyncio.sleep(backoff)
                        continue
                raise

            # Validate structured JSON strictly with Pydantic
            try:
                payload = _parse_and_validate_json(provider.provider_id, raw_result.raw_json_text)
                return (
                    ValidatedExtractionResult(
                        provider=raw_result.provider,
                        mode=raw_result.mode,
                        model_used=raw_result.model_used,
                        payload=payload,
                    ),
                    int((time.monotonic() - start) * 1000),
                )
            except ProviderError as val_err:
                # Allow at most 1 bounded corrective attempt for malformed JSON / schema mismatch
                if (
                    not repair_attempted
                    and val_err.code in (ProviderErrorCode.MALFORMED_JSON, ProviderErrorCode.INVALID_SCHEMA)
                    and deadline - time.monotonic() > 2.0
                ):
                    repair_attempted = True
                    repair_feedback = val_err.detail or val_err.safe_message
                    continue
                raise


def _parse_and_validate_json(provider_id: AIProvider, raw_json_text: str) -> RawExtractionPayload:
    text = raw_json_text.strip()
    # Handle accidental markdown code fence wrapper without using eval
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()

    try:
        parsed = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ProviderError(
            provider=provider_id,
            code=ProviderErrorCode.MALFORMED_JSON,
            retryable=False,
            activates_cooldown=False,
            detail=f"JSONDecodeError at pos {exc.pos}",
        ) from exc

    try:
        return RawExtractionPayload.model_validate(parsed)
    except ValidationError as exc:
        first_err = exc.errors()[0] if exc.errors() else {}
        loc = ".".join(str(p) for p in first_err.get("loc", ()))
        msg = str(first_err.get("msg", "schema mismatch"))
        raise ProviderError(
            provider=provider_id,
            code=ProviderErrorCode.INVALID_SCHEMA,
            retryable=False,
            activates_cooldown=False,
            detail=f"{loc}: {msg}"[:200],
        ) from exc


def _compute_backoff_seconds(attempt: int) -> float:
    base = 0.35 * (2 ** (attempt - 1))
    jitter = random.uniform(0.05, 0.25)
    return min(base + jitter, 2.0)

"""Tests for ProviderManager fallback, retry, cooldown, deadline, repair, and safety rules."""

import asyncio
from typing import Optional

import pytest

from app.config import Settings
from app.providers.base import (
    BaseExtractionProvider,
    ProviderError,
    ProviderErrorCode,
    RawProviderResult,
)
from app.providers.manager import ProviderManager
from app.providers.rule_based_provider import RuleBasedProvider
from app.schemas.contract import AIProvider, AnalysisMode
from tests.conftest import make_valid_payload


class StubProvider(BaseExtractionProvider):
    def __init__(
        self,
        provider_id: AIProvider,
        mode: AnalysisMode,
        responses: list[RawProviderResult | ProviderError],
        configured: bool = True,
        delay_seconds: float = 0.0,
    ) -> None:
        self.provider_id = provider_id
        self.mode = mode
        self.model_name = f"{provider_id}-stub-model"
        self._responses = list(responses)
        self._configured = configured
        self._delay = delay_seconds
        self.call_count = 0
        self.seen_repair_feedback: list[Optional[str]] = []

    def is_configured(self) -> bool:
        return self._configured

    async def extract_raw(
        self,
        project_name: str,  # noqa: ARG002
        raw_text: str,  # noqa: ARG002
        timeout_seconds: float,
        repair_feedback: Optional[str] = None,
    ) -> RawProviderResult:
        self.call_count += 1
        self.seen_repair_feedback.append(repair_feedback)
        if self._delay > 0:
            await asyncio.sleep(min(self._delay, timeout_seconds + 0.05))
        if self._delay > timeout_seconds:
            raise ProviderError(self.provider_id, ProviderErrorCode.TIMEOUT, retryable=True)
        item = self._responses.pop(0) if self._responses else ProviderError(
            self.provider_id, ProviderErrorCode.SERVICE_UNAVAILABLE
        )
        if isinstance(item, Exception):
            raise item
        return item


async def test_gemini_success_does_not_call_groq(base_settings: Settings):
    primary = StubProvider(
        "gemini",
        "ai_assisted",
        [RawProviderResult("gemini", "ai_assisted", "gemini-3.5-flash-lite", make_valid_payload())],
    )
    secondary = StubProvider("groq", "ai_assisted", [])
    manager = ProviderManager(base_settings, primary, secondary, RuleBasedProvider())

    outcome = await manager.extract("Bakery", "We need a menu catalogue with product photos and prices.")
    assert outcome.result.provider == "gemini"
    assert outcome.result.mode == "ai_assisted"
    assert outcome.fallback_used is False
    assert primary.call_count == 1
    assert secondary.call_count == 0


async def test_gemini_quota_exhausted_falls_back_to_groq_and_trips_cooldown(base_settings: Settings):
    primary = StubProvider(
        "gemini",
        "ai_assisted",
        [ProviderError("gemini", ProviderErrorCode.QUOTA_EXHAUSTED, retryable=False, activates_cooldown=True)],
    )
    secondary = StubProvider(
        "groq",
        "ai_assisted",
        [
            RawProviderResult("groq", "ai_assisted", "openai/gpt-oss-20b", make_valid_payload()),
            RawProviderResult("groq", "ai_assisted", "openai/gpt-oss-20b", make_valid_payload()),
        ],
    )
    manager = ProviderManager(base_settings, primary, secondary, RuleBasedProvider())

    first = await manager.extract("Bakery", "We need a menu catalogue with product photos and prices.")
    assert first.result.provider == "groq"
    assert first.fallback_used is True
    assert manager.cooldowns.is_cooling_down("gemini") is True
    assert primary.call_count == 1

    # Second call skips Gemini cleanly without burning quota while in cooldown!
    second = await manager.extract("Bakery", "We need a menu catalogue with product photos and prices.")
    assert second.result.provider == "groq"
    assert primary.call_count == 1
    assert any(a.errorCode == "cooldown_active" for a in second.attempts)


async def test_gemini_timeout_retries_bounded_then_falls_back_to_groq(base_settings: Settings):
    primary = StubProvider(
        "gemini",
        "ai_assisted",
        [
            ProviderError("gemini", ProviderErrorCode.TIMEOUT, retryable=True),
            ProviderError("gemini", ProviderErrorCode.TIMEOUT, retryable=True),
        ],
    )
    secondary = StubProvider(
        "groq",
        "ai_assisted",
        [RawProviderResult("groq", "ai_assisted", "openai/gpt-oss-20b", make_valid_payload())],
    )
    manager = ProviderManager(base_settings, primary, secondary, RuleBasedProvider())

    outcome = await manager.extract("Bakery", "We need a menu catalogue with product photos and prices.")
    # ai_max_retries=1 => initial attempt + 1 retry = 2 total calls
    assert primary.call_count == 2
    assert secondary.call_count == 1
    assert outcome.result.provider == "groq"
    assert outcome.fallback_used is True


async def test_invalid_credentials_does_not_retry(base_settings: Settings):
    primary = StubProvider(
        "gemini",
        "ai_assisted",
        [ProviderError("gemini", ProviderErrorCode.AUTH_ERROR, retryable=False, activates_cooldown=True)],
    )
    secondary = StubProvider(
        "groq",
        "ai_assisted",
        [RawProviderResult("groq", "ai_assisted", "openai/gpt-oss-20b", make_valid_payload())],
    )
    manager = ProviderManager(base_settings, primary, secondary, RuleBasedProvider())

    outcome = await manager.extract("Bakery", "We need a menu catalogue with product photos and prices.")
    assert primary.call_count == 1
    assert outcome.result.provider == "groq"


async def test_both_providers_unavailable_falls_back_to_rules(base_settings: Settings):
    primary = StubProvider(
        "gemini",
        "ai_assisted",
        [ProviderError("gemini", ProviderErrorCode.SERVICE_UNAVAILABLE, retryable=False, activates_cooldown=True)],
    )
    secondary = StubProvider(
        "groq",
        "ai_assisted",
        [ProviderError("groq", ProviderErrorCode.SERVICE_UNAVAILABLE, retryable=False, activates_cooldown=True)],
    )
    manager = ProviderManager(base_settings, primary, secondary, RuleBasedProvider())

    outcome = await manager.extract(
        "Bakery", "We need a modern bakery website with a menu catalogue and pickup form ASAP."
    )
    assert outcome.result.provider == "deterministic_rules"
    assert outcome.result.mode == "rule_based"
    assert outcome.fallback_used is True
    assert outcome.degraded_reason is not None


async def test_missing_credentials_uses_rule_based_cleanly():
    settings = Settings(_env_file=None, gemini_api_key="", groq_api_key="", ai_fallback_enabled=True)
    primary = StubProvider("gemini", "ai_assisted", [], configured=False)
    secondary = StubProvider("groq", "ai_assisted", [], configured=False)
    manager = ProviderManager(settings, primary, secondary, RuleBasedProvider())

    outcome = await manager.extract(
        "Portfolio", "I need a clean freelance portfolio website with case study pages and a contact form."
    )
    assert primary.call_count == 0
    assert secondary.call_count == 0
    assert outcome.result.provider == "deterministic_rules"
    assert outcome.result.mode == "rule_based"


async def test_malformed_json_gets_one_bounded_repair_attempt(base_settings: Settings):
    primary = StubProvider(
        "gemini",
        "ai_assisted",
        [
            RawProviderResult("gemini", "ai_assisted", "gemini-3.5-flash-lite", "{not-valid-json"),
            RawProviderResult("gemini", "ai_assisted", "gemini-3.5-flash-lite", make_valid_payload()),
        ],
    )
    secondary = StubProvider("groq", "ai_assisted", [])
    manager = ProviderManager(base_settings, primary, secondary, RuleBasedProvider())

    outcome = await manager.extract("Bakery", "We need a menu catalogue with product photos and prices.")
    assert primary.call_count == 2
    assert primary.seen_repair_feedback[0] is None
    assert primary.seen_repair_feedback[1] is not None
    assert outcome.result.provider == "gemini"
    assert secondary.call_count == 0


async def test_invalid_schema_after_repair_falls_back_to_groq(base_settings: Settings):
    bad_schema = '{"project_domain": "ecommerce", "unexpected_key": 123}'
    primary = StubProvider(
        "gemini",
        "ai_assisted",
        [
            RawProviderResult("gemini", "ai_assisted", "gemini-3.5-flash-lite", bad_schema),
            RawProviderResult("gemini", "ai_assisted", "gemini-3.5-flash-lite", bad_schema),
        ],
    )
    secondary = StubProvider(
        "groq",
        "ai_assisted",
        [RawProviderResult("groq", "ai_assisted", "openai/gpt-oss-20b", make_valid_payload())],
    )
    manager = ProviderManager(base_settings, primary, secondary, RuleBasedProvider())

    outcome = await manager.extract("Bakery", "We need a menu catalogue with product photos and prices.")
    assert primary.call_count == 2  # initial + 1 repair attempt, no infinite loop
    assert outcome.result.provider == "groq"
    assert outcome.fallback_used is True


async def test_overall_deadline_enforced():
    tight_settings = Settings(
        _env_file=None,
        gemini_api_key="test-key-123456",
        groq_api_key="test-key-654321",
        ai_request_timeout_seconds=1.0,
        ai_total_timeout_seconds=2.0,
        ai_max_retries=0,
        ai_fallback_enabled=True,
    )
    primary = StubProvider("gemini", "ai_assisted", [], delay_seconds=3.0)
    secondary = StubProvider("groq", "ai_assisted", [], delay_seconds=3.0)
    manager = ProviderManager(tight_settings, primary, secondary, RuleBasedProvider())

    outcome = await manager.extract("Slow test", "We need a simple mobile app for booking clinic appointments.")
    assert outcome.total_duration_ms < 2900
    assert outcome.result.provider == "deterministic_rules"


async def test_safety_block_does_not_forward_to_groq(base_settings: Settings):
    primary = StubProvider(
        "gemini",
        "ai_assisted",
        [ProviderError("gemini", ProviderErrorCode.SAFETY_BLOCKED, retryable=False)],
    )
    secondary = StubProvider(
        "groq",
        "ai_assisted",
        [RawProviderResult("groq", "ai_assisted", "openai/gpt-oss-20b", make_valid_payload())],
    )
    manager = ProviderManager(base_settings, primary, secondary, RuleBasedProvider())

    with pytest.raises(ProviderError) as exc_info:
        await manager.extract("Blocked", "Simulated blocked request text exceeding twenty characters.")
    assert exc_info.value.code == ProviderErrorCode.SAFETY_BLOCKED
    assert secondary.call_count == 0

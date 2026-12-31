"""Opt-in live AI provider smoke tests.

Skipped automatically unless RUN_LIVE_PROVIDER_TESTS=1 and provider keys exist.
"""

import os

import pytest

from app.config import get_settings
from app.providers.gemini_provider import GeminiProvider
from app.providers.groq_provider import GroqProvider
from app.providers.manager import _parse_and_validate_json

pytestmark = pytest.mark.live

LIVE_ENABLED = os.getenv("RUN_LIVE_PROVIDER_TESTS") == "1"


@pytest.mark.skipif(not LIVE_ENABLED, reason="Set RUN_LIVE_PROVIDER_TESTS=1 to run live smoke tests.")
async def test_live_gemini_smoke():
    settings = get_settings()
    if not settings.has_gemini_key:
        pytest.skip("GEMINI_API_KEY is not configured.")
    provider = GeminiProvider(settings.gemini_key_value, settings.gemini_model, settings.ai_max_output_tokens)
    raw = await provider.extract_raw(
        "Smoke Bakery",
        "We need a bakery website with a product menu and pickup form. Launch ASAP. Budget is tight.",
        timeout_seconds=settings.ai_request_timeout_seconds,
    )
    payload = _parse_and_validate_json("gemini", raw.raw_json_text)
    assert len(payload.requirements) >= 1


@pytest.mark.skipif(not LIVE_ENABLED, reason="Set RUN_LIVE_PROVIDER_TESTS=1 to run live smoke tests.")
async def test_live_groq_smoke():
    settings = get_settings()
    if not settings.has_groq_key:
        pytest.skip("GROQ_API_KEY is not configured.")
    provider = GroqProvider(settings.groq_key_value, settings.groq_model, settings.ai_max_output_tokens)
    raw = await provider.extract_raw(
        "Smoke Bakery",
        "We need a bakery website with a product menu and pickup form. Launch ASAP. Budget is tight.",
        timeout_seconds=settings.ai_request_timeout_seconds,
    )
    payload = _parse_and_validate_json("groq", raw.raw_json_text)
    assert len(payload.requirements) >= 1

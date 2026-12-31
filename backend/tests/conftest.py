"""Shared pytest fixtures and deterministic valid extraction payloads."""

import json

import pytest

from app.config import Settings


def make_valid_payload(
    *,
    domain: str = "ecommerce",
    quote: str = "menu catalogue with product photos and prices",
    title: str = "Public menu catalogue",
    description: str = "Browseable menu catalogue showing product photos and prices.",
    status: str = "confirmed",
    category: str = "deliverable",
    include_missing: bool = True,
    missing_quote: str | None = None,
    include_dependency: bool = False,
) -> str:
    reqs = [
        {
            "temp_id": "T-01",
            "title": title,
            "description": description,
            "category": category,
            "proposed_status": status,
            "source_quote": quote,
            "context_hint": None,
            "ambiguity_terms": ["fast"] if status == "unclear" else [],
            "ambiguity_reason": "Subjective adjective" if status == "unclear" else None,
            "clarification_question": "What target load time?" if status == "unclear" else None,
            "why_it_matters": "Performance expectation" if status == "unclear" else None,
            "missing_rule_reason": None,
        }
    ]
    if include_missing:
        reqs.append(
            {
                "temp_id": "T-02",
                "title": "Payment gateway selection",
                "description": "No payment method specified.",
                "category": "commercial",
                "proposed_status": "missing",
                "source_quote": missing_quote,
                "context_hint": None,
                "ambiguity_terms": [],
                "ambiguity_reason": None,
                "clarification_question": "Which payment gateway should be used?",
                "why_it_matters": "Determines checkout flow and fees.",
                "missing_rule_reason": "E-commerce rule: payment method omitted.",
            }
        )
    deps = []
    if include_dependency and include_missing:
        deps.append(
            {
                "source_temp_id": "T-02",
                "target_temp_id": "T-01",
                "type": "impacts",
                "label": "Payment rules affect product pricing display",
            }
        )
    return json.dumps(
        {
            "project_domain": domain,
            "detected_language": "en",
            "summary_confirmed_only": f"Project covers {title.lower()}." if status == "confirmed" else None,
            "requirements": reqs,
            "dependency_candidates": deps,
            "extraction_notes": [],
        },
        ensure_ascii=False,
    )


@pytest.fixture
def base_settings() -> Settings:
    return Settings(
        _env_file=None,  # Ignore any local .env during deterministic tests
        gemini_api_key="test-gemini-key-placeholder-123456",
        groq_api_key="test-groq-key-placeholder-123456",
        ai_request_timeout_seconds=5.0,
        ai_total_timeout_seconds=10.0,
        ai_max_retries=1,
        ai_provider_cooldown_seconds=60.0,
        ai_max_concurrent_requests=2,
        ai_fallback_enabled=True,
        min_request_chars=20,
        max_request_chars=12000,
        rate_limit_requests_per_minute=20,
    )

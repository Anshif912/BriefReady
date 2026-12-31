"""Tests for the deterministic Python emergency fallback engine."""

import json

from app.providers.rule_based_provider import RuleBasedProvider
from app.schemas.extraction import RawExtractionPayload
from app.utils.evidence import utf16_slice, locate_and_verify_quote


async def test_rule_based_extracts_ecommerce_with_exact_quotes():
    provider = RuleBasedProvider()
    raw = (
        "We need an e-commerce website with a product catalogue and pickup form. "
        "Make it modern, fast, and user-friendly. Launch ASAP. Budget is tight."
    )
    res = await provider.extract_raw("Bakery", raw, timeout_seconds=5.0)
    payload = RawExtractionPayload.model_validate(json.loads(res.raw_json_text))
    assert payload.project_domain == "ecommerce"
    assert len(payload.requirements) >= 4

    for req in payload.requirements:
        if req.proposed_status == "missing":
            assert req.source_quote is None
        else:
            assert req.source_quote is not None
            assert req.source_quote in raw
            verified = locate_and_verify_quote(raw, req.source_quote, req.title, req.description)
            assert verified is not None
            assert utf16_slice(raw, verified.start_utf16, verified.end_utf16) == req.source_quote


async def test_rule_based_detects_explicit_date_and_budget():
    provider = RuleBasedProvider()
    raw = (
        "We need a portfolio website with gallery and contact form. "
        "Launch deadline is 2027-02-15. "
        "Our budget is $4,500."
    )
    res = await provider.extract_raw("Portfolio", raw, timeout_seconds=5.0)
    payload = RawExtractionPayload.model_validate(json.loads(res.raw_json_text))
    by_cat = {r.category: r for r in payload.requirements if r.proposed_status == "confirmed"}
    assert "timeline" in by_cat
    assert "commercial" in by_cat


async def test_rule_based_handles_tamil_and_emoji_mixed_text():
    provider = RuleBasedProvider()
    raw = (
        "எங்களுக்கு ஒரு அழகான online sweets shop இணையதளம் வேண்டும். "
        "Customers menu பார்த்து ஆர்டர் பண்ணனும் மற்றும் வேகமாக இருக்கணும். "
        "விரைவில் launch பண்ணனும் 🎂."
    )
    res = await provider.extract_raw("Madurai Sweets", raw, timeout_seconds=5.0)
    payload = RawExtractionPayload.model_validate(json.loads(res.raw_json_text))
    assert payload.detected_language == "ta-en"
    assert payload.project_domain == "ecommerce"
    all_amb = {term for r in payload.requirements for term in r.ambiguity_terms}
    assert "அழகான" in all_amb or "விரைவில்" in all_amb or "வேகமாக" in all_amb

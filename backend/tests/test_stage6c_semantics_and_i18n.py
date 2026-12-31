"""Stage 6C regression tests: domain scoping, financial intelligence, weighting, i18n, and translate API."""

import json
import pathlib
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.config import Settings
from app.intelligence.domain_rules import get_domain_config, infer_topic_key
from app.intelligence.engine import ResolveEngine
from app.intelligence.financial import (
    extract_financial_mentions,
    has_project_development_budget,
)
from app.intelligence.importance import assess_importance
from app.main import create_app
from app.schemas.contract import Requirement
from app.utils.evidence import locate_and_verify_quote, py_index_to_utf16_offset
from app.utils.text import detect_language, infer_domain

ML_DATASET = pathlib.Path(__file__).parent / "fixtures" / "multilingual_eval_dataset.json"


def _req(rid: str, title: str, desc: str, category: str = "feature", status: str = "confirmed") -> Requirement:
    return Requirement(
        id=rid,
        title=title,
        description=desc,
        category=category,  # type: ignore[arg-type]
        status=status,  # type: ignore[arg-type]
        evidence=[],
        explanation="test",
        origin="source",
        priorityRank=1,
        priorityTier="medium",
    )


def test_cross_domain_terminology_leakage_fixed():
    # 1. Event registration export MUST NOT become inventory_schema
    assert infer_topic_key("Admin Participant Export Feature", category="feature", domain_id="education_platform") != "inventory_schema"
    assert infer_topic_key("SKU and CSV import schema", category="technical", domain_id="inventory_management") == "inventory_schema"

    # 2. Healthcare clinic MUST NOT receive restaurant rules or payment w=5 without payment keywords
    assert infer_topic_key("Missing Payment or Commercial Terms", category="commercial", domain_id="general_software") != "payment"
    assert infer_topic_key("Cancellation policy", category="operations", domain_id="general_software") != "booking_cancellation"
    assert get_domain_config("restaurant_booking", raw_text="clinic appointment booking for 5 doctors").domain_id == "general_software"

    # 3. Furniture e-commerce fulfilment question MUST NOT mention "slot capacity limits" or "overbooking"
    eco_cfg = get_domain_config("ecommerce")
    fulfil = next(r for r in eco_cfg.gap_rules if r.rule_id == "ECO-FULFIL")
    assert "slot capacity" not in fulfil.question_template.lower()
    assert "overbooking" not in fulfil.weight_reason.lower()

    # 4. Generic project does NOT trigger warehouse terminology
    gen_cfg = get_domain_config("general_software")
    assert all("warehouse" not in r.title.lower() for r in gen_cfg.gap_rules)


def test_financial_semantic_intelligence_en_hi_ta():
    # Registration fee ₹100 MUST NOT satisfy development budget!
    event_en = "Registration fee ₹100. Payment method undecided. Admin exports list."
    assert has_project_development_budget(event_en) is False
    assert any(m.kind == "registration_fee" for m in extract_financial_mentions(event_en))

    event_hi = "पंजीकरण शुल्क ₹100 है। भुगतान विधि अभी तय नहीं हुई है।"
    assert has_project_development_budget(event_hi) is False
    assert any(m.kind == "registration_fee" for m in extract_financial_mentions(event_hi))

    event_ta = "பதிவு கட்டணம் ₹100. Payment method இன்னும் முடிவு செய்யவில்லை."
    assert has_project_development_budget(event_ta) is False
    assert any(m.kind == "registration_fee" for m in extract_financial_mentions(event_ta))

    # Multi-amount text distinguishes every role and rejects undecided build budget
    multi = (
        "Registration fee ₹100 per student. Transaction fee is 2%. "
        "Monthly subscription fee is ₹1,200. Delivery charge is ₹80. "
        "Our build budget has not been decided yet."
    )
    kinds = {m.kind for m in extract_financial_mentions(multi)}
    assert {"registration_fee", "transaction_fee", "subscription_fee", "delivery_charge", "development_budget"} <= kinds
    assert has_project_development_budget(multi) is False

    # Genuine approximate / range INR lakh budgets DO satisfy development budget
    assert has_project_development_budget("Our budget is approximately ₹1.5 lakh.") is True
    assert has_project_development_budget("हमारा बजट लगभग ₹1.5 लाख है।") is True
    assert has_project_development_budget("Budget range is ₹50,000–₹80,000.") is True
    # "if the budget allows" is conditional, NOT a supplied budget!
    assert has_project_development_budget("WhatsApp reminders are optional if the budget allows.") is False

    # Verify ResolveEngine actually emits GEN-BUDGET on Tamil ₹100 event portal!
    out = ResolveEngine().run(
        raw_text=event_ta,
        project_domain="education_platform",
        requirements=[_req("R-01", "Registration Fee of ₹100", "Registration fee is ₹100.", category="commercial")],
        add_domain_gaps=True,
    )
    assert any("budget" in r.title.lower() and r.status == "missing" for r in out.requirements)


def test_context_aware_importance_weighting():
    bilingual = assess_importance(
        title="Bilingual Support in Tamil and English",
        description="Website must support Tamil and English.",
        category="design",
        domain_id="education_platform",
    )
    assert bilingual.weight == 4

    a11y = assess_importance(
        title="WCAG 2.1 AA Accessibility",
        description="Meet keyboard and screen reader accessibility standards.",
        category="constraint",
        domain_id="general_software",
    )
    assert a11y.weight == 4

    rbac = assess_importance(
        title="Role-based Access Control",
        description="Separate clerk and supervisor permissions.",
        category="feature",
        domain_id="general_software",
    )
    assert rbac.weight == 5

    # Clinic generic missing commercial terms MUST NOT be forced to w=5 (payment)
    clinic_comm = assess_importance(
        title="Missing Payment or Commercial Terms",
        description="No project budget or commercial terms provided.",
        category="commercial",
        domain_id="general_software",
    )
    assert clinic_comm.weight == 4


def test_multilingual_dataset_utf16_and_language_detection():
    cases = json.loads(ML_DATASET.read_text(encoding="utf-8"))
    assert len(cases) == 15
    assert detect_language(cases[1]["rawText"]) == "hi-en"
    assert detect_language("हमें पांच विभागों और पच्चीस डॉक्टरों के लिए क्लिनिक वेबसाइट चाहिए।") == "hi"
    assert detect_language(cases[5]["rawText"]) == "ta-en"
    assert infer_domain(cases[2]["rawText"]) == "general_software"  # Hindi clinic

    # Devanagari combining marks + Tamil + emoji UTF-16 offset round-trip
    raw = cases[13]["rawText"]
    for quote in ("निर्माण प्रबंधन पोर्टल", "सुरक्षा और गोपनीयता अनिवार्य है।", "தமிழ் ஆதரவு", "₹2.5 लाख – ₹3.0 लाख"):
        res = locate_and_verify_quote(raw_text=raw, quote=quote, title="test", description=quote)
        assert res is not None, f"Failed to locate quote: {quote}"
        utf16_bytes = raw.encode("utf-16-le")
        sliced = utf16_bytes[res.start_utf16 * 2 : res.end_utf16 * 2].decode("utf-16-le")
        assert sliced == quote


def test_translate_endpoint_graceful_fallback_without_keys():
    settings = Settings(_env_file=None, gemini_api_key="", groq_api_key="", gemini_translation_api_key="")
    client = TestClient(create_app(settings))
    resp = client.post(
        "/api/v1/translate",
        json={
            "targetLanguage": "hi",
            "projectTitle": "College Event Portal",
            "overview": "Registration fee ₹100; payment undecided.",
            "timeline": "To be confirmed",
            "requirements": [
                {"id": "R-01", "title": "Registration fee", "description": "₹100 per student", "explanation": "Verbatim"}
            ],
            "questions": [
                {"id": "Q-R-09", "question": "Which payment gateway?", "whyItMatters": "Blocks checkout"}
            ],
            "excludedItems": [
                {"id": "excl-1", "label": "Optional QR", "detail": "Excluded from phase one"}
            ],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["isFallback"] is True
    assert data["targetLanguage"] == "hi"
    assert data["projectTitle"] == "College Event Portal"  # Original preserved cleanly!
    assert data["requirements"][0]["id"] == "R-01"

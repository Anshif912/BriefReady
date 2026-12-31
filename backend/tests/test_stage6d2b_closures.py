"""Stage 6D.2B regression suite: semantic exclusion classification, contextual linking & RC-01 replay."""

import json
import pathlib

import pytest

from app.intelligence.engine import ResolveEngine
from app.intelligence.exclusion import classify_scope_membership, is_excluded_membership
from app.intelligence.recommendations import link_related_requirements, validate_candidate
from app.schemas.contract import AnalysisResult, Requirement
from app.services.analysis_service import _build_project_brief
from app.utils.multilingual_verify import check_multilingual_consistency


def _req(
    rid: str,
    title: str,
    desc: str,
    *,
    category: str = "feature",
    status: str = "confirmed",
    origin: str = "source",
    excluded: bool = False,
) -> Requirement:
    return Requirement(
        id=rid,
        title=title,
        category=category,  # type: ignore[arg-type]
        status=status,  # type: ignore[arg-type]
        description=desc,
        evidence=[],
        explanation="Test fixture requirement.",
        ambiguityFlags=[],
        relatedQuestionId=None,
        origin=origin,  # type: ignore[arg-type]
        excludedFromScore=excluded,
        importanceWeight=3,
        priorityRank=1,
        priorityTier="medium",
        isCriticalBlocker=False,
    )


# 22 independently labelled adversarial exclusion & scope-membership cases (EN / HI / TA / Hinglish / Tanglish)
EXCLUSION_CASES = [
    # 1. Exact RC-01 regression
    ("EX-01", "Excluded mobile application in phase one", "Exclude mobile application development from the initial phase.", "constraint", "excluded", True),
    # 2. Functional data-filter counterexample — MUST STAY ACTIVE
    ("EX-02", "Customer CSV export", "Exclude inactive users from the customer export.", "feature", "active", False),
    # 3. Search filter counterexample — MUST STAY ACTIVE
    ("EX-03", "Product search results", "Exclude deleted items and expired coupons from search results.", "feature", "active", False),
    # 4. Contrastive mixed clause — excluded side
    ("EX-04", "Customer user accounts", "Customer accounts are excluded, but admin authentication is mandatory.", "feature", "excluded", True),
    # 5. Contrastive mixed clause — mandatory active side
    ("EX-05", "Admin authentication mandatory", "Customer accounts are excluded, but admin authentication is mandatory.", "feature", "active", False),
    # 6. Contrastive native app vs mobile-responsive web
    ("EX-06", "Native mobile application", "A native mobile app is excluded, but the website must be mobile responsive.", "deliverable", "excluded", True),
    # 7. Mobile-responsive web MUST STAY ACTIVE
    ("EX-07", "Mobile-responsive website layout", "A native mobile app is excluded, but the website must be mobile responsive.", "design", "active", False),
    # 8. Future phase (phase two optional)
    ("EX-08", "Recommendation engine", "Payment integration is optional for phase two.", "feature", "future_phase", True),
    # 9. Conditional active — stays inside active denominator!
    ("EX-09", "SMS appointment reminders", "SMS reminders are required only if the client approves the additional cost.", "feature", "conditional_active", False),
    # 10. Clinic online consultation excluded
    ("EX-10", "Online video consultation", "Online consultation is not included in the clinic appointment system.", "feature", "excluded", True),
    # 11. Optional add-on if budget allows
    ("EX-11", "WhatsApp reminders", "WhatsApp reminders are optional if the budget allows.", "feature", "optional_unapproved", True),
    # 12. Positive guest checkout (EN) — contains 'without creating an account', MUST STAY ACTIVE
    ("EX-12", "Guest checkout feature", "Allow customers to complete purchases without creating an account.", "feature", "active", False),
    # 13. Positive guest checkout (Hindi)
    ("EX-13", "Guest checkout flow", "बिना लॉगिन के गेस्ट चेकआउट सुविधा उपलब्ध हो।", "feature", "active", False),
    # 14. Positive guest booking (Tamil)
    ("EX-14", "Patient phone booking", "கணக்கு இல்லாமல் தொலைபேசி எண் மூலம் முன்பதிவு செய்யலாம்.", "feature", "active", False),
    # 15. Hindi explicit exclusion
    ("EX-15", "Mobile app exclusion", "चरण एक में मोबाइल ऐप शामिल नहीं है और यह बहिष्कृत है।", "constraint", "excluded", True),
    # 16. Hindi future phase
    ("EX-16", "AI analytics module", "यह सुविधा चरण दो में जोड़ी जा सकती है।", "feature", "future_phase", True),
    # 17. Tamil explicit exclusion
    ("EX-17", "Online consultation excluded", "ஆன்லைன் ஆலோசனை தேவையில்லை, இந்த திட்டத்தில் விலக்கப்பட்டுள்ளது.", "feature", "excluded", True),
    # 18. Tamil undecided payment (NOT an exclusion!)
    ("EX-18", "Payment method selection", "Payment method இன்னும் முடிவு செய்யவில்லை.", "commercial", "active", False),
    # 19. Hinglish explicit exclusion
    ("EX-19", "Android app", "Phase 1 mein mobile app nahi chahiye.", "deliverable", "excluded", True),
    # 20. Tanglish explicit exclusion
    ("EX-20", "Video calling", "Online consultation vendaam, phase 1 ku thevai illai.", "feature", "excluded", True),
    # 21. Undecided English policy (NOT an exclusion!)
    ("EX-21", "Refund policy rules", "The system should support refunds, but our refund policy is still undecided.", "commercial", "active", False),
    # 22. Domain rule MUST stay active
    ("EX-22", "Target launch date", "No confirmed calendar delivery date was provided.", "timeline", "active", False),
]


@pytest.mark.parametrize("cid,title,desc,cat,expected_mem,expected_excl", EXCLUSION_CASES)
def test_adversarial_exclusion_classification(cid, title, desc, cat, expected_mem, expected_excl):
    origin = "domain_rule" if cid == "EX-22" else "source"
    req = _req(cid, title, desc, category=cat, origin=origin, status="missing" if origin == "domain_rule" else "confirmed")
    mem, reason = classify_scope_membership(req)
    assert mem == expected_mem, f"{cid}: expected {expected_mem}, got {mem} ({reason})"
    assert is_excluded_membership(mem) == expected_excl


def test_rc01_exact_exclusion_replay_moves_mobile_app_out_of_confirmed_scope():
    """Replay the exact defect from live RC-01 where R-04 had excludedFromScore=False."""
    reqs = [
        _req("R-01", "Online store with 300 products", "Establish an online store catalog accommodating 300 products.", category="deliverable"),
        _req("R-02", "Razorpay payments integration", "Integrate Razorpay payment gateway into the store.", category="feature"),
        _req("R-03", "Guest checkout feature", "Allow customers to complete purchases without creating an account.", category="feature"),
        _req("R-04", "Excluded mobile application in phase one", "Exclude mobile application development from the initial phase.", category="constraint"),
        _req("R-05", "Target launch date", "Target launch date or deadline for the online store.", category="timeline", status="missing", origin="domain_rule"),
    ]
    out = ResolveEngine().run(
        raw_text="Online store with 300 products, Razorpay payments, guest checkout. Do not want a mobile application in phase one.",
        project_domain="ecommerce",
        requirements=reqs,
        add_domain_gaps=False,
    )
    r4 = next(r for r in out.requirements if r.id == "R-04")
    # Evidence certainty stays 'confirmed', scope membership separates cleanly to 'excluded'!
    assert r4.status == "confirmed"
    assert r4.scopeMembership == "excluded"
    assert r4.excludedFromScore is True
    assert r4.relatedQuestionId is None
    assert not any(d.sourceId == "R-04" or d.targetId == "R-04" for d in out.dependencies)

    brief = _build_project_brief(
        project_title="RC-01 Store",
        generated_at="2026-12-31T15:00:00Z",
        mode="ai_assisted",
        raw_text="Online store with 300 products, Razorpay payments, guest checkout. Do not want a mobile application in phase one.",
        summary_confirmed_only=None,
        requirements=out.requirements,
    )
    assert not any("R-04" in i.sourceRequirementIds for i in brief.confirmedScope)
    assert not any("R-04" in i.sourceRequirementIds for i in brief.constraints)
    assert any("R-04" in i.sourceRequirementIds for i in brief.excludedScope)

    # Active PRS denominator excludes R-04 completely!
    expected_total_w = sum(r.importanceWeight for r in out.requirements if r.id != "R-04")
    assert out.readiness.totalWeight == expected_total_w


def test_recommendation_contextual_linking_and_project_wide_honesty():
    reqs = [
        _req("R-01", "Online store with 300 products", "Browse catalog of 300 furniture items.", category="deliverable"),
        _req("R-02", "Razorpay payment gateway integration", "Accept online Razorpay payments at checkout.", category="feature"),
        _req("R-03", "Guest checkout flow", "Allow shoppers to place orders without accounts.", category="feature"),
        _req("R-04", "Excluded mobile application in phase one", "Exclude mobile app from phase one.", category="constraint", excluded=True),
    ]

    # Requirement-specific suggestion with empty AI explicit IDs -> links cleanly to R-02
    ids, rtype, reason = link_related_requirements(
        title="Payment failure retry and recovery flow",
        description="Handle declined or dropped Razorpay payment sessions gracefully without duplicate orders.",
        rationale="Protects checkout reliability on mobile connections.",
        category="feature",
        explicit_ids=[],
        requirements=reqs,
        domain_id="ecommerce",
    )
    assert rtype == "requirement_specific"
    assert "R-02" in ids
    assert "R-04" not in ids  # Never links to excluded scope!
    assert reason

    # Project-wide suggestion MUST stay honestly unlinked rather than guessing random IDs
    pw_ids, pw_type, _ = link_related_requirements(
        title="SEO-Friendly URL Structure",
        description="Implement clean URL paths and metadata across site pages.",
        rationale="Improves organic discovery site-wide.",
        category="design",
        explicit_ids=[],
        requirements=reqs,
        domain_id="ecommerce",
    )
    assert pw_ids == []
    assert pw_type == "project_wide"

    # Nonexistent ID rejected by hard validation
    ok, err = validate_candidate(
        title="Order tracking page",
        description="Track order status via order ID.",
        rationale="Helps guest buyers.",
        related_ids=["R-999"],
        raw_text="Online store with Razorpay.",
        requirements=reqs,
        rejected_titles=set(),
        accepted_titles=[],
    )
    assert not ok
    assert "nonexistent" in (err or "").lower()


def test_multilingual_negation_guard_prevents_false_confirmations_and_false_downgrades():
    # Positive claim supported by negated Hindi quote -> MUST detect negation_conflict!
    c1 = check_multilingual_consistency(
        quote="हमें मोबाइल ऐप नहीं चाहिए।",
        title="Native mobile app",
        description="Build a native Android and iOS mobile app.",
    )
    assert c1.outcome == "negation_conflict"

    # Guest checkout EN claim + Tamil "கணக்கு இல்லாமல்" quote -> both account-free; verify concept handling
    c2 = check_multilingual_consistency(
        quote="Razorpay கட்டணம் மற்றும் ஆன்லைன் ஸ்டோர் வேண்டும்.",
        title="Razorpay online payment integration",
        description="Support Razorpay payment inside the online store.",
    )
    assert c2.outcome == "supported_concept"

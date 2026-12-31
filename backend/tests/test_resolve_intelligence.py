"""Comprehensive tests for BriefReady Resolve (Stage 4 deterministic engine)."""

from datetime import date

from fastapi.testclient import TestClient

from app.config import Settings
from app.intelligence.deduplication import deduplicate_requirements
from app.intelligence.dependency_engine import analyze_dependencies
from app.intelligence.domain_rules import get_domain_config
from app.intelligence.engine import ResolveEngine
from app.intelligence.readiness import calculate_readiness
from app.intelligence.recalculate import is_answer_sufficiently_specific, recalculate_analysis
from app.intelligence.rrpa import assess_time_sensitivity, compute_rrpa_for_requirements
from app.main import create_app
from app.schemas.contract import ClarificationAnswerUpdate, Dependency, Requirement


def _req(
    rid: str,
    title: str,
    category: str = "feature",
    status: str = "confirmed",
    desc: str = "",
    origin: str = "source",
) -> Requirement:
    return Requirement(
        id=rid,
        title=title,
        category=category,  # type: ignore[arg-type]
        status=status,  # type: ignore[arg-type]
        description=desc or title,
        evidence=[],
        explanation="test",
        origin=origin,  # type: ignore[arg-type]
        priorityRank=1,
        priorityTier="medium",
    )


def test_readiness_all_confirmed_and_all_missing():
    all_conf = [_req("R-01", "Menu", "deliverable", "confirmed"), _req("R-02", "Contact", "deliverable", "confirmed")]
    res_conf = calculate_readiness(relevant_requirements=all_conf, weights_by_id={"R-01": 4, "R-02": 3}, critical_blocker_ids=[])
    assert res_conf.score == 100
    assert res_conf.assessment == "Ready for review"
    assert res_conf.readyAllowed is True

    all_miss = [_req("R-01", "Payment", "commercial", "missing"), _req("R-02", "Fulfilment", "operations", "missing")]
    res_miss = calculate_readiness(relevant_requirements=all_miss, weights_by_id={"R-01": 5, "R-02": 5}, critical_blocker_ids=["R-01"])
    assert res_miss.score == 0
    assert res_miss.readyAllowed is False
    assert res_miss.assessment == "Blocked by critical requirement(s)"


def test_readiness_mixed_unequal_weights_proposal_formula_strict_s0():
    # Slide 6 formula: s_i = 1 if confirmed, 0 otherwise (unclear scores 0!)
    reqs = [
        _req("R-01", "Menu", "deliverable", "confirmed"),   # w=4, s=1 -> 4
        _req("R-02", "Launch", "timeline", "unclear"),      # w=4, s=0 -> 0
        _req("R-03", "Payment", "commercial", "missing"),   # w=5, s=0 -> 0
        _req("R-04", "Social link", "design", "confirmed"), # w=1, s=1 -> 1
    ]
    res = calculate_readiness(
        relevant_requirements=reqs,
        weights_by_id={"R-01": 4, "R-02": 4, "R-03": 5, "R-04": 1},
        critical_blocker_ids=["R-03"],
    )
    assert res.totalWeight == 14
    assert res.weightedConfirmed == 5
    assert res.weightedUnclear == 4
    assert res.weightedMissing == 5
    # 100 * 5 / 14 = 35.714 -> 36
    assert res.score == 36
    assert res.assessment == "Blocked by critical requirement(s)"


def test_readiness_empty_set_returns_unavailable_no_div_zero():
    res = calculate_readiness(relevant_requirements=[], weights_by_id={}, critical_blocker_ids=[])
    assert res.score is None
    assert res.status == "insufficient_data"
    assert res.readyAllowed is False


def test_critical_blocker_overrides_high_score_without_mutating_numeric_score():
    reqs = [
        _req("R-01", "A", "deliverable", "confirmed"),
        _req("R-02", "B", "deliverable", "confirmed"),
        _req("R-03", "C", "deliverable", "confirmed"),
        _req("R-04", "Payment gate", "commercial", "missing"),
    ]
    res = calculate_readiness(
        relevant_requirements=reqs,
        weights_by_id={"R-01": 5, "R-02": 5, "R-03": 5, "R-04": 1},  # 15/16 = 93.75 -> 94!
        critical_blocker_ids=["R-04"],
    )
    assert res.score == 94  # Numeric score NOT silently altered!
    assert res.readyAllowed is False
    assert res.assessment == "Blocked by critical requirement(s)"


def test_deduplication_and_optional_exclusion():
    reqs = [
        _req("R-01", "Payment gateway selection", "commercial", "confirmed", "Online payment via Stripe"),
        _req("R-02", "Payment gateway selection", "commercial", "missing", "Missing payment gateway", origin="domain_rule"),
        _req("R-03", "Future phase AI chatbot (nice to have)", "feature", "unclear", "Optional suggestion for phase 2"),
    ]
    deduped, notes = deduplicate_requirements(reqs)
    assert len(deduped) == 2
    assert len(notes) == 1

    out = ResolveEngine().run(
        raw_text="We need a simple site with online payment via Stripe. Nice to have future phase AI chatbot.",
        project_domain="unknown_custom_domain",
        requirements=reqs,
        add_domain_gaps=False,
    )
    opt = [r for r in out.requirements if "chatbot" in r.title.lower()]
    assert opt and opt[0].excludedFromScore is True
    assert out.readiness.counts.total == 1  # Optional + duplicate excluded from denominator!


def test_conditional_domain_rules_avoid_irrelevant_allergen_or_payment_inflation():
    # Showcase-only bakery brochure site without ordering/prices/checkout
    out = ResolveEngine().run(
        raw_text="We run a small studio and need a portfolio website showing photos and a contact form.",
        project_domain="ecommerce",
        requirements=[_req("R-01", "Portfolio showcase", "deliverable", "confirmed")],
        add_domain_gaps=True,
    )
    titles = {r.title.lower() for r in out.requirements}
    assert not any("payment" in t for t in titles)
    assert not any("allergen" in t for t in titles)


def test_unsupported_domain_falls_back_to_general_rules():
    cfg = get_domain_config("quantum_underwater_knitting")
    assert cfg.domain_id == "general_software"


def test_dependency_engine_transitive_counts_duplicates_and_disconnected():
    reqs = [
        _req("R-01", "Payment", "commercial", "missing"),
        _req("R-02", "Checkout", "feature", "confirmed"),
        _req("R-03", "Receipt email", "feature", "confirmed"),
        _req("R-04", "About page", "deliverable", "confirmed"),  # disconnected node
    ]
    deps = [
        Dependency(id="D1", sourceId="R-01", targetId="R-02", type="blocks", label="a", provenance="explicit_client"),
        Dependency(id="D2", sourceId="R-02", targetId="R-03", type="impacts", label="b", provenance="inferred_candidate"),
        # Diamond direct edge + duplicate edge
        Dependency(id="D3", sourceId="R-01", targetId="R-03", type="impacts", label="c", provenance="inferred_candidate"),
        Dependency(id="D4", sourceId="R-01", targetId="R-02", type="impacts", label="dup", provenance="inferred_candidate"),
    ]
    summary = analyze_dependencies(
        requirements=reqs,
        candidate_edges=deps,
        domain_config=get_domain_config("general_software"),
        weights_by_id={"R-01": 5, "R-02": 4, "R-03": 3, "R-04": 2},
        critical_gate_ids={"R-01"},
    )
    assert summary.is_acyclic is True
    assert summary.topological_order is not None
    # Unique duplicate collapsed: R-01->R-02 kept explicit_client over inferred dup
    edge_12 = [e for e in summary.edges if e.sourceId == "R-01" and e.targetId == "R-02"]
    assert len(edge_12) == 1
    assert edge_12[0].provenance == "explicit_client"
    # Diamond counts R-03 ONLY ONCE!
    assert summary.direct_downstream["R-01"] == 2
    assert summary.transitive_downstream["R-01"] == 2
    assert summary.blocked_by_unresolved["R-03"] == ["R-01"]
    assert summary.critical_blocker_ids == ["R-01"]
    assert summary.direct_downstream["R-04"] == 0


def test_dependency_engine_preserves_and_reports_cycles():
    reqs = [
        _req("R-01", "Auth", "technical", "unclear"),
        _req("R-02", "Roles", "feature", "unclear"),
    ]
    deps = [
        Dependency(id="D1", sourceId="R-01", targetId="R-02", type="blocks", label="a", provenance="explicit_client"),
        Dependency(id="D2", sourceId="R-02", targetId="R-01", type="blocks", label="b", provenance="explicit_client"),
    ]
    summary = analyze_dependencies(
        requirements=reqs,
        candidate_edges=deps,
        domain_config=get_domain_config("general_software"),
        weights_by_id={"R-01": 4, "R-02": 4},
        critical_gate_ids=set(),
    )
    assert summary.is_acyclic is False
    assert summary.topological_order is None
    assert len(summary.cycles) == 1
    assert len(summary.edges) == 2  # NEVER silently deleted!
    assert any("cycle" in w.lower() for w in summary.warnings)


def test_rrpa_exact_proposal_formula_unknown_deadline_and_tie_breaking():
    # Verify neutral unknown deadline default
    t_unknown = assess_time_sensitivity("Build a contact page and gallery.")
    assert t_unknown.state == "unknown"
    assert t_unknown.factor == 0.5

    t_urgent = assess_time_sensitivity("Launch by 2027-01-05.", reference_date=date(2027, 1, 1))
    assert t_urgent.state == "explicit_urgent"
    assert t_urgent.factor == 1.0

    reqs = [
        _req("R-01", "Confirmed item", "deliverable", "confirmed"),
        _req("R-02", "Missing payment", "commercial", "missing"),
        _req("R-03", "Missing fulfilment", "operations", "missing"),
    ]
    breakdowns, order = compute_rrpa_for_requirements(
        requirements=reqs,
        weights_by_id={"R-01": 4, "R-02": 5, "R-03": 5},
        transitive_downstream={"R-01": 0, "R-02": 1, "R-03": 1},
        critical_blocker_ids=["R-02", "R-03"],
        raw_text="We need online ordering.",
    )
    assert breakdowns["R-01"].rawScore == 0.0
    # Tied R-02 and R-03 broken deterministically by ID asc!
    assert order == ["R-02", "R-03"]
    # Verify exact Slide 6 weighted sum: P = 0.4C + 0.35D + 0.25R
    b2 = breakdowns["R-02"]
    assert abs(b2.rawScore - (0.4 * b2.criticality + 0.35 * b2.dependencyImpact + 0.25 * b2.reworkRisk)) < 1e-4


def test_recalculation_provenance_vague_guard_blocker_resolution_and_no_ai_calls():
    assert is_answer_sufficiently_specific("maybe") is False
    assert is_answer_sufficiently_specific("not sure yet") is False
    assert is_answer_sufficiently_specific("Pay in person on pickup only; no online gateway.") is True

    settings = Settings(_env_file=None, gemini_api_key="", groq_api_key="", ai_fallback_enabled=True)
    app = create_app(settings)
    client = TestClient(app)

    # Guard that external AI providers are NEVER invoked on recalculate
    async def forbidden(*args, **kwargs):  # noqa: ARG001
        raise AssertionError("External AI must NOT be called during recalculation!")

    app.state.registry.gemini.extract_raw = forbidden
    app.state.registry.groq.extract_raw = forbidden

    raw = "We need a bakery website with online pre-order form for pickup and a menu catalogue. Launch ASAP."
    r1 = client.post("/api/v1/analyze", json={"projectName": "Bakery", "rawText": raw})
    assert r1.status_code == 200
    initial = r1.json()
    assert initial["schemaVersion"] == "1.2.0-stage4"
    assert initial["readiness"]["score"] is not None
    initial_score = initial["readiness"]["score"]
    initial_blockers = list(initial["readiness"]["criticalBlockerIds"])
    assert len(initial_blockers) >= 1

    # Tamper with client-supplied score to confirm server ignores it!
    tampered = dict(initial)
    tampered["readiness"] = dict(initial["readiness"], score=99, readyAllowed=True)

    # 1) Submit a VAGUE answer -> must stay unclear with follow-up!
    blocker_id = initial_blockers[0]
    r_vague = client.post(
        "/api/v1/resolve/recalculate",
        json={
            "analysis": tampered,
            "answerUpdates": [{"requirementId": blocker_id, "answerText": "maybe later", "humanConfirmed": True}],
        },
    )
    assert r_vague.status_code == 200
    vague_data = r_vague.json()
    assert vague_data["readiness"]["score"] == initial_score  # Tampered 99 ignored; vague kept unclear!
    vague_req = next(r for r in vague_data["requirements"] if r["id"] == blocker_id)
    assert vague_req["status"] == "unclear"
    assert vague_req["clarificationAnswer"]["provenance"] == "client_clarification"
    assert vague_data["projectRequest"]["rawText"] == raw  # Original text untouched!

    # 2) Submit SPECIFIC + humanConfirmed answers for ALL blockers -> score increases & blockers resolve!
    updates = [
        {
            "requirementId": bid,
            "answerText": "Confirmed policy: pickup only, 24h lead time, max 20 orders per slot, pay on pickup.",
            "humanConfirmed": True,
        }
        for bid in initial_blockers
    ]
    r_fixed = client.post(
        "/api/v1/resolve/recalculate",
        json={"analysis": tampered, "answerUpdates": updates},
    )
    assert r_fixed.status_code == 200
    fixed = r_fixed.json()
    assert fixed["readiness"]["score"] > initial_score
    assert fixed["readiness"]["criticalBlockerCount"] == 0
    assert fixed["projectRequest"]["rawText"] == raw
    # Deterministic idempotency: running identical payload yields identical score!
    r_repeat = client.post(
        "/api/v1/resolve/recalculate",
        json={"analysis": tampered, "answerUpdates": updates},
    )
    assert r_repeat.json()["readiness"]["score"] == fixed["readiness"]["score"]


def test_question_deduplication_and_no_confirmed_questions():
    reqs = [
        _req("R-01", "Confirmed item", "deliverable", "confirmed"),
        _req("R-02", "Payment gateway", "commercial", "missing"),
    ]
    out = ResolveEngine().run(
        raw_text="Build an online shop with checkout.",
        project_domain="ecommerce",
        requirements=reqs,
        add_domain_gaps=False,
    )
    q_req_ids = {q.requirementId for q in out.questions}
    assert "R-01" not in q_req_ids
    assert "R-02" in q_req_ids
    # No duplicate question texts
    q_texts = [q.question for q in out.questions]
    assert len(q_texts) == len(set(q_texts))

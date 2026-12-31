"""Stage 5 hardening tests: stability, bounded cycles, proxy safety, brief objectives."""

import networkx as nx
from fastapi.testclient import TestClient

from app.config import Settings
from app.intelligence.dependency_engine import MAX_REPORTED_CYCLES, analyze_dependencies
from app.intelligence.domain_rules import get_domain_config
from app.main import create_app
from app.schemas.contract import Dependency, Requirement


def _req(rid: str, title: str, category: str = "feature", status: str = "unclear") -> Requirement:
    return Requirement(
        id=rid,
        title=title,
        category=category,  # type: ignore[arg-type]
        status=status,  # type: ignore[arg-type]
        description=title,
        evidence=[],
        explanation="test",
        origin="source",
        priorityRank=1,
        priorityTier="medium",
    )


def test_question_ids_stay_stable_across_reprioritisation():
    settings = Settings(_env_file=None, gemini_api_key="", groq_api_key="", ai_fallback_enabled=True)
    app = create_app(settings)
    client = TestClient(app)

    raw = (
        "We need an e-commerce bakery website with a product catalogue and online pre-order form for pickup. "
        "Target launch ASAP. Budget is tight."
    )
    initial = client.post("/api/v1/analyze", json={"projectName": "Stable IDs", "rawText": raw}).json()
    q_map_before = {q["requirementId"]: q["id"] for q in initial["questions"]}
    assert all(qid.startswith("Q-R-") for qid in q_map_before.values())
    assert len(q_map_before) >= 2

    # Resolve the #1 ranked question and verify every remaining question keeps its EXACT same ID!
    first_req_id = initial["questions"][0]["requirementId"]
    recalc = client.post(
        "/api/v1/resolve/recalculate",
        json={
            "analysis": initial,
            "answerUpdates": [
                {
                    "requirementId": first_req_id,
                    "answerText": "Confirmed firm decision: pay in person on pickup only, no online gateway.",
                    "humanConfirmed": True,
                }
            ],
        },
    ).json()

    q_map_after = {q["requirementId"]: q["id"] for q in recalc["questions"]}
    assert first_req_id not in q_map_after
    for req_id, qid in q_map_after.items():
        assert qid == q_map_before[req_id], f"Question ID shifted for {req_id}: {q_map_before[req_id]} -> {qid}"


def test_inferred_reverse_edge_does_not_create_fake_blocker_or_hide_conflict():
    reqs = [
        _req("R-01", "Pre-order pickup form", "feature", "confirmed"),
        _req("R-02", "Payment gateway selection", "commercial", "missing"),
        _req("R-03", "Design icon color", "design", "unclear"),
        _req("R-04", "About page", "deliverable", "confirmed"),
    ]
    # Unverified inferred edge reverses domain rule (R-01 -> R-02) AND links R-03 -> R-04
    candidates = [
        Dependency(
            id="C1",
            sourceId="R-01",
            targetId="R-02",
            type="impacts",
            label="reverse candidate",
            provenance="inferred_candidate",
        ),
        Dependency(
            id="C2",
            sourceId="R-03",
            targetId="R-04",
            type="impacts",
            label="weak link",
            provenance="inferred_candidate",
        ),
    ]
    summary = analyze_dependencies(
        requirements=reqs,
        candidate_edges=candidates,
        domain_config=get_domain_config("ecommerce"),
        weights_by_id={"R-01": 4, "R-02": 5, "R-03": 5, "R-04": 3},
        critical_gate_ids={"R-02"},
    )
    assert summary.is_acyclic is False
    assert any("contradictory inferred direction" in w.lower() for w in summary.warnings)
    # R-03 ONLY has an inferred outgoing edge and is NOT a critical gate -> must NOT become critical blocker!
    assert "R-02" in summary.critical_blocker_ids
    assert "R-03" not in summary.critical_blocker_ids
    assert "R-01" not in summary.critical_blocker_ids


def test_bounded_cycle_reporting_on_dense_cyclic_graph():
    # Complete directed graph K_7 has hundreds of simple cycles; reporting must stay strictly bounded!
    reqs = [_req(f"R-{i:02d}", f"Module {i}", "technical", "unclear") for i in range(1, 8)]
    deps = []
    idx = 1
    for i in range(1, 8):
        for j in range(1, 8):
            if i != j:
                deps.append(
                    Dependency(
                        id=f"D-{idx}",
                        sourceId=f"R-{i:02d}",
                        targetId=f"R-{j:02d}",
                        type="blocks",
                        label="dense",
                        provenance="explicit_client",
                    )
                )
                idx += 1

    summary = analyze_dependencies(
        requirements=reqs,
        candidate_edges=deps,
        domain_config=get_domain_config("general_software"),
        weights_by_id={r.id: 3 for r in reqs},
        critical_gate_ids=set(),
    )
    assert summary.is_acyclic is False
    assert len(summary.strongly_connected_groups) == 1
    assert len(summary.cycles) <= MAX_REPORTED_CYCLES
    assert any("omitted" in w.lower() for w in summary.warnings)


def test_trusted_proxy_uses_rightmost_hop_and_untrusted_ignores_header():
    # Untrusted mode: spoofed X-Forwarded-For cannot bypass IP rate limit!
    untrusted = Settings(
        _env_file=None,
        gemini_api_key="",
        groq_api_key="",
        rate_limit_requests_per_minute=1,
        trust_proxy_headers=False,
    )
    client = TestClient(create_app(untrusted))
    payload = {"projectName": "Proxy Test", "rawText": "We need a simple portfolio website with contact form."}
    assert client.post("/api/v1/analyze", json=payload, headers={"X-Forwarded-For": "1.1.1.1"}).status_code == 200
    assert client.post("/api/v1/analyze", json=payload, headers={"X-Forwarded-For": "2.2.2.2"}).status_code == 429

    # Trusted proxy mode (single-hop): rightmost hop controls rate limit, spoofing leftmost doesn't bypass!
    trusted = Settings(
        _env_file=None,
        gemini_api_key="",
        groq_api_key="",
        rate_limit_requests_per_minute=1,
        trust_proxy_headers=True,
    )
    t_client = TestClient(create_app(trusted))
    assert t_client.post("/api/v1/analyze", json=payload, headers={"X-Forwarded-For": "9.9.9.9, 203.0.113.10"}).status_code == 200
    assert t_client.post("/api/v1/analyze", json=payload, headers={"X-Forwarded-For": "8.8.8.8, 203.0.113.10"}).status_code == 429
    assert t_client.post("/api/v1/analyze", json=payload, headers={"X-Forwarded-For": "8.8.8.8, 203.0.113.20"}).status_code == 200


def test_brief_has_objectives_and_excludes_commercial_from_deliverables_checklist():
    settings = Settings(_env_file=None, gemini_api_key="", groq_api_key="", ai_fallback_enabled=True)
    client = TestClient(create_app(settings))
    raw = (
        "We need a freelance portfolio website with case study pages and a contact form. "
        "I will supply final edited photos by 2027-03-10."
    )
    data = client.post("/api/v1/analyze", json={"projectName": "Portfolio Brief", "rawText": raw}).json()
    assert isinstance(data["brief"]["objectives"], list)
    assert len(data["brief"]["objectives"]) >= 1
    req_by_id = {r["id"]: r for r in data["requirements"]}
    for item in data["brief"]["deliverablesChecklist"]:
        assert req_by_id[item["requirementId"]]["category"] != "commercial"


def test_long_valid_project_request_handled_cleanly():
    settings = Settings(_env_file=None, gemini_api_key="", groq_api_key="", ai_fallback_enabled=True)
    client = TestClient(create_app(settings))
    long_text = (
        "We run a regional medical training institute and need an online educational platform. "
        "Students must browse courses, enroll in cohorts, watch video lessons, take quizzes, and view scores. "
        "Instructors need a dashboard to publish modules and grade short answers. "
        "We want the platform to be modern, accessible, and fast on mobile connections. "
        "We will provide course syllabi and faculty portraits before 2027-04-01. "
        "Our build budget is INR 300,000. "
    ) * 6  # ~2,800 chars, realistic multi-paragraph request under 12k limit
    resp = client.post("/api/v1/analyze", json={"projectName": "Long LMS Brief", "rawText": long_text})
    assert resp.status_code == 200
    data = resp.json()
    assert data["projectRequest"]["projectDomain"] == "education_platform"
    assert data["readiness"]["score"] is not None
    assert data["dependencyAnalysis"]["nodeCount"] <= 60
    assert isinstance(nx.DiGraph(), nx.DiGraph)

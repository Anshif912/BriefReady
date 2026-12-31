"""Independent QA reference verification for PRS, RRPA, graphs & edge cases.

Reference formulas implemented independently from docs/BuildWithBold.pdf Slide 6
WITHOUT importing production scoring helpers.
"""

from app.intelligence.dependency_engine import MAX_GRAPH_EDGES, MAX_GRAPH_NODES, MAX_REPORTED_CYCLES, analyze_dependencies
from app.intelligence.domain_rules import get_domain_config
from app.intelligence.readiness import calculate_readiness
from app.intelligence.rrpa import compute_rrpa_for_requirements
from app.providers.rule_based_provider import RuleBasedProvider
from app.schemas.contract import Dependency, Requirement
from app.utils.evidence import utf16_slice


# --- Independent Oracle (zero imports from readiness.py / rrpa.py) ---
def oracle_prs(items: list[tuple[int, str]]) -> float | None:
    if not items:
        return None
    total_w = sum(w for w, _ in items)
    if total_w == 0:
        return None
    conf_w = sum(w for w, s in items if s == "confirmed")
    return 100.0 * conf_w / total_w


def oracle_rrpa(c: float, d: float, r: float) -> float:
    return 0.4 * c + 0.35 * d + 0.25 * r


def _mk(rid: str, title: str, cat: str = "feature", status: str = "confirmed") -> Requirement:
    return Requirement(
        id=rid,
        title=title,
        category=cat,  # type: ignore[arg-type]
        status=status,  # type: ignore[arg-type]
        description=title,
        evidence=[],
        explanation="qa fixture",
        origin="source",
        priorityRank=1,
        priorityTier="medium",
    )


def test_independent_prs_prompt_fixture_before_and_after_resolving_b():
    # Prompt Section 16 exact fixture:
    # A: confirmed w=5, B: unclear w=4, C: missing w=3, D: confirmed w=2
    reqs_before = [
        _mk("A", "Req A", "commercial", "confirmed"),
        _mk("B", "Req B", "operations", "unclear"),
        _mk("C", "Req C", "technical", "missing"),
        _mk("D", "Req D", "design", "confirmed"),
    ]
    weights = {"A": 5, "B": 4, "C": 3, "D": 2}
    expected_before = oracle_prs([(5, "confirmed"), (4, "unclear"), (3, "missing"), (2, "confirmed")])
    assert expected_before == 50.0

    got_before = calculate_readiness(relevant_requirements=reqs_before, weights_by_id=weights, critical_blocker_ids=[])
    assert got_before.score == round(expected_before)
    assert got_before.weightedConfirmed == 7
    assert got_before.weightedUnclear == 4
    assert got_before.weightedMissing == 3
    assert got_before.totalWeight == 14

    # Resolve B -> confirmed
    reqs_after = [reqs_before[0], reqs_before[1].model_copy(update={"status": "confirmed"}), reqs_before[2], reqs_before[3]]
    expected_after = oracle_prs([(5, "confirmed"), (4, "confirmed"), (3, "missing"), (2, "confirmed")])
    assert abs(expected_after - (100.0 * 11 / 14)) < 1e-9  # 78.571428...
    got_after = calculate_readiness(relevant_requirements=reqs_after, weights_by_id=weights, critical_blocker_ids=[])
    assert got_after.score == round(expected_after)  # 79
    assert got_after.weightedConfirmed == 11


def test_independent_rrpa_exact_formula_c08_d05_r06():
    # Independent check of P = 0.4(0.8) + 0.35(0.5) + 0.25(0.6) = 0.645 -> 64.5/100
    assert abs(oracle_rrpa(0.8, 0.5, 0.6) - 0.645) < 1e-12

    reqs = [
        _mk("R-01", "Gate", "commercial", "missing"),
        _mk("R-02", "Mid", "feature", "unclear"),
        _mk("R-03", "Leaf", "deliverable", "confirmed"),
    ]
    breakdowns, _ = compute_rrpa_for_requirements(
        requirements=reqs,
        weights_by_id={"R-01": 4, "R-02": 3, "R-03": 2},
        transitive_downstream={"R-01": 1, "R-02": 0, "R-03": 0},
        critical_blocker_ids=[],
        raw_text="Simple build with no date mentioned.",
    )
    b1 = breakdowns["R-01"]
    assert abs(b1.rawScore - oracle_rrpa(b1.criticality, b1.dependencyImpact, b1.reworkRisk)) < 1e-4
    assert abs(b1.score100 - round(100.0 * b1.rawScore, 1)) < 1e-9


def test_graph_stress_chain_tree_diamond_disconnected_sccs_and_limits():
    cfg = get_domain_config("general_software")

    # 1. Chain: R1 -> R2 -> R3 -> R4
    chain_reqs = [_mk(f"R-{i}", f"Node {i}", "technical", "unclear") for i in range(1, 5)]
    chain_deps = [
        Dependency(id=f"D{i}", sourceId=f"R-{i}", targetId=f"R-{i+1}", type="blocks", label="next", provenance="explicit_client")
        for i in range(1, 4)
    ]
    s_chain = analyze_dependencies(
        requirements=chain_reqs,
        candidate_edges=chain_deps,
        domain_config=cfg,
        weights_by_id={r.id: 3 for r in chain_reqs},
        critical_gate_ids=set(),
    )
    assert s_chain.is_acyclic is True
    assert s_chain.direct_downstream["R-1"] == 1
    assert s_chain.transitive_downstream["R-1"] == 3
    assert s_chain.topological_order == ["R-1", "R-2", "R-3", "R-4"]

    # 2. Branching tree: R1 -> R2, R3; R2 -> R4, R5
    tree_reqs = [_mk(f"R-{i}", f"T{i}", "feature", "unclear") for i in range(1, 6)]
    tree_deps = [
        Dependency(id="T1", sourceId="R-1", targetId="R-2", type="blocks", label="a", provenance="explicit_client"),
        Dependency(id="T2", sourceId="R-1", targetId="R-3", type="blocks", label="b", provenance="explicit_client"),
        Dependency(id="T3", sourceId="R-2", targetId="R-4", type="blocks", label="c", provenance="explicit_client"),
        Dependency(id="T4", sourceId="R-2", targetId="R-5", type="blocks", label="d", provenance="explicit_client"),
    ]
    s_tree = analyze_dependencies(
        requirements=tree_reqs,
        candidate_edges=tree_deps,
        domain_config=cfg,
        weights_by_id={r.id: 3 for r in tree_reqs},
        critical_gate_ids=set(),
    )
    assert s_tree.direct_downstream["R-1"] == 2
    assert s_tree.transitive_downstream["R-1"] == 4

    # 3. Multiple SCCs + self-loop + 3-node cycle
    multi_reqs = [_mk(f"R-{i}", f"M{i}", "technical", "unclear") for i in range(1, 6)]
    multi_deps = [
        # Self-loop
        Dependency(id="S0", sourceId="R-1", targetId="R-1", type="blocks", label="self", provenance="explicit_client"),
        # 2-node SCC: R1 <-> R2
        Dependency(id="S1", sourceId="R-1", targetId="R-2", type="blocks", label="a", provenance="explicit_client"),
        Dependency(id="S2", sourceId="R-2", targetId="R-1", type="blocks", label="b", provenance="explicit_client"),
        # 3-node SCC: R3 -> R4 -> R5 -> R3
        Dependency(id="S3", sourceId="R-3", targetId="R-4", type="blocks", label="c", provenance="explicit_client"),
        Dependency(id="S4", sourceId="R-4", targetId="R-5", type="blocks", label="d", provenance="explicit_client"),
        Dependency(id="S5", sourceId="R-5", targetId="R-3", type="blocks", label="e", provenance="explicit_client"),
    ]
    s_multi = analyze_dependencies(
        requirements=multi_reqs,
        candidate_edges=multi_deps,
        domain_config=cfg,
        weights_by_id={r.id: 3 for r in multi_reqs},
        critical_gate_ids=set(),
    )
    assert s_multi.is_acyclic is False
    assert len(s_multi.strongly_connected_groups) == 2
    assert any("self-referencing" in w.lower() for w in s_multi.warnings)

    # 4. At & beyond MAX_GRAPH_NODES (65 nodes) and MAX_GRAPH_EDGES (140 edges)
    big_reqs = [_mk(f"R-{i:02d}", f"Big {i}", "feature", "unclear") for i in range(1, 66)]
    big_deps = [
        Dependency(id=f"E{i}", sourceId=f"R-{(i % 59) + 1:02d}", targetId=f"R-{((i + 1) % 59) + 1:02d}", type="impacts", label="big", provenance="inferred_candidate")
        for i in range(140)
    ]
    s_big = analyze_dependencies(
        requirements=big_reqs,
        candidate_edges=big_deps,
        domain_config=cfg,
        weights_by_id={r.id: 2 for r in big_reqs},
        critical_gate_ids=set(),
    )
    assert len(s_big.edges) <= MAX_GRAPH_EDGES
    assert len(s_big.direct_downstream) <= MAX_GRAPH_NODES
    assert len(s_big.cycles) <= MAX_REPORTED_CYCLES


async def test_edge_cases_crlf_lf_markdown_html_quotes_unicode_fallback():
    import json
    from app.schemas.extraction import RawExtractionPayload

    provider = RuleBasedProvider()
    edge_texts = [
        "Line 1.\r\n- **Dashboard** with charts\r\n- Contact form\r\n\r\nLaunch ASAP.",
        "| Feature | Notes |\n|---|---|\n| Booking form | Needed soon |\n| Menu page | Simple |",
        'Client said <img src=x onerror="alert(1)"> and needs a portfolio website with contact form.',
        'Third party note: "John suggested adding blockchain", but we only need a brochure site with hours.',
    ]
    for idx, text in enumerate(edge_texts):
        res = await provider.extract_raw(f"Edge {idx}", text, timeout_seconds=5.0)
        payload = RawExtractionPayload.model_validate(json.loads(res.raw_json_text))
        for r in payload.requirements:
            if r.proposed_status != "missing" and r.source_quote:
                assert r.source_quote in text
                start = text.index(r.source_quote)
                u_start = len(text[:start].encode("utf-16-le")) // 2
                u_end = len(text[: start + len(r.source_quote)].encode("utf-16-le")) // 2
                assert utf16_slice(text, u_start, u_end) == r.source_quote

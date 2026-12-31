"""Comprehensive Stage 6D.3 What-If Lab mathematical, graph, planner, WI-01..12, perf & zero-AI tests."""

import copy
import itertools
import json
import math
import time
from typing import List, Tuple

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.intelligence.what_if import (
    compare_scenarios,
    compute_marginal_gains,
    plan_clarifications,
    simulate_what_if,
)
from app.main import create_app
from app.schemas.contract import (
    AnalysisResult,
    BriefField,
    ClarificationQuestion,
    Dependency,
    ProjectBrief,
    ProjectRequest,
    ReadinessCounts,
    ReadinessResult,
    Requirement,
)
from app.schemas.recommendations import ReRPABreakdown, ReRPAFactors, RecommendationItem
from app.schemas.what_if import SimulationScenarioInput, WhatIfRecommendationInput


def _make_req(
    rid: str,
    title: str,
    weight: int,
    status: str = "unclear",
    *,
    category: str = "feature",
    excluded: bool = False,
    membership: str = "active",
    rrpa: float = 50.0,
    blocker: bool = False,
    audio: list | None = None,
) -> Requirement:
    return Requirement(
        id=rid,
        title=title,
        category=category,  # type: ignore[arg-type]
        status=status,  # type: ignore[arg-type]
        description=f"Description for {title}.",
        evidence=[],
        audioEvidence=audio or [],
        explanation="Fixture item.",
        ambiguityFlags=[],
        relatedQuestionId=f"Q-{rid}" if status != "confirmed" and not excluded else None,
        origin="source",
        scopeMembership=membership,  # type: ignore[arg-type]
        excludedFromScore=excluded,
        importanceWeight=weight,
        weightReason=f"Fixture weight {weight}.",
        priorityRank=1,
        priorityTier="critical" if blocker else "medium",
        rrpaScorePlaceholder=rrpa if status != "confirmed" else 0.0,
        isCriticalBlocker=blocker,
    )


def _make_analysis(
    reqs: List[Requirement],
    deps: List[Dependency] | None = None,
    qs: List[ClarificationQuestion] | None = None,
    *,
    domain: str = "ecommerce",
    rev: str = "rev-base",
    critical_blockers: List[str] | None = None,
) -> AnalysisResult:
    active = [r for r in reqs if not r.excludedFromScore]
    tot_w = sum(r.importanceWeight for r in active)
    conf_w = sum(r.importanceWeight for r in active if r.status == "confirmed")
    score = int(round(100.0 * conf_w / tot_w)) if tot_w else None
    crit = critical_blockers if critical_blockers is not None else [r.id for r in active if r.isCriticalBlocker and r.status != "confirmed"]
    if qs is None:
        qs = [
            ClarificationQuestion(
                id=f"Q-{r.id}",
                priorityRank=i,
                priorityTier="critical" if r.isCriticalBlocker else "medium",
                requirementId=r.id,
                question=f"Clarify {r.title}?",
                whyItMatters="Reduces rework risk.",
                rrpaScore100=r.rrpaScorePlaceholder or 40.0,
            )
            for i, r in enumerate([x for x in active if x.status != "confirmed"], start=1)
        ]
    return AnalysisResult(
        analysisId="wi-test-01",
        mode="ai_assisted",
        provider="gemini",
        generatedAt="2026-12-31T15:00:00Z",
        projectRequest=ProjectRequest(
            id="req-wi-01",
            projectName="What-If Fixture",
            projectDomain=domain,
            rawText="Online store with Razorpay payments and guest checkout.",
            characterCount=54,
            submittedAt="2026-12-31T15:00:00Z",
        ),
        requirements=reqs,
        dependencies=deps or [],
        questions=qs,
        readiness=ReadinessResult(
            score=score,
            status="ready" if tot_w else "insufficient_data",
            assessment="Needs clarification",
            formulaNote="Slide 6 PRS",
            totalWeight=tot_w,
            weightedConfirmed=conf_w,
            weightedUnclear=sum(r.importanceWeight for r in active if r.status == "unclear"),
            weightedMissing=sum(r.importanceWeight for r in active if r.status == "missing"),
            criticalBlockerCount=len(crit),
            criticalBlockerIds=crit,
            counts=ReadinessCounts(
                confirmed=sum(1 for r in active if r.status == "confirmed"),
                unclear=sum(1 for r in active if r.status == "unclear"),
                missing=sum(1 for r in active if r.status == "missing"),
                total=len(active),
            ),
            disclaimer="Test fixture.",
        ),
        brief=ProjectBrief(
            projectTitle="What-If Fixture",
            generatedAt="2026-12-31T15:00:00Z",
            analysisMode="ai_assisted",
            overview=BriefField(id="ov", label="Overview", value="Confirmed", defaultValue="Confirmed", isConfirmed=True),
            timeline=BriefField(id="tl", label="Timeline", value="To be confirmed", defaultValue="To be confirmed", isConfirmed=False),
        ),
        scopeRevisionId=rev,
    )


def _make_rec(rec_id: str, weight: int = 3) -> RecommendationItem:
    return RecommendationItem(
        id=rec_id,
        projectRevisionId="rev-base",
        title="Order tracking page",
        description="Track order status without account.",
        category="feature",
        rationale="Helps guest buyers.",
        relatedRequirementIds=[],
        expectedBenefit="Fewer support calls.",
        potentialDisadvantages="Adds lookup screen.",
        proposedWeight=weight,
        rerpa=ReRPABreakdown(
            rawScore=80.0,
            displayScore=80.0,
            factors=ReRPAFactors(value=0.8, scopeRelevance=0.8, riskReduction=0.8, dependencyCompatibility=0.8, effort=0.2),
            weightedValue=24.0,
            weightedRelevance=20.0,
            weightedRisk=16.0,
            weightedCompatibility=12.0,
            weightedEffortBenefit=8.0,
            explanation="Test ReRPA.",
        ),
        origin="ai_recommendation",
        provider="groq",
    )


def _make_w59_fixture() -> AnalysisResult:
    """Section 17 independent fixture: total active weight=59, confirmed=24, A=5, B=4, C=5."""
    reqs = [
        # Confirmed = 24
        _make_req("R-C1", "Store catalog", 5, "confirmed"),
        _make_req("R-C2", "Razorpay checkout", 5, "confirmed"),
        _make_req("R-C3", "Guest flow", 5, "confirmed"),
        _make_req("R-C4", "Tamil labels", 5, "confirmed"),
        _make_req("R-C5", "Contact footer", 4, "confirmed"),
        # Unresolved = 35 (A=5, B=4, C=5, plus 21 more)
        _make_req("R-A", "Payment confirmation", 5, "unclear", rrpa=92.0, blocker=True),
        _make_req("R-B", "Fulfilment zones", 4, "unclear", rrpa=78.0),
        _make_req("R-C", "Inventory API", 5, "missing", rrpa=88.0, blocker=True),
        _make_req("R-D", "Refund rules", 5, "missing", rrpa=70.0),
        _make_req("R-E", "Tax invoicing", 4, "unclear", rrpa=64.0),
        _make_req("R-F", "Admin alerts", 4, "missing", rrpa=58.0),
        _make_req("R-G", "Launch date", 4, "missing", rrpa=55.0),
        _make_req("R-H", "Budget ceiling", 4, "missing", rrpa=52.0),
        # Excluded item MUST have MRG = None (not applicable) and NOT inflate W=59!
        _make_req("R-EX", "Excluded mobile app", 5, "confirmed", excluded=True, membership="excluded"),
    ]
    return _make_analysis(reqs)


def test_section_17_exact_mrg_and_immutable_state():
    base = _make_w59_fixture()
    snapshot = copy.deepcopy(base.model_dump())

    # Baseline check: 100 * 24 / 59 = 40.677966...
    sim0 = simulate_what_if(base, resolved_requirement_ids=[])
    assert sim0.baselineConfirmedWeight == 24
    assert sim0.baselineTotalWeight == 59
    assert math.isclose(sim0.baselinePrsExact or 0.0, 100.0 * 24 / 59, abs_tol=1e-9)

    # Resolve A (w=5) -> 29/59 = 49.152542..., MRG_A = 8.474576...
    sim_a = simulate_what_if(base, resolved_requirement_ids=["R-A", "R-A"])  # duplicate ignored!
    assert math.isclose(sim_a.projectedPrsExact or 0.0, 100.0 * 29 / 59, abs_tol=1e-9)
    assert math.isclose(sim_a.prsDeltaPoints or 0.0, 100.0 * 5 / 59, abs_tol=1e-9)
    mrg_a = next(m for m in sim_a.marginalGains if m.requirementId == "R-A")
    assert math.isclose(mrg_a.mrgPoints or 0.0, 100.0 * 5 / 59, abs_tol=1e-9)

    # Confirmed requirement has MRG = 0.0; excluded has MRG = None / isApplicable=False
    mrg_c = next(m for m in sim_a.marginalGains if m.requirementId == "R-C1")
    assert mrg_c.mrgPoints == 0.0 and mrg_c.isApplicable is True
    mrg_ex = next(m for m in sim_a.marginalGains if m.requirementId == "R-EX")
    assert mrg_ex.mrgPoints is None and mrg_ex.isApplicable is False

    # Resolve A + B -> 33/59 = 55.932203...
    sim_ab = simulate_what_if(base, resolved_requirement_ids=["R-A", "R-B"])
    assert math.isclose(sim_ab.projectedPrsExact or 0.0, 100.0 * 33 / 59, abs_tol=1e-9)

    # Resolve A + B + C -> 38/59 = 64.406779...
    sim_abc = simulate_what_if(base, resolved_requirement_ids=["R-A", "R-B", "R-C"])
    assert math.isclose(sim_abc.projectedPrsExact or 0.0, 100.0 * 38 / 59, abs_tol=1e-9)

    # Canonical state 100% unchanged!
    assert base.model_dump() == snapshot
    assert base.readiness.weightedConfirmed == 24
    assert base.readiness.totalWeight == 59


def test_section_27_scope_expansion_mathematics():
    reqs = [
        _make_req("R-1", "Catalog", 5, "confirmed"),
        _make_req("R-2", "Checkout", 4, "confirmed"),
        _make_req("R-3", "Labels", 3, "confirmed"),
        _make_req("R-4", "Refunds", 4, "unclear"),
        _make_req("R-5", "Delivery", 4, "missing"),
    ]
    base = _make_analysis(reqs)
    rec = _make_rec("REC-01", weight=3)

    # Unresolved add: 12/23 = 52.173913...
    s1 = simulate_what_if(base, proposed_recommendations=[WhatIfRecommendationInput(recommendation=rec, markConfirmed=False)])
    assert s1.baselineTotalWeight == 20 and s1.projectedTotalWeight == 23
    assert math.isclose(s1.projectedPrsExact or 0.0, 100.0 * 12 / 23, abs_tol=1e-9)

    # Confirmed add: 15/23 = 65.217391...
    s2 = simulate_what_if(base, proposed_recommendations=[WhatIfRecommendationInput(recommendation=rec, markConfirmed=True)])
    assert math.isclose(s2.projectedPrsExact or 0.0, 100.0 * 15 / 23, abs_tol=1e-9)

    # Resolve R-4 (w=4) + unresolved add (w=3): 16/23 = 69.565217...
    s3 = simulate_what_if(
        base,
        resolved_requirement_ids=["R-4"],
        proposed_recommendations=[WhatIfRecommendationInput(recommendation=rec, markConfirmed=False)],
    )
    assert math.isclose(s3.projectedPrsExact or 0.0, 100.0 * 16 / 23, abs_tol=1e-9)
    assert base.readiness.score == 60  # Actual PRS stays 60%!


def test_section_20_dependency_unlock_count_multiple_prerequisites_and_inferred():
    reqs = [
        _make_req("A", "Payment gateway", 5, "missing", blocker=True),
        _make_req("B", "Warehouse API", 5, "missing", blocker=True),
        _make_req("C", "Order fulfilment", 4, "unclear"),
        _make_req("D", "Customer email", 3, "unclear"),
        _make_req("E", "Unrelated static bio", 2, "unclear"),
    ]
    deps = [
        Dependency(id="D1", sourceId="A", targetId="C", type="blocks", label="Payment needed", provenance="domain_rule", isAuthoritative=True),
        Dependency(id="D2", sourceId="B", targetId="C", type="blocks", label="Inventory needed", provenance="domain_rule", isAuthoritative=True),
        Dependency(id="D3", sourceId="C", targetId="D", type="blocks", label="Fulfilment needed", provenance="domain_rule", isAuthoritative=True),
        # Inferred candidate edge MUST NOT block E!
        Dependency(id="D4", sourceId="A", targetId="E", type="impacts", label="Maybe related", provenance="inferred_candidate", isAuthoritative=False),
        # Duplicate edge safely collapsed
        Dependency(id="D5", sourceId="A", targetId="C", type="blocks", label="Dup", provenance="domain_rule", isAuthoritative=True),
    ]
    base = _make_analysis(reqs, deps)

    # A alone does NOT unlock C because B remains unresolved!
    sa = simulate_what_if(base, resolved_requirement_ids=["A"])
    assert sa.dependencyImpact.newlyUnblockedIds == []
    assert sa.dependencyImpact.dependencyUnlockCount == 0
    assert "B" in sa.dependencyImpact.remainingPrerequisitesByTarget.get("C", [])
    assert len(sa.dependencyImpact.inferredCandidateImpacts) == 1

    # B alone does NOT unlock C either!
    sb = simulate_what_if(base, resolved_requirement_ids=["B"])
    assert sb.dependencyImpact.newlyUnblockedIds == []

    # A + B together unlock C (NOT D, because C is NOT auto-confirmed!)
    sab = simulate_what_if(base, resolved_requirement_ids=["A", "B"])
    assert sab.dependencyImpact.newlyUnblockedIds == ["C"]
    assert sab.dependencyImpact.dependencyUnlockCount == 1
    assert "D" not in sab.dependencyImpact.newlyUnblockedIds

    # A + B + C unlock C and D!
    sabc = simulate_what_if(base, resolved_requirement_ids=["A", "B", "C"])
    assert sabc.dependencyImpact.newlyUnblockedIds == ["C", "D"]
    assert sabc.dependencyImpact.dependencyUnlockCount == 2


def test_section_22_25_smart_clarification_planner_exact_vs_unreachable_and_oracle():
    base = _make_w59_fixture()

    # Target = 80% on W=59, C=24 -> ceil(47.2) = 48 -> need +24 additional weight!
    plan = plan_clarifications(base, target_prs=80.0, mode="minimum_questions")
    assert plan.strategy == "exact"
    assert plan.isOptimalGuaranteed is True
    assert plan.requiredConfirmedWeight == 48
    assert plan.requiredAdditionalWeight == 24
    assert plan.targetReachable is True
    assert plan.projectedConfirmedWeight >= 48
    # Independent brute-force oracle: minimum questions to hit +24 from [5,5,5,4,4,4,4,4] is 5 (5+5+5+4+4=23 < 24 -> needs 6? wait: 5+5+5+4+4+4=27! 5 items max is 23!)
    assert plan.distinctQuestionCount == 6

    # Target already achieved (40% <= 40.677%)
    plan_done = plan_clarifications(base, target_prs=40.0)
    assert plan_done.targetReachable is True
    assert plan_done.distinctQuestionCount == 0
    assert plan_done.targetReachedWithBlockersRemaining is True

    # Unreachable target when a requirement lacks a mapped question
    no_q_base = _make_analysis(base.requirements, qs=[])
    plan_un = plan_clarifications(no_q_base, target_prs=80.0)
    assert plan_un.strategy == "unreachable"
    assert plan_un.targetReachable is False
    assert math.isclose(plan_un.maxReachableWithQuestionsPrs or 0.0, 100.0 * 24 / 59, abs_tol=1e-9)

    # Blocker-first mode selects R-A and R-C first
    plan_bf = plan_clarifications(base, target_prs=55.0, mode="blocker_first")
    assert set(plan_bf.blockersAddressedIds) == {"R-A", "R-C"}
    assert plan_bf.remainingBlockerIds == []


def test_zero_external_ai_calls_spy_and_tampered_scores_recomputed(monkeypatch):
    import groq
    from google import genai

    def boom(*_args, **_kwargs):
        raise AssertionError("External AI provider MUST NEVER be called in What-If Lab!")

    monkeypatch.setattr(groq, "AsyncGroq", boom)
    monkeypatch.setattr(genai, "Client", boom)

    client = TestClient(create_app(Settings(_env_file=None, gemini_api_key="fake", groq_api_key="fake")))
    base = _make_w59_fixture()
    # Deliberately tamper readiness score to 99 -> server MUST ignore it and compute 40.677966%
    tampered = base.model_copy(update={"readiness": base.readiness.model_copy(update={"score": 99})})

    r1 = client.post("/api/v1/what-if/simulate", json={"analysis": tampered.model_dump(), "resolvedRequirementIds": ["R-A"]})
    assert r1.status_code == 200
    assert math.isclose(r1.json()["baselinePrsExact"], 100.0 * 24 / 59, abs_tol=1e-9)

    r2 = client.post("/api/v1/what-if/plan", json={"analysis": tampered.model_dump(), "targetPrs": 70.0, "mode": "blocker_first"})
    assert r2.status_code == 200
    assert r2.json()["targetReachable"] is True

    r3 = client.post(
        "/api/v1/what-if/compare",
        json={
            "analysis": base.model_dump(),
            "scenarios": [
                {"id": "S1", "name": "Payment first", "baseRevisionId": "rev-base", "selectedRequirementIds": ["R-A"]},
                {"id": "S2", "name": "Stale scenario", "baseRevisionId": "rev-old", "selectedRequirementIds": ["R-B"]},
            ],
        },
    )
    assert r3.status_code == 200
    assert r3.json()["hasMixedOrStaleRevisions"] is True

    # Invalid requirement ID -> HTTP 400
    r_bad = client.post("/api/v1/what-if/simulate", json={"analysis": base.model_dump(), "resolvedRequirementIds": ["R-DOES-NOT-EXIST"]})
    assert r_bad.status_code == 400


def test_empty_scope_cyclic_candidates_and_performance_bounds():
    # Empty active scope -> insufficient_data, no ZeroDivisionError
    empty = _make_analysis([_make_req("R-EX", "Excluded app", 5, "confirmed", excluded=True, membership="excluded")])
    sim_e = simulate_what_if(empty)
    assert sim_e.hasInsufficientData is True and sim_e.baselinePrsExact is None
    plan_e = plan_clarifications(empty, target_prs=80.0)
    assert plan_e.strategy == "insufficient_data"

    # Cyclic candidate graph preserved cleanly (distinct titles so dedup never collapses them)
    r1 = _make_req("R-1", "Authentication token policy", 4, "unclear")
    r2 = _make_req("R-2", "Session database schema", 4, "unclear")
    cyc_deps = [
        Dependency(id="C1", sourceId="R-1", targetId="R-2", type="blocks", label="A->B", provenance="domain_rule", isAuthoritative=True),
        Dependency(id="C2", sourceId="R-2", targetId="R-1", type="blocks", label="B->A", provenance="domain_rule", isAuthoritative=True),
    ]
    cyc_out = simulate_what_if(_make_analysis([r1, r2], cyc_deps), resolved_requirement_ids=["R-1"])
    assert cyc_out.dependencyImpact.isAcyclic is False
    assert len(cyc_out.dependencyImpact.cycles) >= 1

    # Performance benchmarks: 10, 20, 40, 60 requirements (distinct words!)
    for n in (10, 20, 40, 60):
        many = [
            _make_req(f"R-{i:02d}", f"Module_{i}_cap_{chr(65 + (i % 26))}{i}", (i % 5) + 1, "confirmed" if i % 4 == 0 else "unclear", rrpa=float(100 - i))
            for i in range(1, n + 1)
        ]
        many_base = _make_analysis(many)
        t0 = time.perf_counter()
        p = plan_clarifications(many_base, target_prs=85.0)
        elapsed = (time.perf_counter() - t0) * 1000.0
        assert elapsed < 1000.0, f"Planner took too long for n={n}: {elapsed:.1f}ms"
        if n >= 40:
            # Exceeds MAX_EXACT_CANDIDATES=18 -> MUST honestly label greedy_heuristic!
            assert p.strategy == "greedy_heuristic"
            assert p.isOptimalGuaranteed is False


def test_excluded_and_stale_handling_and_audio_evidence_untouched():
    from app.schemas.voicetrace import AudioEvidenceRange, RequirementAudioEvidence

    audio_ev = RequirementAudioEvidence(
        requirementId="R-A",
        evidenceId="EV-1",
        quote="voice req quote",
        reviewedStartUtf16=0,
        reviewedEndUtf16=15,
        ranges=[AudioEvidenceRange(segmentIds=["SEG-001"], startSeconds=1.2, endSeconds=3.4)],
        segmentIds=["SEG-001"],
        alignmentStatus="exact_segment_alignment",
        granularity="segment",
        reason="Exact segment match.",
    )
    reqs = [
        _make_req("R-A", "Voice req", 5, "unclear", audio=[audio_ev]),
        _make_req("R-EX", "Excluded mobile app", 4, "confirmed", excluded=True, membership="excluded"),
    ]
    base = _make_analysis(reqs, rev="rev-v1")
    res = simulate_what_if(base, resolved_requirement_ids=["R-A", "R-EX"], expected_revision_id="rev-stale")
    assert res.isStaleRevision is True
    assert "R-EX" not in res.selectedRequirementIds
    assert any("R-EX" in w for w in res.warnings)
    # Original audio evidence strictly preserved on canonical snapshot!
    assert base.requirements[0].audioEvidence[0].ranges[0].startSeconds == 1.2

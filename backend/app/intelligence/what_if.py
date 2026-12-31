"""BriefReady What-If Lab — Deterministic Simulation, MRG, DUC & Smart Planner Engine.

Strict guarantees:
- ZERO external AI calls.
- ZERO mutation of canonical `AnalysisResult`, `rawText`, `evidence`, or `audioEvidence`.
- Frozen Slide 6 formulas untouched:
    PRS  = 100 * SUM(w_i * s_i) / SUM(w_i),  s_i = 1 if confirmed else 0
    RRPA = 0.4C + 0.35D + 0.25R
    Edge A -> B means B depends on A
- New separate simulation metrics:
    MRG_i = 100 * w_i * (1 - s_i) / W   (fixed scope only)
    DUC(S) = |{v : v blocked in baseline AND unblocked after resolving S}|
"""

from __future__ import annotations

import math
import time
from dataclasses import dataclass
from fractions import Fraction
from typing import Dict, List, Optional, Sequence, Set, Tuple

import networkx as nx

from app.intelligence.engine import ResolveEngine
from app.intelligence.readiness import (
    THRESHOLD_NEARLY_READY_MAX,
    THRESHOLD_NEEDS_CLARIFICATION_MAX,
    THRESHOLD_NOT_READY_MAX,
)
from app.intelligence.recommendation_scope import build_requirement_from_recommendation
from app.schemas.contract import AnalysisResult, Dependency, Requirement
from app.schemas.what_if import (
    ClarificationPlanResult,
    DependencyImpactSummary,
    PlannedQuestionStep,
    PlanningMode,
    PlanningStrategy,
    RequirementMarginalGain,
    ScenarioComparisonResult,
    SimulationAssumption,
    SimulationScenario,
    SimulationScenarioInput,
    WhatIfRecommendationInput,
    WhatIfSimulationResult,
)

# Bounded optimization limits to guarantee predictable CPU & memory usage
MAX_EXACT_CANDIDATES = 18
MAX_SEARCH_STATES = 25_000
MAX_PLANNER_SECONDS = 0.50


def _active_requirements(requirements: Sequence[Requirement]) -> List[Requirement]:
    return [r for r in requirements if not r.excludedFromScore]


def _exact_prs(confirmed_w: int, total_w: int) -> Tuple[Optional[float], Optional[int]]:
    if total_w <= 0:
        return None, None
    exact = 100.0 * confirmed_w / total_w
    return exact, int(round(exact))


def _band_label(exact_prs: Optional[float], blocker_count: int) -> Tuple[str, bool]:
    if exact_prs is None:
        return "Insufficient analysable information", False
    if blocker_count > 0:
        return "Blocked by critical requirement(s)", False
    if exact_prs <= THRESHOLD_NOT_READY_MAX:
        return "Not ready", False
    if exact_prs <= THRESHOLD_NEEDS_CLARIFICATION_MAX:
        return "Needs clarification", False
    if exact_prs <= THRESHOLD_NEARLY_READY_MAX:
        return "Nearly ready", False
    return "Ready for review", True


def _required_confirmed_weight_ceil(target_prs: float, total_w: int) -> int:
    """Exact rational ceiling: ceil(target_prs * total_w / 100), immune to float drift."""
    if total_w <= 0 or target_prs <= 0.0:
        return 0
    if target_prs >= 100.0:
        return total_w
    frac = Fraction(str(target_prs)) * total_w / 100
    return int(math.ceil(frac))


def _build_auth_and_full_graphs(
    requirements: Sequence[Requirement],
    dependencies: Sequence[Dependency],
) -> Tuple[nx.DiGraph, nx.DiGraph]:
    valid_ids = {r.id for r in requirements if not r.excludedFromScore}
    full_g = nx.DiGraph()
    auth_g = nx.DiGraph()
    for rid in valid_ids:
        full_g.add_node(rid)
        auth_g.add_node(rid)
    for dep in dependencies:
        if dep.sourceId in valid_ids and dep.targetId in valid_ids and dep.sourceId != dep.targetId:
            full_g.add_edge(dep.sourceId, dep.targetId)
            if dep.provenance != "inferred_candidate":
                auth_g.add_edge(dep.sourceId, dep.targetId)
    return full_g, auth_g


def _authoritative_blocker_map(
    auth_g: nx.DiGraph,
    unresolved_ids: Set[str],
) -> Dict[str, List[str]]:
    """Map each node v to sorted authoritative unresolved direct prerequisites u (u -> v).

    Per our blocker policy, a requirement v is blocked iff it has at least one
    authoritative prerequisite u that remains unresolved (unclear or missing).
    Inferred candidate edges NEVER block v.
    """
    result: Dict[str, List[str]] = {}
    for node in auth_g.nodes:
        prereqs = sorted(u for u in auth_g.predecessors(node) if u in unresolved_ids)
        result[node] = prereqs
    return result


def compute_marginal_gains(
    analysis: AnalysisResult,
) -> List[RequirementMarginalGain]:
    """Compute exact MRG_i = 100 * w_i * (1 - s_i) / W for every requirement."""
    active = _active_requirements(analysis.requirements)
    total_w = sum(r.importanceWeight for r in active)
    results: List[RequirementMarginalGain] = []

    for r in analysis.requirements:
        if r.excludedFromScore:
            reason = (
                "Not applicable — excluded from active scope."
                if r.scopeMembership == "excluded"
                else (
                    "Not applicable — deferred to a future phase."
                    if r.scopeMembership == "future_phase"
                    else "Not applicable — optional / unapproved scope."
                )
            )
            results.append(
                RequirementMarginalGain(
                    requirementId=r.id,
                    title=r.title,
                    status=r.status,
                    scopeMembership=r.scopeMembership,
                    importanceWeight=r.importanceWeight,
                    mrgPoints=None,
                    isApplicable=False,
                    reason=reason,
                    rrpaScore100=None,
                    isCriticalBlocker=False,
                    directDownstreamCount=0,
                    transitiveDownstreamCount=0,
                    relatedQuestionId=None,
                    blockedByIds=[],
                )
            )
            continue

        if total_w <= 0:
            results.append(
                RequirementMarginalGain(
                    requirementId=r.id,
                    title=r.title,
                    status=r.status,
                    scopeMembership=r.scopeMembership,
                    importanceWeight=r.importanceWeight,
                    mrgPoints=None,
                    isApplicable=False,
                    reason="Insufficient active scope weight (W = 0).",
                    rrpaScore100=r.rrpaScorePlaceholder,
                    isCriticalBlocker=r.isCriticalBlocker,
                    directDownstreamCount=r.directDownstreamCount,
                    transitiveDownstreamCount=r.transitiveDownstreamCount,
                    relatedQuestionId=r.relatedQuestionId,
                    blockedByIds=list(r.blockedByIds),
                )
            )
            continue

        if r.status == "confirmed":
            mrg_val = 0.0
            reason = "Already confirmed (s_i = 1); MRG = 0.0 percentage points."
        else:
            mrg_val = 100.0 * r.importanceWeight / total_w
            reason = (
                f"MRG = 100 × {r.importanceWeight} / {total_w} = {mrg_val:.6f} pts "
                "(fixed-scope potential gain if sufficiently confirmed)."
            )
        results.append(
            RequirementMarginalGain(
                requirementId=r.id,
                title=r.title,
                status=r.status,
                scopeMembership=r.scopeMembership,
                importanceWeight=r.importanceWeight,
                mrgPoints=mrg_val,
                isApplicable=True,
                reason=reason,
                rrpaScore100=r.rrpaScorePlaceholder,
                isCriticalBlocker=r.isCriticalBlocker,
                directDownstreamCount=r.directDownstreamCount,
                transitiveDownstreamCount=r.transitiveDownstreamCount,
                relatedQuestionId=r.relatedQuestionId,
                blockedByIds=list(r.blockedByIds),
            )
        )

    # Sort unresolved by highest MRG, then RRPA, then ID
    results.sort(
        key=lambda x: (
            0 if (x.isApplicable and x.status != "confirmed") else (1 if x.isApplicable else 2),
            -(x.mrgPoints or 0.0),
            -(x.rrpaScore100 or 0.0),
            x.requirementId,
        )
    )
    return results


def _compute_dependency_impact(
    *,
    baseline_reqs: Sequence[Requirement],
    simulated_reqs: Sequence[Requirement],
    dependencies: Sequence[Dependency],
    baseline_critical_blockers: Sequence[str],
    simulated_critical_blockers: Sequence[str],
    resolved_ids: Sequence[str],
    cycles: List[List[str]],
    is_acyclic: bool,
) -> DependencyImpactSummary:
    full_g, auth_g = _build_auth_and_full_graphs(simulated_reqs, dependencies)
    base_unresolved = {r.id for r in baseline_reqs if not r.excludedFromScore and r.status != "confirmed"}
    sim_unresolved = {r.id for r in simulated_reqs if not r.excludedFromScore and r.status != "confirmed"}

    base_prereqs = _authoritative_blocker_map(auth_g, base_unresolved)
    sim_prereqs = _authoritative_blocker_map(auth_g, sim_unresolved)

    newly_unblocked: List[str] = []
    still_blocked: List[str] = []
    remaining_prereqs: Dict[str, List[str]] = {}
    for node in sorted(auth_g.nodes):
        b_list = base_prereqs.get(node, [])
        s_list = sim_prereqs.get(node, [])
        if b_list and not s_list:
            newly_unblocked.append(node)
        elif s_list:
            still_blocked.append(node)
            remaining_prereqs[node] = s_list

    # Unique downstream counts for selected resolved requirements (deduplicated across set S)
    direct_by_resolved: Dict[str, int] = {}
    all_unique_desc: Set[str] = set()
    for rid in resolved_ids:
        if rid in full_g:
            direct_by_resolved[rid] = int(full_g.out_degree(rid))
            all_unique_desc.update(nx.descendants(full_g, rid))
    # Remove items inside S itself from downstream affected count
    all_unique_desc.difference_update(resolved_ids)

    inferred_impacts: List[str] = []
    resolved_set = set(resolved_ids)
    for dep in dependencies:
        if dep.provenance == "inferred_candidate" and dep.sourceId in resolved_set:
            inferred_impacts.append(
                f"{dep.sourceId} → {dep.targetId} ({dep.label}; inferred candidate, non-blocking)"
            )

    base_crit = sorted(set(baseline_critical_blockers))
    sim_crit = sorted(set(simulated_critical_blockers))
    resolved_blockers = sorted(set(base_crit) - set(sim_crit))
    remaining_blockers = sorted(set(base_crit).intersection(sim_crit))

    return DependencyImpactSummary(
        currentCriticalBlockerIds=base_crit,
        projectedCriticalBlockerIds=sim_crit,
        resolvedBlockerIds=resolved_blockers,
        remainingBlockerIds=remaining_blockers,
        newlyUnblockedIds=newly_unblocked,
        stillBlockedIds=still_blocked,
        dependencyUnlockCount=len(newly_unblocked),
        directDownstreamByResolved=direct_by_resolved,
        transitiveDownstreamUniqueCount=len(all_unique_desc),
        remainingPrerequisitesByTarget=remaining_prereqs,
        inferredCandidateImpacts=inferred_impacts,
        cycles=cycles,
        isAcyclic=is_acyclic,
    )


def _max_reachable_with_questions(analysis: AnalysisResult) -> Optional[float]:
    active = _active_requirements(analysis.requirements)
    total_w = sum(r.importanceWeight for r in active)
    if total_w <= 0:
        return None
    conf_w = sum(r.importanceWeight for r in active if r.status == "confirmed")
    unresolved_ids = {r.id for r in active if r.status != "confirmed"}
    covered_by_q = {
        q.requirementId
        for q in analysis.questions
        if q.requirementId in unresolved_ids
    }
    add_w = sum(r.importanceWeight for r in active if r.id in covered_by_q)
    return 100.0 * (conf_w + add_w) / total_w


def simulate_what_if(
    analysis: AnalysisResult,
    *,
    resolved_requirement_ids: Sequence[str] = (),
    proposed_recommendations: Sequence[WhatIfRecommendationInput] = (),
    expected_revision_id: Optional[str] = None,
) -> WhatIfSimulationResult:
    """Pure deep-copy simulation (ZERO AI calls, ZERO mutation of canonical state)."""
    base_rev = analysis.scopeRevisionId or "rev-1"
    is_stale = bool(expected_revision_id and expected_revision_id != base_rev)
    warnings: List[str] = []
    if is_stale:
        warnings.append(
            f"Scenario references revision '{expected_revision_id}', which differs from current revision '{base_rev}'."
        )

    # Validate & deduplicate selected requirement IDs (never silently fabricate IDs!)
    req_by_id = {r.id: r for r in analysis.requirements}
    unique_selected: List[str] = list(dict.fromkeys(resolved_requirement_ids))
    valid_resolved: List[str] = []
    for rid in unique_selected:
        req = req_by_id.get(rid)
        if req is None:
            raise ValueError(f"Unknown requirement ID '{rid}' in simulation request.")
        if req.excludedFromScore:
            warnings.append(
                f"Ignored '{rid}' ({req.title}) because excluded/optional/future-phase items cannot be resolved as active scope."
            )
            continue
        if req.status == "confirmed":
            warnings.append(f"'{rid}' is already confirmed; resolving it adds 0.0 percentage points.")
            continue
        valid_resolved.append(rid)

    # Compute baseline numbers strictly from canonical snapshot
    base_active = _active_requirements(analysis.requirements)
    base_total_w = sum(r.importanceWeight for r in base_active)
    base_conf_w = sum(r.importanceWeight for r in base_active if r.status == "confirmed")
    base_exact, base_round = _exact_prs(base_conf_w, base_total_w)
    base_crit = list(analysis.readiness.criticalBlockerIds)
    base_assessment, base_ready = _band_label(base_exact, len(base_crit))

    # Pure deep copy — canonical `analysis` is NEVER touched
    cloned = analysis.model_copy(deep=True)
    assumptions: List[SimulationAssumption] = []

    resolved_set = set(valid_resolved)
    mutated_reqs: List[Requirement] = []
    for r in cloned.requirements:
        if r.id in resolved_set:
            assumptions.append(
                SimulationAssumption(
                    kind="hypothetical_confirm",
                    targetId=r.id,
                    label=r.title,
                    note="Assumes a sufficiently specific, reviewed client answer confirms this requirement.",
                )
            )
            # Hypothetically flip status ONLY on clone; never create fake evidence/answer/audio!
            mutated_reqs.append(r.model_copy(update={"status": "confirmed"}))
        else:
            mutated_reqs.append(r)

    # Hypothetically add temporary SIM-ADD-xx recommendation items (never real R-ADD-xx!)
    sim_rec_ids: List[str] = []
    added_deps: List[Dependency] = []
    existing_ids = {r.id for r in mutated_reqs}
    for idx, rec_in in enumerate(proposed_recommendations, start=1):
        rec = rec_in.recommendation
        if rec.id in sim_rec_ids:
            continue
        sim_rec_ids.append(rec.id)
        temp_id = f"SIM-ADD-{idx:02d}"
        temp_req = build_requirement_from_recommendation(
            rec, temp_id, mark_confirmed=rec_in.markConfirmed
        )
        mutated_reqs.append(temp_req)
        existing_ids.add(temp_id)
        assumptions.append(
            SimulationAssumption(
                kind="hypothetical_add_confirmed" if rec_in.markConfirmed else "hypothetical_add_unresolved",
                targetId=temp_id,
                label=rec.title,
                note=(
                    f"Hypothetically adds {rec.id} (w={rec.proposedWeight}) as sufficiently confirmed."
                    if rec_in.markConfirmed
                    else f"Hypothetically adds {rec.id} (w={rec.proposedWeight}) as unresolved, expanding denominator."
                ),
            )
        )
        for d_idx, pdep in enumerate(rec.proposedDependencies, start=1):
            if pdep.sourceId in existing_ids and pdep.sourceId != temp_id:
                added_deps.append(
                    Dependency(
                        id=f"DEP-SIM-{temp_id}-{d_idx}",
                        sourceId=pdep.sourceId,
                        targetId=temp_id,
                        type=pdep.type,
                        label=pdep.label,
                        reason=f"Simulated dependency from {rec.id}.",
                        provenance="inferred_candidate",
                        isCritical=False,
                        isAuthoritative=False,
                    )
                )

    # Re-run deterministic Resolve engine on clone (preserving ALL existing weights & exclusions!)
    sim_deps_in = list(cloned.dependencies) + added_deps
    resolve_out = ResolveEngine().run(
        raw_text=cloned.projectRequest.rawText,
        project_domain=cloned.projectRequest.projectDomain,
        requirements=mutated_reqs,
        candidate_dependencies=sim_deps_in,
        existing_questions=list(cloned.questions),
        add_domain_gaps=False,
        preserve_existing_weights=True,
    )

    proj_active = _active_requirements(resolve_out.requirements)
    proj_total_w = sum(r.importanceWeight for r in proj_active)
    proj_conf_w = sum(r.importanceWeight for r in proj_active if r.status == "confirmed")
    proj_exact, proj_round = _exact_prs(proj_conf_w, proj_total_w)
    delta = (
        proj_exact - base_exact
        if (proj_exact is not None and base_exact is not None)
        else None
    )

    proj_assessment, proj_ready = _band_label(
        proj_exact, len(resolve_out.dependency_analysis.criticalBlockerIds)
    )

    dep_impact = _compute_dependency_impact(
        baseline_reqs=analysis.requirements,
        simulated_reqs=resolve_out.requirements,
        dependencies=resolve_out.dependencies,
        baseline_critical_blockers=base_crit,
        simulated_critical_blockers=resolve_out.dependency_analysis.criticalBlockerIds,
        resolved_ids=valid_resolved,
        cycles=resolve_out.dependency_analysis.cycles,
        is_acyclic=resolve_out.dependency_analysis.isAcyclic,
    )

    if sim_rec_ids and delta is not None and delta < 0:
        warnings.append(
            "Adding unresolved proposed scope expands the denominator and lowers PRS until confirmed."
        )

    return WhatIfSimulationResult(
        baseRevisionId=base_rev,
        isStaleRevision=is_stale,
        hasInsufficientData=(base_total_w == 0 and proj_total_w == 0),
        baselineConfirmedWeight=base_conf_w,
        baselineTotalWeight=base_total_w,
        baselinePrsExact=base_exact,
        baselinePrsRounded=base_round,
        projectedConfirmedWeight=proj_conf_w,
        projectedTotalWeight=proj_total_w,
        projectedPrsExact=proj_exact,
        projectedPrsRounded=proj_round,
        prsDeltaPoints=delta,
        baselineAssessment=base_assessment,
        projectedAssessment=proj_assessment,
        readyAllowedBaseline=base_ready,
        readyAllowedProjected=proj_ready,
        maxPossibleFixedScopePrs=100.0 if base_total_w > 0 else None,
        maxReachableWithQuestionsPrs=_max_reachable_with_questions(analysis),
        selectedRequirementIds=valid_resolved,
        selectedRecommendationIds=sim_rec_ids,
        marginalGains=compute_marginal_gains(analysis),
        dependencyImpact=dep_impact,
        assumptions=assumptions,
        warnings=warnings,
    )


@dataclass(frozen=True)
class _PlannerCandidate:
    question_id: str
    question: str
    covered_req_ids: Tuple[str, ...]
    weight: int
    clears_blockers: Tuple[str, ...]
    rrpa: float
    duc: int


def plan_clarifications(
    analysis: AnalysisResult,
    *,
    target_prs: float,
    mode: PlanningMode = "minimum_questions",
    expected_revision_id: Optional[str] = None,
) -> ClarificationPlanResult:
    """Deterministic Smart Clarification Planner with honest exact vs heuristic labels."""
    started = time.perf_counter()
    base_rev = analysis.scopeRevisionId or "rev-1"
    is_stale = bool(expected_revision_id and expected_revision_id != base_rev)
    warnings: List[str] = []
    if is_stale:
        warnings.append(
            f"Plan references revision '{expected_revision_id}', which differs from current revision '{base_rev}'."
        )

    active = _active_requirements(analysis.requirements)
    total_w = sum(r.importanceWeight for r in active)
    if total_w <= 0:
        return ClarificationPlanResult(
            baseRevisionId=base_rev,
            isStaleRevision=is_stale,
            targetPrs=target_prs,
            mode=mode,
            strategy="insufficient_data",
            isOptimalGuaranteed=False,
            currentConfirmedWeight=0,
            totalActiveWeight=0,
            currentPrsExact=None,
            requiredConfirmedWeight=0,
            requiredAdditionalWeight=0,
            plannedAddedWeight=0,
            projectedConfirmedWeight=0,
            projectedPrsExact=None,
            projectedPrsRounded=None,
            distinctQuestionCount=0,
            targetReachable=False,
            maxPossibleFixedScopePrs=None,
            maxReachableWithQuestionsPrs=None,
            remainingBlockerIds=list(analysis.readiness.criticalBlockerIds),
            explanation="Insufficient active scope weight (W = 0) to compute a clarification plan.",
            warnings=warnings,
        )

    req_by_id = {r.id: r for r in active}
    conf_w = sum(r.importanceWeight for r in active if r.status == "confirmed")
    cur_exact, cur_round = _exact_prs(conf_w, total_w)
    req_target_c = _required_confirmed_weight_ceil(target_prs, total_w)
    needed_add_w = max(0, req_target_c - conf_w)
    base_blockers = sorted(set(analysis.readiness.criticalBlockerIds))
    blocker_set = set(base_blockers)

    # Deduplicate by requirementId (keeping highest-RRPA, lowest-QID question) so
    # redundant duplicate questions covering the same blocker/requirement are never double-counted.
    seen_qids: Set[str] = set()
    best_q_by_req: Dict[str, Tuple[Tuple[float, str], _PlannerCandidate]] = {}
    unresolved_ids = {r.id for r in active if r.status != "confirmed"}
    _, auth_g = _build_auth_and_full_graphs(analysis.requirements, analysis.dependencies)
    base_prereqs = _authoritative_blocker_map(auth_g, unresolved_ids)

    for q in analysis.questions:
        if q.id in seen_qids:
            continue
        seen_qids.add(q.id)
        if q.requirementId not in unresolved_ids:
            continue
        req = req_by_id[q.requirementId]
        rrpa_val = float(q.rrpaScore100 if q.rrpaScore100 is not None else (req.rrpaScorePlaceholder or 0.0))
        sim_unres = unresolved_ids - {req.id}
        indiv_duc = sum(
            1 for node, pre in base_prereqs.items()
            if pre and all(p not in sim_unres for p in pre)
        )
        cand = _PlannerCandidate(
            question_id=q.id,
            question=q.question,
            covered_req_ids=(req.id,),
            weight=req.importanceWeight,
            clears_blockers=(req.id,) if req.id in blocker_set else (),
            rrpa=rrpa_val,
            duc=indiv_duc,
        )
        rank_key = (-rrpa_val, q.id)
        prev_best = best_q_by_req.get(req.id)
        if prev_best is None or rank_key < prev_best[0]:
            best_q_by_req[req.id] = (rank_key, cand)

    candidates: List[_PlannerCandidate] = [v[1] for v in best_q_by_req.values()]
    candidates.sort(key=lambda c: (-c.weight, -len(c.clears_blockers), -c.rrpa, c.question_id))
    covered_req_union: Set[str] = {rid for c in candidates for rid in c.covered_req_ids}

    max_add_w = sum(req_by_id[rid].importanceWeight for rid in covered_req_union)
    max_reach_prs = 100.0 * (conf_w + max_add_w) / total_w

    # Target already achieved!
    if needed_add_w == 0:
        elapsed_ms = (time.perf_counter() - started) * 1000.0
        return ClarificationPlanResult(
            baseRevisionId=base_rev,
            isStaleRevision=is_stale,
            targetPrs=target_prs,
            mode=mode,
            strategy="exact",
            isOptimalGuaranteed=True,
            currentConfirmedWeight=conf_w,
            totalActiveWeight=total_w,
            currentPrsExact=cur_exact,
            requiredConfirmedWeight=req_target_c,
            requiredAdditionalWeight=0,
            plannedAddedWeight=0,
            projectedConfirmedWeight=conf_w,
            projectedPrsExact=cur_exact,
            projectedPrsRounded=cur_round,
            distinctQuestionCount=0,
            targetReachable=True,
            maxPossibleFixedScopePrs=100.0,
            maxReachableWithQuestionsPrs=max_reach_prs,
            blockersAddressedIds=[],
            remainingBlockerIds=base_blockers,
            targetReachedWithBlockersRemaining=bool(base_blockers),
            steps=[],
            searchStatesExplored=1,
            executionTimeMs=round(elapsed_ms, 3),
            explanation=(
                f"Target {target_prs:g}% is already achieved at {cur_exact:.1f}% ({conf_w}/{total_w}). "
                + (
                    f"However, {len(base_blockers)} critical blocker(s) remain unresolved."
                    if base_blockers
                    else "No additional clarification questions are required for this threshold."
                )
            ),
            warnings=warnings,
        )

    # Check reachability honestly before searching
    if max_add_w < needed_add_w:
        elapsed_ms = (time.perf_counter() - started) * 1000.0
        # Identify blockers/unresolved requirements that lack clarification questions
        unmapped = sorted(unresolved_ids - covered_req_union)
        reason = (
            f"Target {target_prs:g}% requires {req_target_c}/{total_w} confirmed weight (+{needed_add_w}), "
            f"but available clarification questions cover at most +{max_add_w} (max reachable: {max_reach_prs:.1f}%)."
        )
        if unmapped:
            reason += f" Unresolved item(s) without mapped questions: {', '.join(unmapped[:5])}."
        return ClarificationPlanResult(
            baseRevisionId=base_rev,
            isStaleRevision=is_stale,
            targetPrs=target_prs,
            mode=mode,
            strategy="unreachable",
            isOptimalGuaranteed=True,
            currentConfirmedWeight=conf_w,
            totalActiveWeight=total_w,
            currentPrsExact=cur_exact,
            requiredConfirmedWeight=req_target_c,
            requiredAdditionalWeight=needed_add_w,
            plannedAddedWeight=0,
            projectedConfirmedWeight=conf_w,
            projectedPrsExact=cur_exact,
            projectedPrsRounded=cur_round,
            distinctQuestionCount=0,
            targetReachable=False,
            maxPossibleFixedScopePrs=100.0,
            maxReachableWithQuestionsPrs=max_reach_prs,
            blockersAddressedIds=[],
            remainingBlockerIds=base_blockers,
            targetReachedWithBlockersRemaining=False,
            steps=[],
            searchStatesExplored=1,
            executionTimeMs=round(elapsed_ms, 3),
            explanation=reason,
            warnings=warnings,
        )

    # Mode B (`blocker_first`): select one non-redundant question per reachable critical blocker first
    mandatory_blocker_idxs: List[int] = []
    covered_forced_reqs: Set[str] = set()
    if mode == "blocker_first":
        for i in sorted(
            [i for i, c in enumerate(candidates) if c.clears_blockers],
            key=lambda i: (-candidates[i].weight, -candidates[i].rrpa, candidates[i].question_id),
        ):
            if any(b not in covered_forced_reqs for b in candidates[i].clears_blockers):
                mandatory_blocker_idxs.append(i)
                covered_forced_reqs.update(candidates[i].covered_req_ids)

    forced_w = sum(req_by_id[rid].importanceWeight for rid in covered_forced_reqs)
    forced_set = set(mandatory_blocker_idxs)
    remaining_needed = max(0, needed_add_w - forced_w)
    pool_idxs = [i for i in range(len(candidates)) if i not in forced_set]

    states_explored = 0
    chosen_extra_idxs: List[int] = []
    strategy: PlanningStrategy = "exact" if mode == "minimum_questions" else "bounded_exact"
    optimal = (mode == "minimum_questions")

    def _true_union_duc(selected_reqs: Set[str]) -> int:
        sim_unres = unresolved_ids - selected_reqs
        return sum(
            1 for node, pre in base_prereqs.items()
            if pre and all(p not in sim_unres for p in pre)
        )

    if remaining_needed > 0:
        pool_idxs.sort(
            key=lambda i: (
                -candidates[i].weight,
                -len(candidates[i].clears_blockers),
                -candidates[i].rrpa,
                -candidates[i].duc,
                candidates[i].question_id,
            )
        )
        # Exact branch-and-bound evaluating TRUE union coverage & TRUE non-additive DUC(S)
        # for pool <= 12 (provably matches exhaustive oracle on every tie-breaker!).
        if len(pool_idxs) <= 12:
            best_obj: Optional[Tuple[int, int, float, int, Tuple[str, ...]]] = None
            best_subset: List[int] = []
            timed_out = False
            n_pool = len(pool_idxs)
            suffix_w = [0] * (n_pool + 1)
            for k in range(n_pool - 1, -1, -1):
                suffix_w[k] = suffix_w[k + 1] + candidates[pool_idxs[k]].weight

            def _dfs(pos: int, cur_w: int, chosen: List[int]) -> None:
                nonlocal best_obj, best_subset, states_explored, timed_out
                if timed_out:
                    return
                states_explored += 1
                if states_explored > MAX_SEARCH_STATES or (time.perf_counter() - started) > MAX_PLANNER_SECONDS:
                    timed_out = True
                    return
                if best_obj is not None and len(chosen) > best_obj[0]:
                    return
                if cur_w >= remaining_needed:
                    full_idxs = mandatory_blocker_idxs + chosen
                    cov_reqs = {rid for idx in full_idxs for rid in candidates[idx].covered_req_ids}
                    blks = len(cov_reqs.intersection(blocker_set))
                    sum_rrpa = round(sum(candidates[idx].rrpa for idx in full_idxs), 4)
                    duc_val = _true_union_duc(cov_reqs)
                    qids = tuple(sorted(candidates[idx].question_id for idx in full_idxs))
                    obj = (len(chosen), -blks, -sum_rrpa, -duc_val, qids)
                    if best_obj is None or obj < best_obj:
                        best_obj = obj
                        best_subset = list(chosen)
                    return
                if pos >= n_pool or cur_w + suffix_w[pos] < remaining_needed:
                    return
                # Branch 1: include pool_idxs[pos]
                chosen.append(pool_idxs[pos])
                _dfs(pos + 1, cur_w + candidates[pool_idxs[pos]].weight, chosen)
                chosen.pop()
                # Branch 2: skip pool_idxs[pos]
                _dfs(pos + 1, cur_w, chosen)

            _dfs(0, 0, [])
            if not timed_out and best_obj is not None:
                chosen_extra_idxs = best_subset
                strategy = "exact" if mode == "minimum_questions" else "bounded_exact"
                optimal = (mode == "minimum_questions")
            else:
                chosen_extra_idxs = _greedy_select(candidates, pool_idxs, remaining_needed)
                strategy = "greedy_heuristic"
                optimal = False
        elif len(pool_idxs) <= MAX_EXACT_CANDIDATES and remaining_needed <= 250:
            # Disjoint single-req exact DP for minimum count (tie-break DUC is approximate on multi-prereq graphs)
            best_key = Tuple[int, int, float, int, Tuple[str, ...]]
            dp: Dict[int, Tuple[best_key, Tuple[int, ...]]] = {
                0: ((0, 0, 0.0, 0, ()), ())
            }
            timed_out = False
            for idx in pool_idxs:
                if time.perf_counter() - started > MAX_PLANNER_SECONDS or states_explored > MAX_SEARCH_STATES:
                    timed_out = True
                    break
                c = candidates[idx]
                snapshot = list(dp.items())
                for cur_w, (key, idxs_t) in snapshot:
                    states_explored += 1
                    nw = min(remaining_needed, cur_w + c.weight)
                    new_key = (
                        key[0] + 1,
                        key[1] - len(c.clears_blockers),
                        round(key[2] - c.rrpa, 4),
                        key[3] - c.duc,
                        tuple(sorted((*key[4], c.question_id))),
                    )
                    prev = dp.get(nw)
                    if prev is None or new_key < prev[0]:
                        dp[nw] = (new_key, idxs_t + (idx,))
            if not timed_out and remaining_needed in dp:
                chosen_extra_idxs = list(dp[remaining_needed][1])
                strategy = "bounded_exact"
                optimal = (mode == "minimum_questions")
            else:
                chosen_extra_idxs = _greedy_select(candidates, pool_idxs, remaining_needed)
                strategy = "greedy_heuristic"
                optimal = False
        else:
            chosen_extra_idxs = _greedy_select(candidates, pool_idxs, remaining_needed)
            strategy = "greedy_heuristic"
            optimal = False
            states_explored = len(pool_idxs)

    # Order steps cleanly: mandatory blockers first (when blocker_first), then highest weight/RRPA
    chosen_idxs = list(mandatory_blocker_idxs) + sorted(
        chosen_extra_idxs,
        key=lambda i: (
            -len(candidates[i].clears_blockers),
            -candidates[i].weight,
            -candidates[i].rrpa,
            candidates[i].question_id,
        ),
    )

    steps: List[PlannedQuestionStep] = []
    cum_w = conf_w
    addressed_blockers: Set[str] = set()
    for order, idx in enumerate(chosen_idxs, start=1):
        c = candidates[idx]
        cum_w += c.weight
        addressed_blockers.update(c.clears_blockers)
        c_exact, c_round = _exact_prs(cum_w, total_w)
        steps.append(
            PlannedQuestionStep(
                order=order,
                questionId=c.question_id,
                question=c.question,
                coveredRequirementIds=list(c.covered_req_ids),
                addedWeight=c.weight,
                clearsBlockerIds=list(c.clears_blockers),
                cumulativeConfirmedWeight=cum_w,
                cumulativePrsExact=c_exact or 0.0,
                cumulativePrsRounded=c_round or 0,
                rrpaScore100=c.rrpa,
            )
        )

    planned_add_w = cum_w - conf_w
    proj_exact, proj_round = _exact_prs(cum_w, total_w)
    rem_blockers = sorted(blocker_set - addressed_blockers)
    elapsed_ms = (time.perf_counter() - started) * 1000.0

    label_prefix = (
        "Exact minimum-question plan"
        if (strategy == "exact" and mode == "minimum_questions")
        else (
            "Exact blocker-first plan"
            if (strategy == "exact" and mode == "blocker_first")
            else "Suggested heuristic plan (optimality not guaranteed)"
        )
    )
    explanation = (
        f"{label_prefix}: {len(steps)} distinct question(s) covering +{planned_add_w} weight "
        f"({conf_w}/{total_w} = {cur_exact:.1f}% → {cum_w}/{total_w} = {proj_exact:.1f}%). "
        "Results depend on receiving sufficiently specific, reviewed client answers."
    )
    if rem_blockers:
        explanation += f" Note: {len(rem_blockers)} critical blocker(s) ({', '.join(rem_blockers)}) remain outside this plan."

    return ClarificationPlanResult(
        baseRevisionId=base_rev,
        isStaleRevision=is_stale,
        targetPrs=target_prs,
        mode=mode,
        strategy=strategy,
        isOptimalGuaranteed=optimal,
        currentConfirmedWeight=conf_w,
        totalActiveWeight=total_w,
        currentPrsExact=cur_exact,
        requiredConfirmedWeight=req_target_c,
        requiredAdditionalWeight=needed_add_w,
        plannedAddedWeight=planned_add_w,
        projectedConfirmedWeight=cum_w,
        projectedPrsExact=proj_exact,
        projectedPrsRounded=proj_round,
        distinctQuestionCount=len(steps),
        targetReachable=(planned_add_w >= needed_add_w),
        maxPossibleFixedScopePrs=100.0,
        maxReachableWithQuestionsPrs=max_reach_prs,
        blockersAddressedIds=sorted(addressed_blockers),
        remainingBlockerIds=rem_blockers,
        targetReachedWithBlockersRemaining=(planned_add_w >= needed_add_w and bool(rem_blockers)),
        steps=steps,
        searchStatesExplored=states_explored,
        executionTimeMs=round(elapsed_ms, 3),
        explanation=explanation,
        warnings=warnings,
    )


def _greedy_select(
    candidates: Sequence[_PlannerCandidate],
    pool_idxs: Sequence[int],
    remaining_needed: int,
) -> List[int]:
    chosen: List[int] = []
    acc = 0
    for idx in sorted(
        pool_idxs,
        key=lambda i: (
            -candidates[i].weight,
            -len(candidates[i].clears_blockers),
            -candidates[i].rrpa,
            -candidates[i].duc,
            candidates[i].question_id,
        ),
    ):
        chosen.append(idx)
        acc += candidates[idx].weight
        if acc >= remaining_needed:
            break
    return chosen


def compare_scenarios(
    analysis: AnalysisResult,
    scenario_inputs: Sequence[SimulationScenarioInput],
) -> ScenarioComparisonResult:
    """Compare up to 3 hypothetical scenarios deterministically (zero AI calls)."""
    cur_rev = analysis.scopeRevisionId or "rev-1"
    warnings: List[str] = []
    revisions: Set[str] = set()
    out_scenarios: List[SimulationScenario] = []

    for sc in scenario_inputs[:3]:
        revisions.add(sc.baseRevisionId)
        stale = sc.baseRevisionId != cur_rev
        if stale:
            warnings.append(
                f"Scenario '{sc.name}' was created on revision '{sc.baseRevisionId}' (current: '{cur_rev}') and is marked stale."
            )
        sim = simulate_what_if(
            analysis,
            resolved_requirement_ids=sc.selectedRequirementIds,
            proposed_recommendations=sc.proposedRecommendations,
            expected_revision_id=sc.baseRevisionId,
        )
        out_scenarios.append(
            SimulationScenario(
                id=sc.id,
                name=sc.name,
                baseRevisionId=sc.baseRevisionId,
                isStale=stale,
                selectedRequirementIds=sim.selectedRequirementIds,
                selectedRecommendationIds=sim.selectedRecommendationIds,
                assumptions=sim.assumptions,
                baselinePrsExact=sim.baselinePrsExact,
                projectedPrsExact=sim.projectedPrsExact,
                prsDeltaPoints=sim.prsDeltaPoints,
                resolvedBlockerIds=sim.dependencyImpact.resolvedBlockerIds,
                remainingBlockerIds=sim.dependencyImpact.remainingBlockerIds,
                newlyUnblockedIds=sim.dependencyImpact.newlyUnblockedIds,
                dependencyUnlockCount=sim.dependencyImpact.dependencyUnlockCount,
                planningStrategy=sc.planningStrategy,
                warnings=sim.warnings,
            )
        )

    mixed = len(revisions) > 1 or any(s.isStale for s in out_scenarios)
    if len(revisions) > 1:
        warnings.append(
            "Scenarios span different project revisions; re-run them against the current revision before comparing directly."
        )

    return ScenarioComparisonResult(
        currentRevisionId=cur_rev,
        hasMixedOrStaleRevisions=mixed,
        scenarios=out_scenarios,
        warnings=warnings,
    )

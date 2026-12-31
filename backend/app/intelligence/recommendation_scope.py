"""Deterministic BriefReady Recommend scope preview, application, withdrawal & simulation.

Also exposes reusable pure simulation helpers for Stage 6D.3 (What-If Lab) and
revision snapshots for Stage 6D.4 (ScopeGuard).

Guarantees:
- ZERO external AI calls for preview, approve, or withdraw.
- Accepting a recommendation does NOT mutate canonical scope or PRS.
- Approving creates a new projectRevisionId, preserves ALL existing requirement IDs
  and weights, and uses frozen Slide 6 PRS (s_i in {1, 0}) and RRPA (0.4C + 0.35D + 0.25R).
- Approved additions NEVER carry original client quotes or VoiceTrace audio evidence.
"""

import copy
import uuid
from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple

from app.intelligence.engine import ResolveEngine
from app.intelligence.recommendations import _EXCLUSION_PATTERNS
from app.schemas.contract import (
    AnalysisResult,
    BriefListItem,
    Dependency,
    Requirement,
)
from app.schemas.recommendations import (
    DecisionHistoryEntry,
    QualitativeTier,
    RecommendationItem,
    ScopeImpactSummary,
)


def _max_tier(tiers: List[QualitativeTier]) -> QualitativeTier:
    order = {"unknown": 0, "low": 1, "medium": 2, "high": 3}
    if not tiers:
        return "unknown"
    return max(tiers, key=lambda t: order.get(t, 0))


def _next_added_id(existing: List[Requirement]) -> str:
    nums: List[int] = []
    for r in existing:
        if r.id.startswith("R-ADD-"):
            tail = r.id[6:]
            if tail.isdigit():
                nums.append(int(tail))
    return f"R-ADD-{(max(nums) + 1) if nums else 1:02d}"


def build_requirement_from_recommendation(
    rec: RecommendationItem,
    new_id: str,
    mark_confirmed: bool,
) -> Requirement:
    """Convert an approved recommendation into a canonical Requirement with strict provenance."""
    # Unresolved details stay `unclear` unless reviewer explicitly confirms sufficient detail
    status = "confirmed" if mark_confirmed else "unclear"
    return Requirement(
        id=new_id,
        title=rec.title,
        category=rec.category,
        status=status,  # type: ignore[arg-type]
        description=rec.description,
        evidence=[],  # NEVER fabricate original client source quotes!
        audioEvidence=[],  # NEVER attach VoiceTrace audio evidence to an AI recommendation!
        clarificationAnswer=None,
        explanation=(
            f"Approved scope addition ({rec.origin}, {rec.id}). "
            + (
                "Marked sufficiently detailed and authorized locally by reviewer (not authenticated client sign-off)."
                if mark_confirmed
                else "Added as unclear pending client confirmation of exact acceptance criteria."
            )
        ),
        ambiguityFlags=[] if mark_confirmed else ["pending client confirmation"],
        relatedQuestionId=None,
        origin="user_edit",
        excludedFromScore=False,
        importanceWeight=rec.proposedWeight,
        weightReason=f"Proposed recommendation weight ({rec.proposedWeight}/5); preserved unchanged during clarification.",
        priorityRank=1,
        priorityTier="medium",
        rrpaScorePlaceholder=None,
        isCriticalBlocker=False,
        missingRuleSource=None,
    )


def _compute_prs_numbers(requirements: List[Requirement]) -> Tuple[Optional[int], int, int]:
    """Exact Slide 6 PRS: 100 * SUM(w_i * s_i) / SUM(w_i), s_i = 1 if confirmed else 0."""
    relevant = [r for r in requirements if not r.excludedFromScore]
    total_w = sum(r.importanceWeight for r in relevant)
    if total_w == 0:
        return None, 0, 0
    conf_w = sum(r.importanceWeight for r in relevant if r.status == "confirmed")
    return round(100.0 * conf_w / total_w), total_w, conf_w


def simulate_scope_addition(
    analysis: AnalysisResult,
    recommendations: List[RecommendationItem],
    mark_confirmed_ids: Optional[set[str]] = None,
    current_revision_id: str = "rev-1",
) -> Tuple[AnalysisResult, ScopeImpactSummary]:
    """Pure deep-copy simulation (ZERO mutation, ZERO AI calls). Reusable for What-If Lab."""
    confirmed_set = mark_confirmed_ids or set()
    cloned = analysis.model_copy(deep=True)
    cur_prs, cur_total_w, cur_conf_w = _compute_prs_numbers(cloned.requirements)

    added_reqs: List[Requirement] = []
    added_deps: List[Dependency] = []
    existing_ids = {r.id for r in cloned.requirements}
    all_reqs = list(cloned.requirements)
    for rec in recommendations:
        new_id = _next_added_id(all_reqs)
        req = build_requirement_from_recommendation(
            rec, new_id, mark_confirmed=(rec.id in confirmed_set)
        )
        all_reqs.append(req)
        added_reqs.append(req)
        existing_ids.add(new_id)

        for d_idx, pdep in enumerate(rec.proposedDependencies, start=1):
            if pdep.sourceId in existing_ids and pdep.sourceId != new_id:
                added_deps.append(
                    Dependency(
                        id=f"DEP-ADD-{new_id}-{d_idx}",
                        sourceId=pdep.sourceId,
                        targetId=new_id,
                        type=pdep.type,
                        label=pdep.label,
                        reason=f"Proposed dependency from approved recommendation {rec.id}.",
                        provenance="inferred_candidate",
                        isCritical=False,
                        isAuthoritative=False,
                    )
                )

    # Preserve ALL existing requirement IDs & weights; run Resolve engine deterministically without adding new gaps
    existing_deps = list(cloned.dependencies) + added_deps
    resolve_out = ResolveEngine().run(
        raw_text=cloned.projectRequest.rawText,
        project_domain=cloned.projectRequest.projectDomain,
        requirements=all_reqs,
        candidate_dependencies=existing_deps,
        existing_questions=list(cloned.questions),
        add_domain_gaps=False,
        preserve_existing_weights=True,
    )

    proj_prs, proj_total_w, proj_conf_w = _compute_prs_numbers(resolve_out.requirements)
    delta = (
        round((100.0 * proj_conf_w / proj_total_w) - (100.0 * cur_conf_w / cur_total_w), 2)
        if (cur_total_w > 0 and proj_total_w > 0)
        else None
    )
    added_q_count = max(0, len(resolve_out.questions) - len(cloned.questions))

    # Update brief with approved additions (separate provenance label) while keeping exclusions untouched
    cloned.requirements = resolve_out.requirements
    cloned.dependencies = resolve_out.dependencies
    cloned.dependencyAnalysis = resolve_out.dependency_analysis
    cloned.questions = resolve_out.questions
    cloned.readiness = resolve_out.readiness

    summary = ScopeImpactSummary(
        isSimulation=True,
        currentRevisionId=current_revision_id,
        proposedCount=len(recommendations),
        currentPrs=cur_prs,
        projectedPrs=proj_prs,
        prsDelta=delta,
        currentTotalWeight=cur_total_w,
        projectedTotalWeight=proj_total_w,
        currentConfirmedWeight=cur_conf_w,
        projectedConfirmedWeight=proj_conf_w,
        addedDependenciesCount=len(added_deps),
        potentialBlockerIds=[
            rid for rid in resolve_out.readiness.criticalBlockerIds
            if rid not in analysis.readiness.criticalBlockerIds
        ],
        additionalQuestionCount=added_q_count,
        budgetImpactSummary=_max_tier([r.budgetImpact for r in recommendations]),
        timelineImpactSummary=_max_tier([r.timelineImpact for r in recommendations]),
        explanation=(
            f"Adding {len(recommendations)} requirement(s) changes total weight from "
            f"{cur_total_w} to {proj_total_w} and PRS from {cur_prs}% to {proj_prs}%. "
            "Adding unresolved scope legitimately lowers PRS until confirmed."
            if delta is not None and delta < 0
            else (
                f"Adding {len(recommendations)} requirement(s) changes total weight from "
                f"{cur_total_w} to {proj_total_w} and PRS from {cur_prs}% to {proj_prs}%."
            )
        ),
    )
    return cloned, summary


def withdraw_approved_additions(
    analysis: AnalysisResult,
    req_ids_to_remove: set[str],
) -> AnalysisResult:
    """Remove previously approved additions deterministically without touching original requirements."""
    cloned = analysis.model_copy(deep=True)
    # Never delete non-addition original client requirements!
    safe_remove = {rid for rid in req_ids_to_remove if rid.startswith("R-ADD-")}
    remaining_reqs = [r for r in cloned.requirements if r.id not in safe_remove]
    remaining_deps = [
        d for d in cloned.dependencies
        if d.sourceId not in safe_remove and d.targetId not in safe_remove
    ]
    remaining_qs = [q for q in cloned.questions if q.requirementId not in safe_remove]

    resolve_out = ResolveEngine().run(
        raw_text=cloned.projectRequest.rawText,
        project_domain=cloned.projectRequest.projectDomain,
        requirements=remaining_reqs,
        candidate_dependencies=remaining_deps,
        existing_questions=remaining_qs,
        add_domain_gaps=False,
        preserve_existing_weights=True,
    )
    cloned.requirements = resolve_out.requirements
    cloned.dependencies = resolve_out.dependencies
    cloned.dependencyAnalysis = resolve_out.dependency_analysis
    cloned.questions = resolve_out.questions
    cloned.readiness = resolve_out.readiness
    return cloned


def make_new_revision_id() -> str:
    return f"rev-{uuid.uuid4().hex[:8]}"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

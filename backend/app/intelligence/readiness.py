"""Weighted Project Readiness Score — exact Round 1 proposal formula.

From docs/BuildWithBold.pdf Slide 6:
    Readiness (%) = 100 * SUM(w_i * s_i) / SUM(w_i)
where:
    w_i = requirement importance weight (1..5)
    s_i = 1.0 if confirmed, 0.0 otherwise (unclear or missing)

Critical unresolved blockers cap the qualitative assessment (never "Ready for review")
without silently modifying the numeric readiness score.
"""

from typing import Dict, List, Sequence

from app.schemas.contract import (
    CategoryBreakdownItem,
    CategoryReadinessScore,
    ReadinessCounts,
    ReadinessResult,
    Requirement,
    RequirementCategory,
)

# Provisional readiness assessment thresholds (configurable constants)
THRESHOLD_NOT_READY_MAX = 39.9999
THRESHOLD_NEEDS_CLARIFICATION_MAX = 69.9999
THRESHOLD_NEARLY_READY_MAX = 89.9999


def calculate_readiness(
    *,
    relevant_requirements: Sequence[Requirement],
    weights_by_id: Dict[str, int],
    critical_blocker_ids: Sequence[str],
    excluded_count: int = 0,
) -> ReadinessResult:
    reqs = list(relevant_requirements)
    blocker_list = sorted(set(critical_blocker_ids))

    confirmed_count = sum(1 for r in reqs if r.status == "confirmed")
    unclear_count = sum(1 for r in reqs if r.status == "unclear")
    missing_count = sum(1 for r in reqs if r.status == "missing")

    total_weight = sum(weights_by_id.get(r.id, 3) for r in reqs)
    weighted_confirmed = sum(
        weights_by_id.get(r.id, 3) for r in reqs if r.status == "confirmed"
    )
    weighted_unclear = sum(
        weights_by_id.get(r.id, 3) for r in reqs if r.status == "unclear"
    )
    weighted_missing = sum(
        weights_by_id.get(r.id, 3) for r in reqs if r.status == "missing"
    )

    cat_map: Dict[RequirementCategory, CategoryBreakdownItem] = {}
    cat_weight_tot: Dict[RequirementCategory, int] = {}
    cat_weight_conf: Dict[RequirementCategory, int] = {}

    for r in reqs:
        w = weights_by_id.get(r.id, 3)
        entry = cat_map.get(r.category)
        if entry is None:
            entry = CategoryBreakdownItem(category=r.category, confirmed=0, unclear=0, missing=0)
            cat_map[r.category] = entry
            cat_weight_tot[r.category] = 0
            cat_weight_conf[r.category] = 0
        cat_weight_tot[r.category] += w
        if r.status == "confirmed":
            entry.confirmed += 1
            cat_weight_conf[r.category] += w
        elif r.status == "unclear":
            entry.unclear += 1
        else:
            entry.missing += 1

    category_scores: List[CategoryReadinessScore] = []
    for cat in sorted(cat_map.keys()):
        tot_w = cat_weight_tot[cat]
        conf_w = cat_weight_conf[cat]
        score_val = round(100.0 * conf_w / tot_w, 1) if tot_w > 0 else 0.0
        category_scores.append(
            CategoryReadinessScore(
                category=cat,
                score=score_val,
                weightedConfirmed=conf_w,
                totalWeight=tot_w,
                confirmed=cat_map[cat].confirmed,
                unclear=cat_map[cat].unclear,
                missing=cat_map[cat].missing,
            )
        )

    formula_note = (
        "Proposal formula (BuildWithBold.pdf Slide 6): Readiness (%) = 100 × SUM(w_i × s_i) / SUM(w_i), "
        "with w_i ∈ [1..5] and s_i = 1.0 for Confirmed, 0.0 for Unclear or Missing. "
        "Optional, irrelevant, and duplicate items are excluded."
    )
    if excluded_count > 0:
        formula_note += f" Excluded {excluded_count} optional/duplicate item(s) from denominator."

    disclaimer = (
        "Readiness reflects weighted requirement clarity inside the submitted scope only. "
        "It is not AI confidence, a probability of delivery success, or an industry benchmark."
    )

    if len(reqs) == 0 or total_weight == 0:
        return ReadinessResult(
            score=None,
            maxScore=100,
            status="insufficient_data",
            isProvisional=True,
            assessment="Insufficient analysable information",
            assessmentNote=(
                "No relevant non-optional requirements were available to compute a weighted readiness score."
            ),
            readyAllowed=False,
            formulaId="proposal_prs_v1",
            formulaNote=formula_note,
            totalWeight=0,
            weightedConfirmed=0,
            weightedUnclear=0,
            weightedMissing=0,
            criticalBlockerCount=len(blocker_list),
            counts=ReadinessCounts(confirmed=0, unclear=0, missing=0, total=0),
            criticalBlockerIds=blocker_list,
            categoryBreakdown=[],
            categoryScores=[],
            disclaimer=disclaimer,
        )

    raw_score = 100.0 * weighted_confirmed / total_weight
    rounded_score = int(round(raw_score))

    if raw_score <= THRESHOLD_NOT_READY_MAX:
        threshold_label = "Not ready"
    elif raw_score <= THRESHOLD_NEEDS_CLARIFICATION_MAX:
        threshold_label = "Needs clarification"
    elif raw_score <= THRESHOLD_NEARLY_READY_MAX:
        threshold_label = "Nearly ready"
    else:
        threshold_label = "Ready for review"

    if len(blocker_list) > 0:
        assessment = "Blocked by critical requirement(s)"
        ready_allowed = False
        assessment_note = (
            f"Numeric score is {rounded_score}% (band: {threshold_label}), but "
            f"{len(blocker_list)} critical unresolved blocker(s) ({', '.join(blocker_list)}) "
            "prevent labelling this project Ready for review."
        )
    else:
        assessment = threshold_label
        ready_allowed = raw_score > THRESHOLD_NEARLY_READY_MAX
        assessment_note = (
            f"{weighted_confirmed} of {total_weight} importance weight points are confirmed "
            f"({weighted_unclear} unclear, {weighted_missing} missing; both scored s_i = 0 under the proposal formula)."
        )

    return ReadinessResult(
        score=rounded_score,
        maxScore=100,
        status="ready",
        isProvisional=False,
        assessment=assessment,
        assessmentNote=assessment_note,
        readyAllowed=ready_allowed,
        formulaId="proposal_prs_v1",
        formulaNote=formula_note,
        totalWeight=total_weight,
        weightedConfirmed=weighted_confirmed,
        weightedUnclear=weighted_unclear,
        weightedMissing=weighted_missing,
        criticalBlockerCount=len(blocker_list),
        counts=ReadinessCounts(
            confirmed=confirmed_count,
            unclear=unclear_count,
            missing=missing_count,
            total=len(reqs),
        ),
        criticalBlockerIds=blocker_list,
        categoryBreakdown=list(cat_map.values()),
        categoryScores=category_scores,
        disclaimer=disclaimer,
    )

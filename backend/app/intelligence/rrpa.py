"""RRPA — Requirement Resolution Priority Algorithm (exact Round 1 formula).

From docs/BuildWithBold.pdf Slide 6:
    P = 0.4C + 0.35D + 0.25R
where each factor C, D, R is normalised to [0, 1]:
    C = Criticality = importance_weight / 5.0
    D = Dependency impact = unique_downstream / max(1, total_relevant - 1)
    R = Rework risk = clamp(0.60 * U + 0.25 * category_rework_factor + 0.15 * T, 0, 1)
        (U = 1.0 missing, 0.5 unclear, 0.0 confirmed; R = 0.0 for confirmed items)
        (T = explicit time sensitivity; neutral 0.5 when deadline is unknown)

UI displays score100 = round(100 * P, 1), while comparisons and sorting ALWAYS
use unrounded P. This is a transparent project-specific heuristic, not a
scientifically validated predictive model.
"""

import re
from dataclasses import dataclass
from datetime import date, datetime
from typing import Dict, List, Literal, Optional, Sequence, Tuple

from app.schemas.contract import PriorityTier, Requirement, RequirementCategory, RRPABreakdown

DeadlineState = Literal["explicit_urgent", "explicit_near", "explicit_later", "vague_relative", "unknown"]

_CATEGORY_REWORK_FACTOR: Dict[RequirementCategory, float] = {
    "commercial": 1.0,
    "operations": 1.0,
    "technical": 1.0,
    "constraint": 0.95,
    "timeline": 0.90,
    "deliverable": 0.85,
    "feature": 0.85,
    "responsibility": 0.75,
    "design": 0.65,
}

_ISO_DATE_RE = re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b")
_MONTH_MAP = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6,
    "jul": 7, "july": 7, "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
}
_NAMED_DATE_RE = re.compile(
    r"\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:,?\s+(\d{4}))?\b|"
    r"\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:,?\s+(\d{4}))?\b",
    re.I,
)


@dataclass(frozen=True)
class TimeSensitivityAssessment:
    factor: float  # [0, 1]
    state: DeadlineState
    note: str


def assess_time_sensitivity(raw_text: str, reference_date: Optional[date] = None) -> TimeSensitivityAssessment:
    """Derive deterministic time-sensitivity T without fabricating deadlines."""
    ref = reference_date or datetime.utcnow().date()
    lower = raw_text.lower()

    parsed_dates: List[date] = []
    for m in _ISO_DATE_RE.finditer(raw_text):
        try:
            parsed_dates.append(date(int(m.group(1)), int(m.group(2)), int(m.group(3))))
        except ValueError:
            pass

    for m in _NAMED_DATE_RE.finditer(raw_text):
        try:
            if m.group(1):
                day = int(m.group(1))
                month = _MONTH_MAP[m.group(2).lower()]
                year = int(m.group(3)) if m.group(3) else ref.year
            else:
                month = _MONTH_MAP[m.group(4).lower()]
                day = int(m.group(5))
                year = int(m.group(6)) if m.group(6) else ref.year
            candidate = date(year, month, day)
            if not m.group(3) and not m.group(6) and candidate < ref:
                candidate = date(ref.year + 1, month, day)
            parsed_dates.append(candidate)
        except (ValueError, KeyError):
            pass

    if parsed_dates:
        earliest = min(parsed_dates)
        days_away = (earliest - ref).days
        if days_away <= 14:
            return TimeSensitivityAssessment(
                factor=1.0,
                state="explicit_urgent",
                note=f"Explicit date {earliest.isoformat()} is within 14 days (T = 1.0).",
            )
        if days_away <= 35:
            return TimeSensitivityAssessment(
                factor=0.75,
                state="explicit_near",
                note=f"Explicit date {earliest.isoformat()} is 15–35 days out (T = 0.75).",
            )
        return TimeSensitivityAssessment(
            factor=0.4,
            state="explicit_later",
            note=f"Explicit date {earliest.isoformat()} is >35 days out (T = 0.4).",
        )

    if any(kw in lower for kw in ("asap", "urgent", "immediately", "this week", "விரைவில்")):
        return TimeSensitivityAssessment(
            factor=0.85,
            state="vague_relative",
            note="Client signalled urgency (e.g., ASAP/soon) without a fixed calendar date (T = 0.85).",
        )
    if any(kw in lower for kw in ("few weeks", "next month", "next week", "soon")):
        return TimeSensitivityAssessment(
            factor=0.7,
            state="vague_relative",
            note="Relative timing wording without a confirmed calendar date (T = 0.7).",
        )

    return TimeSensitivityAssessment(
        factor=0.5,
        state="unknown",
        note="No deadline information supplied; neutral default T = 0.5 applied (no urgency fabricated).",
    )


def priority_tier_from_score100(score_100: float) -> PriorityTier:
    if score_100 >= 75.0:
        return "critical"
    if score_100 >= 50.0:
        return "high"
    if score_100 >= 25.0:
        return "medium"
    return "low"


def compute_rrpa_for_requirements(
    *,
    requirements: Sequence[Requirement],
    weights_by_id: Dict[str, int],
    transitive_downstream: Dict[str, int],
    critical_blocker_ids: Sequence[str],
    raw_text: str,
    reference_date: Optional[date] = None,
) -> Tuple[Dict[str, RRPABreakdown], List[str]]:
    """Compute Slide-6 RRPA P = 0.4C + 0.35D + 0.25R and deterministic rank order.

    Returns (breakdown_by_id, ordered_unresolved_ids).
    Confirmed requirements receive P = 0.0 (not prioritised for clarification).
    """
    reqs = list(requirements)
    denom = max(1, len(reqs) - 1)
    blocker_set = set(critical_blocker_ids)
    time_info = assess_time_sensitivity(raw_text, reference_date=reference_date)

    breakdowns: Dict[str, RRPABreakdown] = {}
    sortable_unresolved: List[Tuple[int, float, int, int, str]] = []

    for req in reqs:
        weight = weights_by_id.get(req.id, 3)
        down_count = transitive_downstream.get(req.id, 0)
        is_blocker = req.id in blocker_set

        c_factor = weight / 5.0
        d_factor = min(1.0, down_count / denom)

        if req.status == "confirmed":
            u_factor = 0.0
            r_factor = 0.0
            p_raw = 0.0
            explanation = (
                f"Confirmed requirement (weight {weight}/5); no clarification priority needed "
                f"(P = 0.000). Downstream items: {down_count}."
            )
            tier: PriorityTier = "low"
        else:
            u_factor = 1.0 if req.status == "missing" else 0.5
            cat_rework = _CATEGORY_REWORK_FACTOR.get(req.category, 0.8)
            r_factor = min(1.0, max(0.0, 0.60 * u_factor + 0.25 * cat_rework + 0.15 * time_info.factor))
            p_raw = 0.40 * c_factor + 0.35 * d_factor + 0.25 * r_factor
            score_100 = 100.0 * p_raw
            tier = "critical" if is_blocker else priority_tier_from_score100(score_100)
            explanation = (
                f"P = 0.4({c_factor:.2f}) + 0.35({d_factor:.2f}) + 0.25({r_factor:.2f}) = "
                f"{p_raw:.3f} ({score_100:.1f}/100). "
                f"Weight {weight}/5, {down_count} unique downstream item(s), "
                f"{req.status} status. {time_info.note}"
            )
            if is_blocker:
                explanation = "Critical unresolved blocker (precedence enforced). " + explanation

            # Sort key: blockers first, unrounded P desc, downstream desc, weight desc, ID asc
            sortable_unresolved.append((
                0 if is_blocker else 1,
                -p_raw,
                -down_count,
                -weight,
                req.id,
            ))

        breakdowns[req.id] = RRPABreakdown(
            formulaId="proposal_rrpa_v1",
            rawScore=round(p_raw, 6),
            score100=round(100.0 * p_raw, 1),
            tier=tier,
            criticality=round(c_factor, 4),
            dependencyImpact=round(d_factor, 4),
            reworkRisk=round(r_factor, 4),
            uncertaintyFactor=round(u_factor, 4),
            timeSensitivity=round(time_info.factor, 4),
            deadlineState=time_info.state,
            weightedCriticality=round(0.40 * c_factor, 4),
            weightedDependency=round(0.35 * d_factor, 4),
            weightedRework=round(0.25 * r_factor, 4),
            explanation=explanation,
        )

    sortable_unresolved.sort()
    ordered_unresolved_ids = [item[4] for item in sortable_unresolved]
    return breakdowns, ordered_unresolved_ids

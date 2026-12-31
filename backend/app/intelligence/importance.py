"""Deterministic requirement importance weighting (1 to 5) with explanations."""

from dataclasses import dataclass

from app.intelligence.domain_rules import infer_topic_key
from app.schemas.contract import RequirementCategory


@dataclass(frozen=True)
class ImportanceAssessment:
    weight: int  # 1..5
    reason: str


# Baseline deterministic weights by category (maintained centrally & testable)
CATEGORY_BASE_WEIGHTS: dict[RequirementCategory, tuple[int, str]] = {
    "commercial": (4, "Commercial rules govern pricing, payments, or budget boundaries."),
    "operations": (4, "Operational rules govern capacity, fulfilment, or daily staff workflows."),
    "technical": (4, "Technical decisions shape architecture, storage, and integrations."),
    "deliverable": (4, "Major user-facing deliverable defining core project scope."),
    "feature": (3, "Standard functional requirement affecting product capability."),
    "timeline": (4, "Timeline milestones govern release phasing and sprint commitments."),
    "constraint": (3, "Constraint affecting compliance, safety, or target operating limits."),
    "responsibility": (3, "Ownership clarifies client vs. developer handover duties."),
    "design": (2, "Supporting visual preference with lower architectural blast radius."),
}

CRITICAL_TOPICS = {
    "payment",
    "fulfilment",
    "table_capacity",
    "roles_permissions",
    "inventory_schema",
    "locations",
    "mobile_platform",
}


def assess_importance(
    *,
    title: str,
    description: str,
    category: RequirementCategory,
    rule_weight: int | None = None,
    rule_reason: str | None = None,
    is_critical_gate: bool = False,
) -> ImportanceAssessment:
    """Assign an explainable deterministic weight between 1 and 5.

    Never delegates authoritative weight assignment to an external LLM.
    """
    if rule_weight is not None:
        clamped = max(1, min(5, int(rule_weight)))
        return ImportanceAssessment(
            weight=clamped,
            reason=rule_reason or "Assigned by domain-aware requirement rule.",
        )

    topic = infer_topic_key(f"{title} {description}", category=category)
    if is_critical_gate or topic in CRITICAL_TOPICS:
        return ImportanceAssessment(
            weight=5,
            reason=f"Critical project decision ({(topic or category).replace('_', ' ')}) with broad architectural or scope impact.",
        )

    combined = f"{title} {description}".lower()
    if category == "design" and any(kw in combined for kw in ("instagram link", "social link", "icon", "favicon", "font")):
        return ImportanceAssessment(
            weight=1,
            reason="Minor preference or low-impact visual detail.",
        )
    if category == "feature" and any(kw in combined for kw in ("link to instagram", "social link", "external link")):
        return ImportanceAssessment(
            weight=1,
            reason="Low-impact supporting link with minimal rework risk.",
        )
    if category == "constraint" and any(kw in combined for kw in ("allergen", "food safety", "compliance", "privacy", "gdpr", "pci")):
        return ImportanceAssessment(
            weight=4,
            reason="Compliance or safety constraint requiring upfront data fields.",
        )

    base_w, base_reason = CATEGORY_BASE_WEIGHTS.get(category, (3, "Standard project requirement."))
    return ImportanceAssessment(weight=base_w, reason=base_reason)

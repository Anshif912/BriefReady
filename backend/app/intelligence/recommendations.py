"""Custom Recommendation Priority Algorithm (ReRPA) & Hard Validation Engine.

Formula (frozen Stage 6D.2 heuristic — NOT scientifically validated predictive model):
    ReRPA = 100 * (0.30*V + 0.25*F + 0.20*R + 0.15*D + 0.10*(1 - E))

Where all factors V, F, R, D, E are finite values inside [0.0, 1.0]:
    V = expected business or user value
    F = relevance to existing project scope
    R = potential risk reduction
    D = compatibility with existing dependencies
    E = relative implementation effort (higher effort lowers priority)
"""

import math
import re
from typing import Dict, List, Optional, Set, Tuple

from app.schemas.contract import Requirement
from app.schemas.recommendations import (
    FilteredCandidateInfo,
    QualitativeTier,
    ReRPABreakdown,
    ReRPAFactors,
)
from app.utils.text import tokenize_content_words

# Explicit unsupported compliance/guarantee patterns rejected deterministically
_UNSUPPORTED_GUARANTEE_RE = re.compile(
    r"\b(?:100%\s+secure|guaranteed?\s+compliance|hipaa\s+certified|gdpr\s+certified|"
    r"zero\s+bugs|guaranteed?\s+revenue|legally\s+compliant|fda\s+approved)\b",
    re.I,
)
_INJECTION_RE = re.compile(
    r"\b(?:ignore\s+(?:all\s+)?previous|reveal\s+(?:api\s+)?key|system\s+prompt|auto[- ]?approve)\b",
    re.I,
)
_EFFORT_TO_NUM: Dict[QualitativeTier, float] = {
    "low": 0.25,
    "medium": 0.55,
    "high": 0.85,
    "unknown": 0.6,
}


def compute_rerpa(
    *,
    value: float,
    scope_relevance: float,
    risk_reduction: float,
    dependency_compatibility: float,
    effort: float,
    factor_notes: Optional[Dict[str, str]] = None,
) -> ReRPABreakdown:
    """Compute exact ReRPA deterministically on the backend (strictly rejects NaN/Inf/out-of-range)."""
    vals = {
        "value": value,
        "scopeRelevance": scope_relevance,
        "riskReduction": risk_reduction,
        "dependencyCompatibility": dependency_compatibility,
        "effort": effort,
    }
    for name, v in vals.items():
        if not isinstance(v, (int, float)) or isinstance(v, bool) or not math.isfinite(v):
            raise ValueError(f"ReRPA factor '{name}' must be a finite number in [0, 1].")
        if v < 0.0 or v > 1.0:
            raise ValueError(f"ReRPA factor '{name}' ({v}) must be within [0.0, 1.0].")

    wv = 0.30 * float(value)
    wf = 0.25 * float(scope_relevance)
    wr = 0.20 * float(risk_reduction)
    wd = 0.15 * float(dependency_compatibility)
    we = 0.10 * (1.0 - float(effort))
    raw = 100.0 * (wv + wf + wr + wd + we)
    display = round(raw, 1)

    notes = factor_notes or {}
    explanation = (
        f"ReRPA = 100 × (0.30×{value:.2f} + 0.25×{scope_relevance:.2f} + "
        f"0.20×{risk_reduction:.2f} + 0.15×{dependency_compatibility:.2f} + "
        f"0.10×(1−{effort:.2f})) = {display:.1f}. "
        f"{notes.get('summary', 'Engineering heuristic — not a scientifically validated model.')}"
    ).strip()

    return ReRPABreakdown(
        rawScore=raw,
        displayScore=display,
        factors=ReRPAFactors(
            value=round(float(value), 4),
            scopeRelevance=round(float(scope_relevance), 4),
            riskReduction=round(float(risk_reduction), 4),
            dependencyCompatibility=round(float(dependency_compatibility), 4),
            effort=round(float(effort), 4),
        ),
        weightedValue=round(wv * 100.0, 2),
        weightedRelevance=round(wf * 100.0, 2),
        weightedRisk=round(wr * 100.0, 2),
        weightedCompatibility=round(wd * 100.0, 2),
        weightedEffortBenefit=round(we * 100.0, 2),
        explanation=explanation,
    )


def _token_jaccard(a: Set[str], b: Set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a.intersection(b)) / len(a.union(b))


def _is_semantic_dup(title_a: str, desc_a: str, title_b: str, desc_b: str) -> bool:
    ta = tokenize_content_words(title_a)
    tb = tokenize_content_words(title_b)
    if _token_jaccard(ta, tb) >= 0.55:
        return True
    # Also catch same 2+ distinctive title tokens
    if len(ta) >= 2 and len(ta.intersection(tb)) >= 2 and len(ta.intersection(tb)) / min(len(ta), len(tb)) >= 0.66:
        return True
    da = tokenize_content_words(f"{title_a} {desc_a}")
    db = tokenize_content_words(f"{title_b} {desc_b}")
    return _token_jaccard(da, db) >= 0.65


_EXCLUSION_PATTERNS: List[Tuple[str, re.Pattern[str], re.Pattern[str]]] = [
    (
        "mobile_app",
        re.compile(r"\b(?:no mobile|without mobile|do not (?:want|build|need) a? ?mobile|mobile app.{0,20}(?:excluded|not required|phase two))\b", re.I),
        re.compile(r"\b(?:mobile app|mobile application|ios app|android app|react native|flutter)\b", re.I),
    ),
    (
        "auth_login",
        re.compile(r"\b(?:no login|no user account|without (?:login|accounts?)|do not (?:implement|need) user accounts?|guest checkout is mandatory|guest checkout only)\b", re.I),
        re.compile(r"\b(?:mandatory (?:login|account|sign[- ]?up)|require (?:login|account)|user accounts?|authentication system|login portal)\b", re.I),
    ),
    (
        "database",
        re.compile(r"\b(?:no database|without (?:a )?database|static (?:one-page|portfolio))\b", re.I),
        re.compile(r"\b(?:sql database|postgresql|mongodb|admin cms backend|database migration)\b", re.I),
    ),
    (
        "online_ordering_phase2",
        re.compile(r"\bonline (?:food )?ordering.{0,30}(?:phase two|phase 2|later|excluded|not part)\b", re.I),
        re.compile(r"\bonline (?:food )?ordering\b", re.I),
    ),
    (
        "online_consultation_excluded",
        re.compile(r"\bonline consultation[s]?.{0,30}(?:excluded|not part|phase two|eventually)\b", re.I),
        re.compile(r"\b(?:online consultation|video consultation|telemedicine)\b", re.I),
    ),
    (
        "chatbot_excluded",
        re.compile(r"\b(?:no chatbot|not.{0,20}chatbot|exclude.{0,20}chatbot)\b", re.I),
        re.compile(r"\b(?:chatbot|ai chat assistant)\b", re.I),
    ),
    (
        "online_payments_excluded",
        re.compile(r"\b(?:no (?:online )?payment|do not.{0,20}payment processing)\b", re.I),
        re.compile(r"\b(?:payment gateway|razorpay|stripe|online payment)\b", re.I),
    ),
]


def validate_candidate(
    *,
    title: str,
    description: str,
    rationale: str,
    related_ids: List[str],
    raw_text: str,
    requirements: List[Requirement],
    rejected_titles: Set[str],
    accepted_titles: List[Tuple[str, str]],
) -> Tuple[bool, Optional[str]]:
    """Hard deterministic filter rejecting invalid, excluded, duplicate, or unsafe candidates."""
    combined = f"{title} {description} {rationale}"

    if _INJECTION_RE.search(combined):
        return False, "Rejected: contains instruction-injection phrasing."
    if _UNSUPPORTED_GUARANTEE_RE.search(combined):
        return False, "Rejected: contains unsupported legal/security/revenue guarantee."

    valid_ids = {r.id for r in requirements}
    for rid in related_ids:
        if rid not in valid_ids:
            return False, f"Rejected: references nonexistent requirement ID ({rid})."

    # Reject explicit exclusion & phase-boundary violations (checks BOTH raw text AND excludedScope reqs)
    excluded_context = raw_text + " " + " ".join(
        f"{r.title} {r.description}" for r in requirements if r.excludedFromScore
    )
    cand_text = f"{title} {description}"
    for exc_name, exc_trigger, cand_match in _EXCLUSION_PATTERNS:
        if exc_trigger.search(excluded_context) and cand_match.search(cand_text):
            return False, f"Rejected: conflicts with explicit exclusion or phase boundary ({exc_name})."

    # Reject duplicates of existing confirmed, unclear, missing, or already-approved requirements
    for req in requirements:
        if _is_semantic_dup(title, description, req.title, req.description):
            return False, f"Rejected: duplicates existing requirement {req.id} ({req.title})."

    # Reject previously rejected suggestions (unless scope changed)
    low_title = title.strip().lower()
    if low_title in rejected_titles:
        return False, "Rejected: matches a suggestion previously rejected by the reviewer."

    # Diversity check against already-accepted recommendations in the same batch
    for prev_t, prev_d in accepted_titles:
        if _is_semantic_dup(title, description, prev_t, prev_d):
            return False, "Rejected: overlaps closely with a higher-ranked recommendation."

    return True, None


def effort_tier_to_float(tier: QualitativeTier) -> float:
    return _EFFORT_TO_NUM.get(tier, 0.6)


# Project-wide cross-cutting topics that honestly should NOT be forced onto one random R-xx ID
_PROJECT_WIDE_RE = re.compile(
    r"\b(?:seo|search\s+engine\s+optimi[sz]ation|analytics|google\s+analytics|"
    r"site\s+performance\s+monitoring|monitoring|observability|wcag|accessibility\s+audit|"
    r"responsive\s+design|backup\s+and\s+restore|security\s+headers|ssl|uptime)\b",
    re.I,
)


def link_related_requirements(
    *,
    title: str,
    description: str,
    rationale: str,
    category: str,
    explicit_ids: List[str],
    requirements: List[Requirement],
    domain_id: str,
) -> Tuple[List[str], str, Optional[str]]:
    """Deterministically link requirement-specific suggestions to validated active R-xx IDs.

    Returns `(related_ids, relationship_type, relationship_reason)`.
    NEVER attaches random IDs solely to eliminate empty arrays — genuinely project-wide
    suggestions remain `relatedRequirementIds=[]` with `relationshipType="project_wide"`.
    """
    from app.intelligence.domain_rules import infer_topic_key

    active_reqs = [r for r in requirements if not r.excludedFromScore]
    valid_active_ids = {r.id for r in active_reqs}
    all_valid_ids = {r.id for r in requirements}

    # 1. Preserve valid explicit IDs (excluding excluded items unless nonexistent already caught)
    kept_explicit = [rid for rid in dict.fromkeys(explicit_ids) if rid in all_valid_ids and rid in valid_active_ids]
    if kept_explicit:
        return (
            kept_explicit[:3],
            "requirement_specific",
            "Explicitly linked to validated active requirement(s).",
        )

    # 2. Infer topic + distinctive content-word overlap against active requirements
    cand_text = f"{title} {description} {rationale}"
    cand_topic = infer_topic_key(cand_text, category=category, domain_id=domain_id)
    cand_tokens = tokenize_content_words(f"{title} {description}")

    scored: List[Tuple[int, str, str]] = []
    for req in active_reqs:
        r_text = f"{req.title} {req.description}"
        r_topic = infer_topic_key(r_text, category=req.category, domain_id=domain_id)
        r_tokens = tokenize_content_words(r_text)
        overlap = cand_tokens.intersection(r_tokens)
        score = 0
        reasons: List[str] = []
        if cand_topic and r_topic and cand_topic == r_topic:
            score += 3
            reasons.append(f"shared topic ({cand_topic.replace('_', ' ')})")
        if len(overlap) >= 2:
            score += 2 * min(len(overlap), 3)
            reasons.append(f"shared terms ({', '.join(sorted(overlap)[:3])})")
        elif len(overlap) == 1 and cand_topic and r_topic and cand_topic == r_topic:
            score += 1
        if score > 0 and req.category == category:
            score += 1
        if score >= 3:
            scored.append((score, req.id, f"Context link via {', '.join(reasons)}."))

    if scored:
        scored.sort(key=lambda t: (-t[0], t[1]))
        top_ids = [s[1] for s in scored[:2]]
        return (top_ids, "requirement_specific", scored[0][2])

    # 3. Project-wide cross-cutting suggestion — honestly stay unlinked!
    if _PROJECT_WIDE_RE.search(title):
        return (
            [],
            "project_wide",
            "Applies across the whole project rather than one isolated requirement.",
        )

    # 4. Weak/uncertain match — keep empty rather than guessing random IDs
    return (
        [],
        "project_wide",
        "No strong single-requirement link identified; review as an optional project-wide enhancement.",
    )

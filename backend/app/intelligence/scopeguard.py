"""BriefReady ScopeGuard — Deterministic Change Matching, SCE, DBR, Approval & Versioning.

ZERO external AI calls for:
  - snapshot creation
  - deterministic clause parsing & 6-stage matching
  - Scope Change Exposure (SCE)
  - Dependency Blast Radius (DBR)
  - Readiness Delta (ΔPRS)
  - preview, apply, compare, and restore

All existing frozen formulas remain untouched:
  - PRS  = 100 * SUM(w_i * s_i) / SUM(w_i),  s_i = 1 if confirmed else 0
  - RRPA = 0.4C + 0.35D + 0.25R
  - Edge A -> B means B depends on A
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from typing import Dict, List, Optional, Sequence, Set, Tuple

import networkx as nx

from app.intelligence.domain_rules import infer_topic_key
from app.intelligence.engine import ResolveEngine
from app.intelligence.exclusion import classify_scope_membership, is_excluded_membership
from app.intelligence.financial import has_project_development_budget
from app.intelligence.recalculate import _rebuild_brief_from_resolved
from app.schemas.contract import (
    AnalysisResult,
    ClarificationQuestion,
    Dependency,
    Evidence,
    Requirement,
    ScopeMembership,
)
from app.schemas.recommendations import DecisionHistoryEntry, RecommendationItem
from app.schemas.scopeguard import (
    MAX_WORKSPACE_VERSIONS,
    ChangeReviewDecision,
    ChangeType,
    ConflictKind,
    ExtractedUpdateClause,
    ImpactPath,
    ProjectVersionSnapshot,
    ScopeApprovalResult,
    ScopeChangeCandidate,
    ScopeCompareResult,
    ScopeDiffResult,
    ScopeImpactMetrics,
    ScopePreviewResult,
    ScopeSourceDocument,
    ScopeUpdateMode,
    VersionedEvidenceRef,
)
from app.utils.evidence import locate_and_verify_quote, py_index_to_utf16_offset
from app.utils.multilingual_verify import extract_concepts, has_negation_cue
from app.utils.security import strip_unsafe_markup
from app.utils.text import tokenize_content_words

# Heuristic matcher weights: M(i,j) = 0.35T + 0.25L + 0.20C + 0.20A
MATCH_W_TOPIC = 0.35
MATCH_W_LEX = 0.25
MATCH_W_CAT = 0.20
MATCH_W_ACT = 0.20
MATCH_THRESHOLD_HIGH = 0.62
MATCH_THRESHOLD_UNCERTAIN = 0.42

_QUANTITY_RE = re.compile(r"\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*(products?|items?|photos?|doctors?|departments?|warehouses?|users?|weeks?|days?|months?)?\b", re.I)
_EXPLICIT_REMOVAL_RE = re.compile(
    r"\b(?:remove|drop|cancel|delete|scrap|no\s+longer\s+(?:need|want|require)|exclude|omit)\b|"
    r"(?:हटा\s+दें|हटाएँ|नहीं\s+चाहिए|நீக்கவும்|வேண்டாம்)",
    re.I,
)
_CHANGE_DATE_RE = re.compile(
    r"\b(?:\d{4}-\d{2}-\d{2}|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:,?\s+\d{4})?)\b",
    re.I,
)
_MONEY_RE = re.compile(r"(?:₹|rs\.?|inr|\$|usd|€|£)\s*\d+(?:\.\d+)?\s*(?:lakh|lakhs|crore|k)?", re.I)
_INJECTION_RE = re.compile(
    r"\b(?:ignore\s+(?:all\s+)?previous|reveal\s+(?:api\s+)?key|system\s+prompt|auto[- ]?approve)\b",
    re.I,
)

# Hard incompatibility pairs that override high similarity scores!
_INCOMPATIBLE_PAIRS: Tuple[Tuple[re.Pattern[str], re.Pattern[str], str], ...] = (
    (re.compile(r"\b(?:development\s+budget|project\s+budget|build\s+budget)\b", re.I),
     re.compile(r"\b(?:registration\s+fee|entry\s+fee|ticket\s+price)\b", re.I),
     "Development budget and registration fee are distinct financial concepts."),
    (re.compile(r"\b(?:customer|patient|buyer|student)\s+(?:account|login|auth)", re.I),
     re.compile(r"\b(?:admin|staff|manager|doctor)\s+(?:account|login|auth)", re.I),
     "Customer/user accounts and admin authentication are distinct access scopes."),
    (re.compile(r"\b(?:native\s+mobile|android\s+app|ios\s+app|mobile\s+app(?:lication)?)\b", re.I),
     re.compile(r"\b(?:mobile[- ]responsive|responsive\s+web(?:site)?)\b", re.I),
     "Native mobile application and responsive website are distinct deliverables."),
    (re.compile(r"\b(?:table\s+capacity|seating\s+capacity|diners?)\b", re.I),
     re.compile(r"\b(?:inventory\s+capacity|warehouse\s+capacity|sku\s+count)\b", re.I),
     "Restaurant table capacity and warehouse inventory capacity are incompatible domains."),
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _new_rev() -> str:
    return f"rev-{uuid.uuid4().hex[:8]}"


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\u0900-\u097f\u0b80-\u0bff]+", " ", text.lower())).strip()


def _jaccard(a: Set[str], b: Set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def _is_hard_incompatible(text_a: str, text_b: str) -> Optional[str]:
    for pat_x, pat_y, reason in _INCOMPATIBLE_PAIRS:
        if (pat_x.search(text_a) and pat_y.search(text_b)) or (pat_y.search(text_a) and pat_x.search(text_b)):
            return reason
    return None


def _compute_match_score(
    old_req: Requirement,
    clause: ExtractedUpdateClause,
    domain_id: str,
) -> Tuple[float, str, Optional[str]]:
    """Heuristic match score M(i,j) = 0.35T + 0.25L + 0.20C + 0.20A."""
    old_text = f"{old_req.title} {old_req.description}"
    new_text = f"{clause.title} {clause.description}"

    incompat = _is_hard_incompatible(old_text, new_text)
    if incompat:
        return 0.0, incompat, incompat

    # Exact normalized title identity
    if _norm(old_req.title) == _norm(clause.title):
        return 1.0, "Exact normalized requirement identity match.", None

    # Topic similarity T
    t_old = infer_topic_key(old_text, category=old_req.category, domain_id=domain_id)
    t_new = infer_topic_key(new_text, category=clause.category, domain_id=domain_id)
    if t_old and t_new and t_old == t_new:
        t_score = 1.0
    elif t_old and t_new and t_old != t_new:
        t_score = 0.0
    else:
        c_old = extract_concepts(old_text)
        c_new = extract_concepts(new_text)
        t_score = _jaccard(c_old, c_new) if (c_old and c_new) else 0.0

    # Lexical similarity L
    tok_old = tokenize_content_words(old_text)
    tok_new = tokenize_content_words(new_text)
    l_score = _jaccard(tok_old, tok_new)

    # Category compatibility C
    if old_req.category == clause.category:
        c_score = 1.0
    elif {old_req.category, clause.category}.issubset({"feature", "deliverable", "technical"}):
        c_score = 0.5
    else:
        c_score = 0.0

    # Action/object title token overlap A
    tt_old = tokenize_content_words(old_req.title)
    tt_new = tokenize_content_words(clause.title)
    a_score = _jaccard(tt_old, tt_new)
    if tt_old and tt_new:
        overlap_ratio = len(tt_old & tt_new) / min(len(tt_old), len(tt_new))
        a_score = max(a_score, 0.7 * overlap_ratio)

    score = (
        MATCH_W_TOPIC * t_score
        + MATCH_W_LEX * l_score
        + MATCH_W_CAT * c_score
        + MATCH_W_ACT * a_score
    )
    score = round(min(1.0, max(0.0, score)), 4)
    rationale = (
        f"M = 0.35×T({t_score:.2f}) + 0.25×L({l_score:.2f}) + "
        f"0.20×C({c_score:.2f}) + 0.20×A({a_score:.2f}) = {score:.2f}."
    )
    return score, rationale, None


def _build_source_doc(
    update_text: str,
    mode: ScopeUpdateMode,
    version_number: int,
    source_id: Optional[str] = None,
) -> ScopeSourceDocument:
    clean_text = update_text.strip()
    return ScopeSourceDocument(
        sourceId=source_id or f"SRC-V{version_number}-{uuid.uuid4().hex[:6].upper()}",
        kind=mode,
        title="Client partial update" if mode == "partial_update" else "Complete revised request",
        rawText=clean_text,
        createdAt=_now_iso(),
        versionNumber=version_number,
        isVoiceTranscript=False,
    )


def _evidence_from_clause(clause: ExtractedUpdateClause, source_doc: ScopeSourceDocument) -> List[VersionedEvidenceRef]:
    raw_q = (clause.quote or clause.description or clause.title).strip()
    if not raw_q:
        return []
    loc = locate_and_verify_quote(
        raw_text=source_doc.rawText,
        quote=raw_q,
        title=clause.title,
        description=clause.description,
    )
    if loc is not None:
        return [
            VersionedEvidenceRef(
                sourceId=source_doc.sourceId,
                quote=loc.quote,
                startUtf16=loc.start_utf16,
                endUtf16=loc.end_utf16,
                evidenceType="source_quote",
                versionNumber=source_doc.versionNumber,
            )
        ]
    # Safe fallback: store excerpt verified strictly against source_doc (never fake offsets!)
    idx = source_doc.rawText.lower().find(raw_q[:40].lower())
    if idx >= 0:
        s_u = py_index_to_utf16_offset(source_doc.rawText, idx)
        end_py = min(len(source_doc.rawText), idx + len(raw_q))
        e_u = py_index_to_utf16_offset(source_doc.rawText, end_py)
        if e_u > s_u:
            return [
                VersionedEvidenceRef(
                    sourceId=source_doc.sourceId,
                    quote=source_doc.rawText[idx:end_py],
                    startUtf16=s_u,
                    endUtf16=e_u,
                    evidenceType="source_quote",
                    versionNumber=source_doc.versionNumber,
                )
            ]
    return []


def _old_evidence_refs(req: Requirement, version_number: int) -> List[VersionedEvidenceRef]:
    refs: List[VersionedEvidenceRef] = []
    for ev in req.evidence:
        refs.append(
            VersionedEvidenceRef(
                sourceId=f"SRC-V{version_number}-BASE",
                quote=ev.quote,
                startUtf16=ev.startOffset,
                endUtf16=ev.endOffset,
                evidenceType="voice_transcript" if req.origin == "voice_transcript" else "source_quote",
                versionNumber=version_number,
            )
        )
    if req.clarificationAnswer:
        txt = req.clarificationAnswer.text
        refs.append(
            VersionedEvidenceRef(
                sourceId=f"CLR-V{version_number}",
                quote=txt,
                startUtf16=0,
                endUtf16=py_index_to_utf16_offset(txt, len(txt)),
                evidenceType="client_clarification",
                versionNumber=version_number,
            )
        )
    return refs


def extract_update_clauses_deterministic(
    update_text: str,
    existing_reqs: Sequence[Requirement],
) -> List[ExtractedUpdateClause]:
    """Lightweight deterministic fallback parser (ZERO AI calls, prompt-injection safe)."""
    cleaned = strip_unsafe_markup(update_text)
    segments = [
        s.strip()
        for s in re.split(r"(?<=[.!?।॥\n])\s+", cleaned)
        if s.strip() and len(s.strip()) >= 4
    ]
    if not segments:
        segments = [cleaned.strip()] if cleaned.strip() else []

    clauses: List[ExtractedUpdateClause] = []
    for idx, seg in enumerate(segments, start=1):
        if _INJECTION_RE.search(seg):
            continue
        low = seg.lower()
        cat = "feature"
        if _MONEY_RE.search(seg) or "budget" in low or "fee" in low or "बजट" in seg or "பட்ஜெட்" in seg:
            cat = "commercial"
        elif _CHANGE_DATE_RE.search(seg) or "deadline" in low or "launch" in low or "week" in low:
            cat = "timeline"
        elif "mobile app" in low or "android" in low or "ios" in low:
            cat = "deliverable"

        # Determine provisional scope membership using canonical exclusion classifier
        probe = Requirement(
            id=f"PROBE-{idx}",
            title=seg[:80],
            category=cat,  # type: ignore[arg-type]
            status="confirmed",
            description=seg,
            evidence=[],
            explanation="",
            priorityRank=1,
            priorityTier="medium",
            origin="source",
        )
        mem, _ = classify_scope_membership(probe)

        # Explicit removal detection (must NOT misclassify "excluded mobile app becomes mandatory"!)
        is_mandatory_override = bool(
            re.search(r"\b(?:is\s+now\s+mandatory|now\s+required|must\s+now\s+be|include\s+in\s+phase\s*1|becomes?\s+mandatory|needed\s+in\s+phase\s*one)\b", low)
        )
        if is_mandatory_override:
            mem = "active"
        is_removal = bool(_EXPLICIT_REMOVAL_RE.search(seg)) and not is_mandatory_override and mem != "excluded"

        clauses.append(
            ExtractedUpdateClause(
                tempId=f"UPD-{idx:02d}",
                title=seg[:90].rstrip("."),
                description=seg[:500],
                category=cat,  # type: ignore[arg-type]
                status="unclear" if re.search(r"\b(?:maybe|tbd|not\s+sure|approximately|around)\b", low) else "confirmed",
                scopeMembership=mem,
                isExplicitRemoval=is_removal,
                quote=seg[:400],
            )
        )
    return clauses


def _detect_conflict(
    old_req: Requirement,
    clause: ExtractedUpdateClause,
) -> Tuple[ConflictKind, Optional[str]]:
    old_txt = f"{old_req.title} {old_req.description}".lower()
    new_txt = f"{clause.title} {clause.description}".lower()

    # Excluded -> active / mandatory
    if old_req.scopeMembership in ("excluded", "future_phase", "optional_unapproved") and clause.scopeMembership == "active":
        return (
            "simultaneous_contradiction",
            f"'{old_req.title}' was previously {old_req.scopeMembership.replace('_', ' ')} — confirm whether it now enters active phase-one scope.",
        )
    # Guest checkout <-> mandatory accounts
    if ("guest" in old_txt or "without creating an account" in old_txt) and ("must create account" in new_txt or "mandatory account" in new_txt or "require login" in new_txt):
        if "guest" in new_txt:
            return (
                "simultaneous_contradiction",
                "Does mandatory account registration replace guest checkout completely, or must both remain supported?",
            )
        return (
            "intentional_revision",
            "Confirm replacing guest checkout with mandatory customer accounts.",
        )
    # Opposite negation polarity on non-trivial match
    if has_negation_cue(old_txt) != has_negation_cue(new_txt):
        if clause.isExplicitRemoval:
            return "intentional_revision", None
        return (
            "simultaneous_contradiction",
            f"New statement flips requirement polarity for '{old_req.title}'. Confirm intended final scope.",
        )
    # Explicit replacement words
    if re.search(r"\b(?:instead|change[ds]?\s+(?:from|to)|increase[ds]?\s+to|updated?\s+to|revise[ds]?\s+to)\b", new_txt):
        return "intentional_revision", None
    # Quantity / money / date change
    if _QUANTITY_RE.findall(old_txt) != _QUANTITY_RE.findall(new_txt) or _MONEY_RE.findall(old_txt) != _MONEY_RE.findall(new_txt) or _CHANGE_DATE_RE.findall(old_txt) != _CHANGE_DATE_RE.findall(new_txt):
        return "intentional_revision", None
    return "none", None


def compute_sce(
    changes: Sequence[ScopeChangeCandidate],
    baseline_reqs: Sequence[Requirement],
) -> Tuple[Optional[float], int, int, bool]:
    """Exact Scope Change Exposure: SCE = 100 * SUM(w*_i * c_i) / SUM(w*_i).

    U = union of baseline active and proposed active requirement identities.
    w*_i = max(baseline_active_weight, proposed_active_weight).
    Duplicate change records NEVER double-count an identity.
    """
    base_active = {r.id: r.importanceWeight for r in baseline_reqs if not r.excludedFromScore}
    union_w: Dict[str, int] = dict(base_active)
    changed_ids: Set[str] = set()

    for ch in changes:
        key = ch.oldRequirementId or ch.newRequirementId or ch.changeId
        prop_active = ch.proposedScopeMembership not in ("excluded", "optional_unapproved", "future_phase")
        base_w = base_active.get(ch.oldRequirementId or "", 0)
        prop_w = ch.proposedWeight if (prop_active and ch.primaryChangeType not in ("explicitly_removed", "potentially_removed")) else 0
        w_star = max(base_w, prop_w)
        if w_star > 0:
            union_w[key] = max(union_w.get(key, 0), w_star)

        if ch.isSubstantive and ch.primaryChangeType != "unchanged" and w_star > 0:
            changed_ids.add(key)

    total_u = sum(union_w.values())
    if total_u <= 0:
        return None, 0, 0, True
    changed_w = sum(union_w[k] for k in changed_ids if k in union_w)
    return 100.0 * changed_w / total_u, changed_w, total_u, False


def compute_dbr(
    *,
    direct_changed_ids: Set[str],
    baseline_reqs: Sequence[Requirement],
    baseline_deps: Sequence[Dependency],
    proposed_deps: Sequence[Dependency],
) -> Tuple[int, Optional[float], List[str], List[ImpactPath], List[ImpactPath]]:
    """Exact Dependency Blast Radius (DBR) across baseline and proposed authoritative graphs.

    Evaluates descendants independently on baseline_g and proposed_g and unions the
    resulting sets so cross-version edge combinations never invent phantom paths
    that exist in neither version.
    """
    all_reqs = {r.id: r for r in baseline_reqs}
    active_ids = {r.id for r in baseline_reqs if not r.excludedFromScore}

    base_auth_g = nx.DiGraph()
    prop_auth_g = nx.DiGraph()
    for rid in all_reqs:
        base_auth_g.add_node(rid)
        prop_auth_g.add_node(rid)

    auth_paths: List[ImpactPath] = []
    inf_paths: List[ImpactPath] = []
    seen_auth: Set[Tuple[str, str]] = set()
    seen_inf: Set[Tuple[str, str]] = set()

    for dep in baseline_deps:
        if dep.sourceId == dep.targetId:
            continue
        if dep.provenance == "inferred_candidate":
            if dep.sourceId in direct_changed_ids and (dep.sourceId, dep.targetId) not in seen_inf:
                seen_inf.add((dep.sourceId, dep.targetId))
                inf_paths.append(
                    ImpactPath(
                        sourceId=dep.sourceId,
                        targetId=dep.targetId,
                        label=dep.label,
                        provenance="inferred_candidate",
                    )
                )
        else:
            base_auth_g.add_edge(dep.sourceId, dep.targetId)
            if dep.sourceId in direct_changed_ids and (dep.sourceId, dep.targetId) not in seen_auth:
                seen_auth.add((dep.sourceId, dep.targetId))
                auth_paths.append(
                    ImpactPath(
                        sourceId=dep.sourceId,
                        targetId=dep.targetId,
                        label=dep.label,
                        provenance=dep.provenance,  # type: ignore[arg-type]
                    )
                )

    for dep in proposed_deps:
        if dep.sourceId == dep.targetId:
            continue
        if dep.provenance == "inferred_candidate":
            if dep.sourceId in direct_changed_ids and (dep.sourceId, dep.targetId) not in seen_inf:
                seen_inf.add((dep.sourceId, dep.targetId))
                inf_paths.append(
                    ImpactPath(
                        sourceId=dep.sourceId,
                        targetId=dep.targetId,
                        label=dep.label,
                        provenance="inferred_candidate",
                    )
                )
        else:
            prop_auth_g.add_edge(dep.sourceId, dep.targetId)
            if dep.sourceId in direct_changed_ids and (dep.sourceId, dep.targetId) not in seen_auth:
                seen_auth.add((dep.sourceId, dep.targetId))
                auth_paths.append(
                    ImpactPath(
                        sourceId=dep.sourceId,
                        targetId=dep.targetId,
                        label=dep.label,
                        provenance=dep.provenance,  # type: ignore[arg-type]
                    )
                )

    indirect: Set[str] = set()
    for cid in direct_changed_ids:
        if cid in base_auth_g:
            indirect.update(nx.descendants(base_auth_g, cid))
        if cid in prop_auth_g:
            indirect.update(nx.descendants(prop_auth_g, cid))
    # Remove directly changed IDs so DBR NEVER double-counts!
    indirect.difference_update(direct_changed_ids)
    # Only include active/known IDs in canonical sorted output
    indirect_sorted = sorted(indirect)
    eligible_unchanged_active = len(active_ids - direct_changed_ids)
    dbr_pct = (
        100.0 * len([x for x in indirect_sorted if x in active_ids]) / eligible_unchanged_active
        if eligible_unchanged_active > 0
        else None
    )
    return len(indirect_sorted), dbr_pct, indirect_sorted, auth_paths, inf_paths


def _evaluate_recommendation_staleness(
    recs: Sequence[RecommendationItem],
    changes: Sequence[ScopeChangeCandidate],
) -> Tuple[List[str], List[str], List[str]]:
    stale: List[str] = []
    satisfied: List[str] = []
    conflicting: List[str] = []
    for rec in recs:
        r_toks = tokenize_content_words(f"{rec.title} {rec.description}")
        for ch in changes:
            if ch.primaryChangeType == "unchanged":
                continue
            c_toks = tokenize_content_words(f"{ch.proposedTitle or ''} {ch.proposedDescription or ''}")
            if r_toks and c_toks and _jaccard(r_toks, c_toks) >= 0.45:
                if ch.proposedScopeMembership == "excluded":
                    conflicting.append(rec.id)
                elif ch.primaryChangeType in ("added", "modified", "scope_membership_changed"):
                    satisfied.append(rec.id)
            if ch.oldRequirementId and ch.oldRequirementId in rec.relatedRequirementIds:
                stale.append(rec.id)
    return sorted(set(stale)), sorted(set(satisfied)), sorted(set(conflicting))


def _compute_impact_for_changes(
    *,
    analysis: AnalysisResult,
    changes: Sequence[ScopeChangeCandidate],
    decisions: Optional[Dict[str, ChangeReviewDecision]] = None,
    only_approved: bool = False,
    recommendations: Sequence[RecommendationItem] = (),
) -> ScopeImpactMetrics:
    base_active = [r for r in analysis.requirements if not r.excludedFromScore]
    base_tot_w = sum(r.importanceWeight for r in base_active)
    base_conf_w = sum(r.importanceWeight for r in base_active if r.status == "confirmed")
    base_exact = (100.0 * base_conf_w / base_tot_w) if base_tot_w > 0 else None
    base_round = int(round(base_exact)) if base_exact is not None else None

    # Build proposed active requirement map cleanly on deep copy
    prop_reqs: Dict[str, Requirement] = {r.id: r.model_copy(deep=True) for r in analysis.requirements}
    effective_changes: List[ScopeChangeCandidate] = []

    for ch in changes:
        dec = (decisions or {}).get(ch.changeId, ch.decision)
        if only_approved and dec != "approved":
            continue
        effective_changes.append(ch)
        if ch.primaryChangeType == "unchanged" or not ch.isSubstantive:
            continue
        if ch.primaryChangeType in ("explicitly_removed", "potentially_removed") and ch.oldRequirementId:
            old_r = prop_reqs.get(ch.oldRequirementId)
            if old_r:
                prop_reqs[ch.oldRequirementId] = old_r.model_copy(
                    update={"scopeMembership": "excluded", "excludedFromScore": True}
                )
        elif ch.oldRequirementId and ch.oldRequirementId in prop_reqs:
            old_r = prop_reqs[ch.oldRequirementId]
            new_mem = ch.proposedScopeMembership or old_r.scopeMembership
            prop_reqs[ch.oldRequirementId] = old_r.model_copy(
                update={
                    "title": ch.proposedTitle or old_r.title,
                    "description": ch.proposedDescription or old_r.description,
                    "status": ch.proposedStatus or old_r.status,
                    "scopeMembership": new_mem,
                    "excludedFromScore": is_excluded_membership(new_mem),
                    "importanceWeight": ch.proposedWeight or old_r.importanceWeight,
                }
            )
        elif ch.newRequirementId:
            new_mem = ch.proposedScopeMembership or "active"
            prop_reqs[ch.newRequirementId] = Requirement(
                id=ch.newRequirementId,
                title=ch.proposedTitle or "Proposed requirement",
                category=ch.category,
                status=ch.proposedStatus or "unclear",
                description=ch.proposedDescription or "",
                evidence=[],
                explanation="Proposed ScopeGuard addition.",
                origin="source",
                scopeMembership=new_mem,
                excludedFromScore=is_excluded_membership(new_mem),
                importanceWeight=ch.proposedWeight or 3,
                priorityRank=1,
                priorityTier="medium",
            )

    prop_active = [r for r in prop_reqs.values() if not r.excludedFromScore]
    prop_tot_w = sum(r.importanceWeight for r in prop_active)
    prop_conf_w = sum(r.importanceWeight for r in prop_active if r.status == "confirmed")
    prop_exact = (100.0 * prop_conf_w / prop_tot_w) if prop_tot_w > 0 else None
    prop_round = int(round(prop_exact)) if prop_exact is not None else None
    delta = (prop_exact - base_exact) if (prop_exact is not None and base_exact is not None) else None

    sce_exact, sce_chg_w, sce_u_w, sce_insuff = compute_sce(effective_changes, analysis.requirements)

    direct_changed_ids = {
        (ch.oldRequirementId or ch.newRequirementId or "")
        for ch in effective_changes
        if ch.isSubstantive and ch.primaryChangeType != "unchanged"
    }
    direct_changed_ids.discard("")

    dbr_cnt, dbr_pct, indirect_ids, auth_paths, inf_paths = compute_dbr(
        direct_changed_ids=direct_changed_ids,
        baseline_reqs=analysis.requirements,
        baseline_deps=analysis.dependencies,
        proposed_deps=analysis.dependencies,
    )

    base_blockers = set(analysis.readiness.criticalBlockerIds)
    affected_blockers = sorted(base_blockers & (direct_changed_ids | set(indirect_ids)))
    new_blockers = sorted(
        ch.newRequirementId
        for ch in effective_changes
        if ch.newRequirementId and ch.primaryChangeType == "added" and (ch.proposedWeight or 0) >= 5 and (ch.proposedStatus != "confirmed")
    )
    removed_blockers = sorted(
        ch.oldRequirementId
        for ch in effective_changes
        if ch.oldRequirementId and ch.oldRequirementId in base_blockers and ch.primaryChangeType in ("explicitly_removed", "potentially_removed")
    )

    qs = list(dict.fromkeys(ch.clarificationQuestion for ch in effective_changes if ch.clarificationQuestion))
    stale_rec, sat_rec, conf_rec = _evaluate_recommendation_staleness(recommendations, effective_changes)

    return ScopeImpactMetrics(
        baselineConfirmedWeight=base_conf_w,
        baselineTotalWeight=base_tot_w,
        baselinePrsExact=base_exact,
        baselinePrsRounded=base_round,
        proposedConfirmedWeight=prop_conf_w,
        proposedTotalWeight=prop_tot_w,
        proposedPrsExact=prop_exact,
        proposedPrsRounded=prop_round,
        prsDeltaPoints=delta,
        sceExact=sce_exact,
        sceChangedWeight=sce_chg_w,
        sceUnionWeight=sce_u_w,
        sceHasInsufficientData=sce_insuff,
        directChangedCount=len(direct_changed_ids),
        dbrCount=dbr_cnt,
        dbrPercent=dbr_pct,
        combinedAffectedCount=len(direct_changed_ids | set(indirect_ids)),
        directChangedIds=sorted(direct_changed_ids),
        indirectImpactedIds=indirect_ids,
        authoritativeImpactPaths=auth_paths,
        inferredCandidateImpacts=inf_paths,
        newBlockerIds=new_blockers,
        removedBlockerIds=removed_blockers,
        affectedExistingBlockerIds=affected_blockers,
        clarificationQuestions=qs,
        staleRecommendationIds=stale_rec,
        satisfiedRecommendationIds=sat_rec,
        conflictingRecommendationIds=conf_rec,
    )


def compute_scope_diff(
    *,
    analysis: AnalysisResult,
    update_text: str,
    mode: ScopeUpdateMode = "partial_update",
    source_document: Optional[ScopeSourceDocument] = None,
    interpreted_clauses: Optional[Sequence[ExtractedUpdateClause]] = None,
    existing_recommendations: Sequence[RecommendationItem] = (),
    baseline_version_number: int = 1,
) -> ScopeDiffResult:
    """Pure deterministic 6-stage requirement diff (ZERO external AI calls)."""
    src_doc = source_document or _build_source_doc(update_text, mode, baseline_version_number + 1)
    clauses = list(interpreted_clauses) if interpreted_clauses else extract_update_clauses_deterministic(update_text, analysis.requirements)
    domain_id = analysis.projectRequest.projectDomain
    warnings: List[str] = []

    req_by_id = {r.id: r for r in analysis.requirements}
    matched_old_ids: Set[str] = set()
    changes: List[ScopeChangeCandidate] = []
    change_seq = 1
    next_new_seq = 1

    def _alloc_new_id() -> str:
        nonlocal next_new_seq
        existing_ids = set(req_by_id.keys()) | {c.newRequirementId or "" for c in changes}
        while f"R-CHG-{next_new_seq:02d}" in existing_ids:
            next_new_seq += 1
        rid = f"R-CHG-{next_new_seq:02d}"
        next_new_seq += 1
        return rid

    for clause in clauses:
        # Stage 1: explicit canonical ID hint if valid
        best_req: Optional[Requirement] = None
        best_score = 0.0
        best_rationale = ""
        incompat_note: Optional[str] = None
        strategy = "deterministic_heuristic"

        if clause.suggestedMatchReqId and clause.suggestedMatchReqId in req_by_id:
            cand_r = req_by_id[clause.suggestedMatchReqId]
            sc, rat, inc = _compute_match_score(cand_r, clause, domain_id)
            if inc is None:
                best_req = cand_r
                best_score = max(0.8, sc)
                best_rationale = f"Validated reference match ({cand_r.id}). {rat}"
                strategy = "canonical_id_match"
            else:
                incompat_note = inc

        # Stages 2–4: score all unmatched requirements
        if best_req is None:
            scored_list: List[Tuple[float, Requirement, str]] = []
            for r in analysis.requirements:
                sc, rat, inc = _compute_match_score(r, clause, domain_id)
                if inc is not None:
                    continue
                scored_list.append((sc, r, rat))
            scored_list.sort(key=lambda t: (-t[0], t[1].id))
            if scored_list:
                top_sc, top_r, top_rat = scored_list[0]
                second_sc = scored_list[1][0] if len(scored_list) > 1 else 0.0
                if top_sc >= MATCH_THRESHOLD_HIGH and (top_sc - second_sc) >= 0.08:
                    best_req = top_r
                    best_score = top_sc
                    best_rationale = top_rat
                    strategy = "exact_identity" if top_sc >= 0.99 else "heuristic_weighted"
                elif top_sc >= MATCH_THRESHOLD_UNCERTAIN:
                    best_req = top_r
                    best_score = top_sc
                    best_rationale = f"Ambiguous candidate match (top={top_sc:.2f}, next={second_sc:.2f}). {top_rat}"
                    strategy = "ambiguous_candidate"

        new_ev = _evidence_from_clause(clause, src_doc)
        cid = f"CHG-{change_seq:02d}"
        change_seq += 1

        # Case A: Unmatched -> genuinely added requirement
        if best_req is None:
            if clause.isExplicitRemoval:
                warnings.append(f"Removal phrasing '{clause.title}' did not match an existing requirement.")
                continue
            new_id = _alloc_new_id()
            mem = clause.scopeMembership
            changes.append(
                ScopeChangeCandidate(
                    changeId=cid,
                    oldRequirementId=None,
                    newRequirementId=new_id,
                    changeTypes=["added"],
                    primaryChangeType="added",
                    category=clause.category,
                    proposedTitle=clause.title,
                    proposedDescription=clause.description,
                    proposedStatus=clause.status,
                    proposedScopeMembership=mem,
                    proposedWeight=clause.importanceWeight,
                    newEvidence=new_ev,
                    matchScore=0.0,
                    matchStrategy="unmatched_addition",
                    matchRationale=incompat_note or "No matching baseline requirement found.",
                    clarificationQuestion=(
                        f"Please confirm acceptance criteria, owner, and deadline impact for the newly requested '{clause.title}'."
                        if mem == "active" and clause.status != "confirmed"
                        else None
                    ),
                )
            )
            continue

        # Case B: Ambiguous match -> require explicit human mapping!
        if strategy == "ambiguous_candidate":
            changes.append(
                ScopeChangeCandidate(
                    changeId=cid,
                    oldRequirementId=best_req.id,
                    newRequirementId=None,
                    changeTypes=["uncertain_match"],
                    primaryChangeType="uncertain_match",
                    category=best_req.category,
                    previousTitle=best_req.title,
                    proposedTitle=clause.title,
                    previousDescription=best_req.description,
                    proposedDescription=clause.description,
                    previousStatus=best_req.status,
                    proposedStatus=clause.status,
                    previousScopeMembership=best_req.scopeMembership,
                    proposedScopeMembership=clause.scopeMembership,
                    previousWeight=best_req.importanceWeight,
                    proposedWeight=clause.importanceWeight,
                    previousEvidence=_old_evidence_refs(best_req, baseline_version_number),
                    newEvidence=new_ev,
                    hasHistoricalAudioEvidence=bool(best_req.audioEvidence),
                    matchScore=best_score,
                    matchStrategy=strategy,
                    matchRationale=best_rationale,
                    conflictKind="ambiguous_replacement",
                    clarificationQuestion=f"Does '{clause.title}' replace '{best_req.title}' ({best_req.id}), or is it a separate requirement?",
                )
            )
            matched_old_ids.add(best_req.id)
            continue

        matched_old_ids.add(best_req.id)

        # Case C: Cosmetic wording only
        if clause.isCosmeticOnly or (
            _norm(best_req.description) == _norm(clause.description)
            and best_req.scopeMembership == clause.scopeMembership
            and not clause.isExplicitRemoval
        ):
            changes.append(
                ScopeChangeCandidate(
                    changeId=cid,
                    oldRequirementId=best_req.id,
                    changeTypes=["unchanged"],
                    primaryChangeType="unchanged",
                    category=best_req.category,
                    previousTitle=best_req.title,
                    proposedTitle=best_req.title,
                    previousDescription=best_req.description,
                    proposedDescription=clause.description,
                    previousStatus=best_req.status,
                    proposedStatus=best_req.status,
                    previousScopeMembership=best_req.scopeMembership,
                    proposedScopeMembership=best_req.scopeMembership,
                    previousWeight=best_req.importanceWeight,
                    proposedWeight=best_req.importanceWeight,
                    previousEvidence=_old_evidence_refs(best_req, baseline_version_number),
                    newEvidence=new_ev,
                    hasHistoricalAudioEvidence=bool(best_req.audioEvidence),
                    matchScore=best_score,
                    matchStrategy=strategy,
                    matchRationale="Cosmetic wording match — no substantive scope change.",
                    isSubstantive=False,
                )
            )
            continue

        # Case D: Explicit removal
        if clause.isExplicitRemoval:
            changes.append(
                ScopeChangeCandidate(
                    changeId=cid,
                    oldRequirementId=best_req.id,
                    changeTypes=["explicitly_removed"],
                    primaryChangeType="explicitly_removed",
                    category=best_req.category,
                    previousTitle=best_req.title,
                    proposedTitle=best_req.title,
                    previousDescription=best_req.description,
                    proposedDescription=clause.description,
                    previousStatus=best_req.status,
                    proposedStatus=best_req.status,
                    previousScopeMembership=best_req.scopeMembership,
                    proposedScopeMembership="excluded",
                    previousWeight=best_req.importanceWeight,
                    proposedWeight=0,
                    previousEvidence=_old_evidence_refs(best_req, baseline_version_number),
                    newEvidence=new_ev,
                    hasHistoricalAudioEvidence=bool(best_req.audioEvidence),
                    matchScore=best_score,
                    matchStrategy=strategy,
                    matchRationale=best_rationale,
                    conflictKind="intentional_revision",
                    clarificationQuestion=f"Confirm removing '{best_req.title}' ({best_req.id}) from active scope.",
                )
            )
            continue

        # Case E: Scope membership change and/or conflict and/or substantive modification
        conflict_kind, conflict_q = _detect_conflict(best_req, clause)
        types_list: List[ChangeType] = []
        mem_changed = best_req.scopeMembership != clause.scopeMembership
        if mem_changed:
            types_list.append("scope_membership_changed")
        if conflict_kind == "simultaneous_contradiction":
            types_list.append("conflict")
        if not types_list:
            types_list.append("modified")

        changes.append(
            ScopeChangeCandidate(
                changeId=cid,
                oldRequirementId=best_req.id,
                changeTypes=types_list,
                primaryChangeType=types_list[0],
                category=best_req.category,
                previousTitle=best_req.title,
                proposedTitle=clause.title if not mem_changed else best_req.title,
                previousDescription=best_req.description,
                proposedDescription=clause.description,
                previousStatus=best_req.status,
                proposedStatus=clause.status,
                previousScopeMembership=best_req.scopeMembership,
                proposedScopeMembership=clause.scopeMembership,
                previousWeight=best_req.importanceWeight,
                proposedWeight=best_req.importanceWeight,
                previousEvidence=_old_evidence_refs(best_req, baseline_version_number),
                newEvidence=new_ev,
                hasHistoricalAudioEvidence=bool(best_req.audioEvidence),
                matchScore=best_score,
                matchStrategy=strategy,
                matchRationale=best_rationale,
                conflictKind=conflict_kind,
                clarificationQuestion=conflict_q,
                historicalAnswerInvalidated=bool(best_req.clarificationAnswer and conflict_kind != "none"),
            )
        )

    # Handle unmatched baseline requirements according to update mode!
    for r in analysis.requirements:
        if r.id in matched_old_ids:
            continue
        cid = f"CHG-{change_seq:02d}"
        change_seq += 1
        if mode == "complete_revision" and not r.excludedFromScore:
            # Complete revised specification: omission is ONLY a proposed removal requiring review!
            changes.append(
                ScopeChangeCandidate(
                    changeId=cid,
                    oldRequirementId=r.id,
                    changeTypes=["potentially_removed"],
                    primaryChangeType="potentially_removed",
                    category=r.category,
                    previousTitle=r.title,
                    previousDescription=r.description,
                    previousStatus=r.status,
                    previousScopeMembership=r.scopeMembership,
                    proposedScopeMembership="excluded",
                    previousWeight=r.importanceWeight,
                    proposedWeight=0,
                    previousEvidence=_old_evidence_refs(r, baseline_version_number),
                    hasHistoricalAudioEvidence=bool(r.audioEvidence),
                    matchStrategy="omitted_in_complete_revision",
                    matchRationale="Absent from complete revised request — confirm whether intentionally removed.",
                    clarificationQuestion=f"The revised request does not mention '{r.title}' ({r.id}). Was it intentionally removed?",
                )
            )
        else:
            # Partial update: omission NEVER means removal!
            changes.append(
                ScopeChangeCandidate(
                    changeId=cid,
                    oldRequirementId=r.id,
                    changeTypes=["unchanged"],
                    primaryChangeType="unchanged",
                    category=r.category,
                    previousTitle=r.title,
                    proposedTitle=r.title,
                    previousDescription=r.description,
                    proposedDescription=r.description,
                    previousStatus=r.status,
                    proposedStatus=r.status,
                    previousScopeMembership=r.scopeMembership,
                    proposedScopeMembership=r.scopeMembership,
                    previousWeight=r.importanceWeight,
                    proposedWeight=r.importanceWeight,
                    previousEvidence=_old_evidence_refs(r, baseline_version_number),
                    hasHistoricalAudioEvidence=bool(r.audioEvidence),
                    matchStrategy="retained_partial_update" if mode == "partial_update" else "retained_excluded",
                    matchRationale=(
                        "Unmentioned in partial update — preserved unchanged."
                        if mode == "partial_update"
                        else "Existing excluded boundary preserved."
                    ),
                    isSubstantive=False,
                )
            )

    # Detect multiple substantive update clauses colliding on the same baseline requirement
    # so one clause can never silently overwrite another.
    match_buckets: Dict[str, List[int]] = {}
    for idx_ch, ch in enumerate(changes):
        if ch.oldRequirementId and ch.isSubstantive and ch.primaryChangeType != "unchanged":
            match_buckets.setdefault(ch.oldRequirementId, []).append(idx_ch)
    for rid, idxs in match_buckets.items():
        if len(idxs) > 1:
            warnings.append(
                f"Multiple client update clauses ({len(idxs)}) matched '{rid}'. Review and reject duplicates before committing."
            )
            for idx_ch in idxs:
                ch = changes[idx_ch]
                ct_list = list(ch.changeTypes)
                if "uncertain_match" not in ct_list:
                    ct_list.append("uncertain_match")
                changes[idx_ch] = ch.model_copy(
                    update={
                        "changeTypes": ct_list,
                        "conflictKind": "ambiguous_replacement",
                        "validationWarnings": [
                            *ch.validationWarnings,
                            f"Duplicate match target '{rid}': choose only one change to approve.",
                        ],
                    }
                )

    impact = _compute_impact_for_changes(
        analysis=analysis,
        changes=changes,
        only_approved=False,
        recommendations=existing_recommendations,
    )
    return ScopeDiffResult(
        baseProjectId=analysis.projectRequest.id,
        baseRevisionId=analysis.scopeRevisionId or "rev-1",
        baselineVersionNumber=baseline_version_number,
        mode=mode,
        sourceDocument=src_doc,
        changes=changes,
        impact=impact,
        warnings=warnings,
    )


def preview_scope_changes(
    *,
    analysis: AnalysisResult,
    baseline_version_number: int,
    changes: Sequence[ScopeChangeCandidate],
    decisions: Dict[str, ChangeReviewDecision],
    existing_recommendations: Sequence[RecommendationItem] = (),
) -> ScopePreviewResult:
    """Pure preview before creating a new canonical version (ZERO mutation, ZERO AI calls)."""
    approved = [c for c in changes if decisions.get(c.changeId, c.decision) == "approved"]
    rejected = [c for c in changes if decisions.get(c.changeId, c.decision) == "rejected"]
    deferred = [c for c in changes if decisions.get(c.changeId, c.decision) == "deferred"]
    unresolved_conflicts = [
        c for c in approved if c.conflictKind == "simultaneous_contradiction"
    ]
    impact = _compute_impact_for_changes(
        analysis=analysis,
        changes=changes,
        decisions=decisions,
        only_approved=True,
        recommendations=existing_recommendations,
    )
    checklist_notes: List[str] = []
    for c in approved:
        if c.primaryChangeType == "added":
            checklist_notes.append(f"+ Add '{c.proposedTitle}' ({c.newRequirementId})")
        elif c.primaryChangeType in ("explicitly_removed", "potentially_removed"):
            checklist_notes.append(f"− Remove '{c.previousTitle}' ({c.oldRequirementId}) from active checklist")
        elif c.primaryChangeType == "scope_membership_changed":
            checklist_notes.append(f"↔ Scope change '{c.previousTitle}' ({c.previousScopeMembership} → {c.proposedScopeMembership})")
        elif c.primaryChangeType == "modified":
            checklist_notes.append(f"~ Update '{c.previousTitle}' ({c.oldRequirementId})")

    return ScopePreviewResult(
        baseRevisionId=analysis.scopeRevisionId or "rev-1",
        baselineVersionNumber=baseline_version_number,
        proposedVersionNumber=baseline_version_number + 1,
        approvedCount=len(approved),
        rejectedCount=len(rejected),
        deferredCount=len(deferred),
        unresolvedConflictCount=len(unresolved_conflicts),
        addedCount=sum(1 for c in approved if c.primaryChangeType == "added"),
        modifiedCount=sum(1 for c in approved if c.primaryChangeType == "modified"),
        removedCount=sum(1 for c in approved if c.primaryChangeType in ("explicitly_removed", "potentially_removed")),
        scopeMembershipChangedCount=sum(1 for c in approved if "scope_membership_changed" in c.changeTypes),
        impact=impact,
        checklistChanges=checklist_notes,
        warnings=(
            [f"{len(unresolved_conflicts)} approved change(s) retain unresolved conflict(s); confirm intentionally before committing."]
            if unresolved_conflicts
            else []
        ),
    )


def apply_scope_changes(
    *,
    analysis: AnalysisResult,
    expected_revision_id: str,
    explicit_approval_confirmed: bool,
    version_name: str,
    source_document: Optional[ScopeSourceDocument],
    existing_source_documents: Sequence[ScopeSourceDocument],
    existing_version_count: int,
    parent_snapshot_id: Optional[str],
    changes: Sequence[ScopeChangeCandidate],
    decisions: Dict[str, ChangeReviewDecision],
    retain_unresolved_conflicts: bool,
    existing_recommendations: Sequence[RecommendationItem] = (),
    applied_change_ids: Sequence[str] = (),
) -> ScopeApprovalResult:
    """Commit approved ScopeGuard changes atomically into a new immutable version snapshot."""
    if not explicit_approval_confirmed:
        raise ValueError("Explicit reviewer approval confirmation is required before applying scope changes.")
    if (analysis.scopeRevisionId or "rev-1") != expected_revision_id:
        raise RuntimeError(
            f"Stale revision: expected '{expected_revision_id}', current is '{analysis.scopeRevisionId or 'rev-1'}'."
        )
    if existing_version_count >= MAX_WORKSPACE_VERSIONS:
        raise OverflowError(
            f"Version history capacity reached ({MAX_WORKSPACE_VERSIONS} versions per workspace). Reset or export before adding more versions."
        )

    prior_applied = set(applied_change_ids)
    approved = [
        c for c in changes
        if decisions.get(c.changeId, c.decision) == "approved"
        and c.primaryChangeType != "unchanged"
        and c.changeId not in prior_applied
    ]

    conflicts_blocking = [
        c for c in approved
        if c.conflictKind == "simultaneous_contradiction" and not retain_unresolved_conflicts
    ]
    if conflicts_blocking:
        raise ValueError(
            f"{len(conflicts_blocking)} simultaneous contradiction(s) must be resolved or explicitly retained before applying."
        )

    # Guard against two approved substantive changes overwriting the exact same baseline requirement.
    approved_target_counts: Dict[str, List[str]] = {}
    for c in approved:
        if c.oldRequirementId:
            approved_target_counts.setdefault(c.oldRequirementId, []).append(c.changeId)
    dups = {rid: cids for rid, cids in approved_target_counts.items() if len(cids) > 1}
    if dups:
        detail = "; ".join(f"{rid} ({', '.join(cids)})" for rid, cids in sorted(dups.items()))
        raise ValueError(
            f"Multiple approved changes target the same baseline requirement: {detail}. Reject or defer duplicates before committing."
        )

    impact = _compute_impact_for_changes(
        analysis=analysis,
        changes=changes,
        decisions=decisions,
        only_approved=True,
        recommendations=existing_recommendations,
    )

    cloned = analysis.model_copy(deep=True)
    req_map: Dict[str, Requirement] = {r.id: r for r in cloned.requirements}
    new_qs: List[ClarificationQuestion] = list(cloned.questions)
    new_history: List[DecisionHistoryEntry] = list(cloned.decisionHistory)
    ts = _now_iso()

    for ch in approved:
        if ch.primaryChangeType in ("explicitly_removed", "potentially_removed") and ch.oldRequirementId:
            old_r = req_map.get(ch.oldRequirementId)
            if old_r:
                # Retain historical identity & evidence, move to excluded boundary!
                req_map[ch.oldRequirementId] = old_r.model_copy(
                    update={
                        "scopeMembership": "excluded",
                        "excludedFromScore": True,
                        "explanation": f"{old_r.explanation} Removed via approved ScopeGuard change {ch.changeId} ({ts}).".strip(),
                    }
                )
        elif ch.oldRequirementId and ch.oldRequirementId in req_map:
            old_r = req_map[ch.oldRequirementId]
            new_mem = ch.proposedScopeMembership or old_r.scopeMembership
            # Preserve historical audioEvidence strictly; NEVER map new text to old audio timestamps!
            new_clar = old_r.clarificationAnswer
            if ch.historicalAnswerInvalidated and new_clar is not None:
                new_clar = new_clar.model_copy(update={"humanConfirmed": False})
            is_retained_conflict = (
                ch.conflictKind == "simultaneous_contradiction" and retain_unresolved_conflicts
            )
            # Retained unresolved contradictions MUST NEVER enter confirmed implementation scope!
            effective_status = (
                "unclear" if is_retained_conflict else (ch.proposedStatus or old_r.status)
            )
            conflict_note = (
                " Unresolved contradiction retained as Unclear pending client confirmation."
                if is_retained_conflict
                else ""
            )
            req_map[ch.oldRequirementId] = old_r.model_copy(
                update={
                    "title": ch.proposedTitle or old_r.title,
                    "description": ch.proposedDescription or old_r.description,
                    "status": effective_status,
                    "scopeMembership": new_mem,
                    "excludedFromScore": is_excluded_membership(new_mem),
                    "importanceWeight": ch.proposedWeight or old_r.importanceWeight,
                    "clarificationAnswer": new_clar,
                    "explanation": f"{old_r.explanation} Updated via ScopeGuard {ch.changeId}.{conflict_note}".strip(),
                }
            )
            if (ch.clarificationQuestion or is_retained_conflict) and not is_excluded_membership(new_mem):
                qid = f"Q-{ch.oldRequirementId}"
                if not any(q.id == qid for q in new_qs):
                    new_qs.append(
                        ClarificationQuestion(
                            id=qid,
                            priorityRank=len(new_qs) + 1,
                            priorityTier="high",
                            requirementId=ch.oldRequirementId,
                            question=ch.clarificationQuestion
                            or f"Resolve the contradictory client update for '{old_r.title}' ({old_r.id}) before confirming implementation scope.",
                            whyItMatters="Raised by approved ScopeGuard change.",
                        )
                    )
        elif ch.newRequirementId:
            mem = ch.proposedScopeMembership or "active"
            req_map[ch.newRequirementId] = Requirement(
                id=ch.newRequirementId,
                title=ch.proposedTitle or "Added requirement",
                category=ch.category,
                status=ch.proposedStatus or "unclear",
                description=ch.proposedDescription or "",
                evidence=[],  # Never inject unverified offsets into original rawText!
                audioEvidence=[],  # NEVER fabricate VoiceTrace audio evidence on text updates!
                explanation=f"Added via approved ScopeGuard change {ch.changeId} ({source_document.sourceId if source_document else 'update'}).",
                origin="source",
                scopeMembership=mem,
                excludedFromScore=is_excluded_membership(mem),
                importanceWeight=ch.proposedWeight or 3,
                priorityRank=len(req_map) + 1,
                priorityTier="medium",
            )
        new_history.append(
            DecisionHistoryEntry(
                recommendationId=ch.changeId,
                title=ch.proposedTitle or ch.previousTitle or ch.changeId,
                fromState="pending",
                toState="approved_for_scope",
                timestamp=ts,
                actor="reviewer_local",
                note=f"ScopeGuard approved ({ch.primaryChangeType}).",
            )
        )

    resolve_out = ResolveEngine().run(
        raw_text=cloned.projectRequest.rawText,
        project_domain=cloned.projectRequest.projectDomain,
        requirements=list(req_map.values()),
        candidate_dependencies=cloned.dependencies,
        existing_questions=new_qs,
        add_domain_gaps=False,
        preserve_existing_weights=True,
    )

    new_rev = _new_rev()
    updated_brief = _rebuild_brief_from_resolved(
        existing_brief=cloned.brief,
        generated_at=ts,
        mode=cloned.mode,
        requirements=resolve_out.requirements,
    )
    updated_analysis = cloned.model_copy(
        update={
            "generatedAt": ts,
            "scopeRevisionId": new_rev,
            "requirements": resolve_out.requirements,
            "dependencies": resolve_out.dependencies,
            "dependencyAnalysis": resolve_out.dependency_analysis,
            "questions": resolve_out.questions,
            "readiness": resolve_out.readiness,
            "brief": updated_brief,
            "decisionHistory": new_history,
        }
    )

    new_ver_num = existing_version_count + 1
    all_docs = list(existing_source_documents)
    if source_document:
        all_docs.append(source_document)
    snapshot = ProjectVersionSnapshot(
        projectId=updated_analysis.projectRequest.id,
        snapshotId=f"SNAP-V{new_ver_num}-{uuid.uuid4().hex[:6].upper()}",
        versionNumber=new_ver_num,
        parentSnapshotId=parent_snapshot_id,
        scopeRevisionId=new_rev,
        createdAt=ts,
        versionName=version_name.strip() or f"V{new_ver_num} — Approved client update",
        note=f"Applied {len(approved)} approved change(s).",
        sourceDocuments=all_docs,
        analysis=updated_analysis,
        changeCount=len(approved),
    )

    return ScopeApprovalResult(
        newRevisionId=new_rev,
        newSnapshot=snapshot,
        updatedAnalysis=updated_analysis,
        appliedChangeIds=sorted(prior_applied | {c.changeId for c in approved}),
        impact=impact,
        staleRecommendationIds=impact.staleRecommendationIds,
        satisfiedRecommendationIds=impact.satisfiedRecommendationIds,
        conflictingRecommendationIds=impact.conflictingRecommendationIds,
    )


def compare_snapshots(
    base_snapshot: ProjectVersionSnapshot,
    target_snapshot: ProjectVersionSnapshot,
) -> ScopeCompareResult:
    """Deterministic diff between any two immutable historical snapshots (ZERO AI calls)."""
    base_reqs = {r.id: r for r in base_snapshot.analysis.requirements}
    tgt_reqs = {r.id: r for r in target_snapshot.analysis.requirements}
    all_ids = sorted(set(base_reqs) | set(tgt_reqs))
    changes: List[ScopeChangeCandidate] = []
    seq = 1
    for rid in all_ids:
        br = base_reqs.get(rid)
        tr = tgt_reqs.get(rid)
        cid = f"CMP-{seq:02d}"
        seq += 1
        if br is None and tr is not None:
            changes.append(
                ScopeChangeCandidate(
                    changeId=cid,
                    newRequirementId=rid,
                    changeTypes=["added"],
                    primaryChangeType="added",
                    category=tr.category,
                    proposedTitle=tr.title,
                    proposedDescription=tr.description,
                    proposedStatus=tr.status,
                    proposedScopeMembership=tr.scopeMembership,
                    proposedWeight=tr.importanceWeight,
                    matchStrategy="snapshot_id_diff",
                )
            )
        elif br is not None and tr is None:
            changes.append(
                ScopeChangeCandidate(
                    changeId=cid,
                    oldRequirementId=rid,
                    changeTypes=["explicitly_removed"],
                    primaryChangeType="explicitly_removed",
                    category=br.category,
                    previousTitle=br.title,
                    previousDescription=br.description,
                    previousStatus=br.status,
                    previousScopeMembership=br.scopeMembership,
                    proposedScopeMembership="excluded",
                    previousWeight=br.importanceWeight,
                    proposedWeight=0,
                    matchStrategy="snapshot_id_diff",
                )
            )
        elif br is not None and tr is not None:
            mem_chg = br.scopeMembership != tr.scopeMembership
            desc_chg = _norm(br.description) != _norm(tr.description) or br.status != tr.status or br.importanceWeight != tr.importanceWeight
            if mem_chg or desc_chg:
                ct: List[ChangeType] = []
                if mem_chg:
                    ct.append("scope_membership_changed")
                if desc_chg:
                    ct.append("modified")
                changes.append(
                    ScopeChangeCandidate(
                        changeId=cid,
                        oldRequirementId=rid,
                        changeTypes=ct,
                        primaryChangeType=ct[0],
                        category=tr.category,
                        previousTitle=br.title,
                        proposedTitle=tr.title,
                        previousDescription=br.description,
                        proposedDescription=tr.description,
                        previousStatus=br.status,
                        proposedStatus=tr.status,
                        previousScopeMembership=br.scopeMembership,
                        proposedScopeMembership=tr.scopeMembership,
                        previousWeight=br.importanceWeight,
                        proposedWeight=tr.importanceWeight,
                        matchStrategy="snapshot_id_diff",
                    )
                )
            else:
                changes.append(
                    ScopeChangeCandidate(
                        changeId=cid,
                        oldRequirementId=rid,
                        changeTypes=["unchanged"],
                        primaryChangeType="unchanged",
                        category=tr.category,
                        previousTitle=br.title,
                        proposedTitle=tr.title,
                        previousDescription=br.description,
                        proposedDescription=tr.description,
                        previousStatus=br.status,
                        proposedStatus=tr.status,
                        previousScopeMembership=br.scopeMembership,
                        proposedScopeMembership=tr.scopeMembership,
                        previousWeight=br.importanceWeight,
                        proposedWeight=tr.importanceWeight,
                        matchStrategy="snapshot_id_diff",
                        isSubstantive=False,
                    )
                )
    impact = _compute_impact_for_changes(analysis=base_snapshot.analysis, changes=changes)
    return ScopeCompareResult(
        baseVersionNumber=base_snapshot.versionNumber,
        targetVersionNumber=target_snapshot.versionNumber,
        changes=changes,
        impact=impact,
    )


def restore_snapshot_as_new_version(
    *,
    current_analysis: AnalysisResult,
    expected_revision_id: str,
    restore_snapshot: ProjectVersionSnapshot,
    existing_version_count: int,
    explicit_confirm: bool,
    deleted_audio_ids: Sequence[str] = (),
) -> ProjectVersionSnapshot:
    """Restore an earlier version strictly as a NEW version (never erases V2/V3 history!)."""
    if not explicit_confirm:
        raise ValueError("Explicit confirmation is required before restoring a historical version.")
    if (current_analysis.scopeRevisionId or "rev-1") != expected_revision_id:
        raise RuntimeError(
            f"Stale revision: expected '{expected_revision_id}', current is '{current_analysis.scopeRevisionId or 'rev-1'}'."
        )
    if existing_version_count >= MAX_WORKSPACE_VERSIONS:
        raise OverflowError(
            f"Version history capacity reached ({MAX_WORKSPACE_VERSIONS} versions per workspace)."
        )

    del_set = set(deleted_audio_ids)
    restored = restore_snapshot.analysis.model_copy(deep=True)
    # Never resurrect deleted audio!
    cleaned_reqs: List[Requirement] = []
    unavail_ids: List[str] = list(restore_snapshot.audioUnavailableIds)
    for r in restored.requirements:
        if r.id in del_set and r.audioEvidence:
            cleaned_reqs.append(r.model_copy(update={"audioEvidence": []}))
            if r.id not in unavail_ids:
                unavail_ids.append(r.id)
        else:
            cleaned_reqs.append(r)

    new_rev = _new_rev()
    ts = _now_iso()
    new_ver = existing_version_count + 1
    new_analysis = restored.model_copy(
        update={
            "generatedAt": ts,
            "scopeRevisionId": new_rev,
            "requirements": cleaned_reqs,
        }
    )
    return ProjectVersionSnapshot(
        projectId=new_analysis.projectRequest.id,
        snapshotId=f"SNAP-V{new_ver}-{uuid.uuid4().hex[:6].upper()}",
        versionNumber=new_ver,
        parentSnapshotId=current_analysis.scopeRevisionId,
        restoredFromSnapshotId=restore_snapshot.snapshotId,
        scopeRevisionId=new_rev,
        createdAt=ts,
        versionName=f"V{new_ver} — Restored from V{restore_snapshot.versionNumber}",
        note=f"Restored snapshot {restore_snapshot.snapshotId} without erasing intervening history.",
        sourceDocuments=list(restore_snapshot.sourceDocuments),
        analysis=new_analysis,
        changeCount=0,
        audioUnavailableIds=sorted(set(unavail_ids)),
    )

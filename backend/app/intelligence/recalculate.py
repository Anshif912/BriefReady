"""Deterministic recalculation foundation for adaptive clarification (zero AI calls).

Recomputes requirement statuses, readiness score, dependency blockers, RRPA ranks,
and remaining/follow-up questions purely on the server. Never trusts client-supplied
scores, weights, graph metrics, or risk values. Never fabricates quotes inside rawText.
"""

import re
from datetime import datetime, timezone
from typing import Dict, List

from app.intelligence.engine import ResolveEngine
from app.schemas.contract import (
    AnalysisResult,
    AnswerEvidence,
    ClarificationAnswerUpdate,
    ProjectBrief,
    BriefField,
    BriefListItem,
    ChecklistItem,
    Requirement,
)
from app.utils.security import strip_unsafe_markup

_VAGUE_ONLY_PATTERNS = re.compile(
    r"^(maybe|tbd|to be confirmed|later|not sure|unsure|asap|soon|affordable|tight|"
    r"modern|simple|fast|depends|yes|no|ok|okay|fine|whatever|anything|flexible)\.?$",
    re.I,
)
_VAGUE_HEDGE_WORDS = ("maybe", "not sure", "unsure", "tbd", "probably", "later", "roughly", "to be decided")


def is_answer_sufficiently_specific(answer_text: str) -> bool:
    """Reject empty, single-word, or predominantly vague answers from auto-confirming."""
    cleaned = answer_text.strip()
    if len(cleaned) < 10:
        return False
    if _VAGUE_ONLY_PATTERNS.match(cleaned):
        return False
    lower = cleaned.lower()
    words = lower.split()
    if len(words) <= 5 and any(hedge in lower for hedge in _VAGUE_HEDGE_WORDS):
        return False
    return True


def recalculate_analysis(
    analysis: AnalysisResult,
    answer_updates: List[ClarificationAnswerUpdate],
) -> AnalysisResult:
    """Apply reviewed clarification answers and recompute all Resolve outputs deterministically."""
    now_iso = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    updates_by_req: Dict[str, ClarificationAnswerUpdate] = {
        u.requirementId: u for u in answer_updates
    }

    updated_reqs: List[Requirement] = []
    follow_ups: Dict[str, str] = {}
    recalc_notes: List[str] = []

    for req in analysis.requirements:
        # Ignore any untrusted client-supplied derived metrics by rebuilding from core fields
        clean_req = req.model_copy(
            update={
                "rrpa": None,
                "rrpaScorePlaceholder": None,
                "isCriticalBlocker": False,
                "directDownstreamCount": 0,
                "transitiveDownstreamCount": 0,
                "blockedByIds": [],
            }
        )

        upd = updates_by_req.get(req.id)
        if upd is None:
            updated_reqs.append(clean_req)
            continue

        answer_text = strip_unsafe_markup(upd.answerText).strip()
        if not answer_text:
            # Blank answer leaves requirement unresolved (reopen if previously confirmed via answer)
            if clean_req.clarificationAnswer is not None:
                clean_req = clean_req.model_copy(
                    update={
                        "clarificationAnswer": None,
                        "status": "missing" if clean_req.origin in ("domain_rule", "ai_gap") else "unclear",
                    }
                )
            updated_reqs.append(clean_req)
            continue

        specific = is_answer_sufficiently_specific(answer_text)
        can_confirm = bool(upd.humanConfirmed and specific)

        answer_ev = AnswerEvidence(
            text=answer_text,
            recordedAt=now_iso,
            provenance="client_clarification",
            humanConfirmed=upd.humanConfirmed,
            specificEnough=specific,
        )

        if can_confirm:
            new_status = "confirmed"
            explanation = (
                f"{clean_req.explanation.split(' Clarified via client response')[0].strip()} "
                "Clarified via client response and explicitly confirmed by reviewer (original request unchanged)."
            ).strip()
        else:
            # Keep unresolved (unclear) and generate a concrete follow-up question!
            new_status = "unclear"
            if not specific:
                follow_ups[clean_req.id] = (
                    f"Your answer for '{clean_req.title}' (\"{answer_text[:80]}\") still leaves room "
                    "for interpretation. Can you specify exact numbers, dates, tools, or firm decisions?"
                )
                recalc_notes.append(
                    f"{clean_req.id} remained Unclear because the submitted answer was too vague to confirm."
                )
            else:
                recalc_notes.append(
                    f"{clean_req.id} answer recorded as Unclear pending explicit human confirmation."
                )
            explanation = (
                f"{clean_req.explanation.split(' Client answer recorded')[0].strip()} "
                "Client answer recorded separately; awaiting explicit confirmation before entering confirmed scope."
            ).strip()

        updated_reqs.append(
            clean_req.model_copy(
                update={
                    "status": new_status,
                    "clarificationAnswer": answer_ev,
                    "explanation": explanation,
                }
            )
        )

    # Re-run deterministic Resolve engine (NEVER calls Gemini or Groq; NEVER mutates rawText!)
    resolve_out = ResolveEngine().run(
        raw_text=analysis.projectRequest.rawText,
        project_domain=analysis.projectRequest.projectDomain,
        requirements=updated_reqs,
        candidate_dependencies=analysis.dependencies,
        existing_questions=analysis.questions,
        follow_up_notes_by_req=follow_ups,
        add_domain_gaps=False,
    )

    brief = _rebuild_brief_from_resolved(
        existing_brief=analysis.brief,
        generated_at=now_iso,
        mode=analysis.mode,
        requirements=resolve_out.requirements,
    )

    # Update metadata capabilities transparently while preserving original extraction provenance
    updated_metadata = None
    if analysis.metadata is not None:
        updated_metadata = analysis.metadata.model_copy(
            update={
                "capabilities": analysis.metadata.capabilities.model_copy(
                    update={
                        "readinessScoring": "deterministic_prs_v1",
                        "dependencyIntelligence": "deterministic_networkx_v1",
                        "rrpaRanking": "deterministic_rrpa_v1",
                        "clarificationQuestions": "prioritised_deterministic",
                    }
                ),
            }
        )

    combined_warnings = list(dict.fromkeys([*resolve_out.warnings, *recalc_notes]))
    import uuid as _uuid

    changed = any(
        (old_r.status != new_r.status) or (old_r.clarificationAnswer != new_r.clarificationAnswer)
        for old_r, new_r in zip(
            sorted(analysis.requirements, key=lambda r: r.id),
            sorted(resolve_out.requirements, key=lambda r: r.id),
        )
    ) or len(analysis.requirements) != len(resolve_out.requirements)
    new_rev_id = f"rev-{_uuid.uuid4().hex[:8]}" if changed else (analysis.scopeRevisionId or "rev-1")

    return analysis.model_copy(
        update={
            "schemaVersion": "1.2.0-stage4",
            "generatedAt": now_iso,
            "scopeRevisionId": new_rev_id,
            "requirements": resolve_out.requirements,
            "dependencies": resolve_out.dependencies,
            "dependencyAnalysis": resolve_out.dependency_analysis,
            "questions": resolve_out.questions,
            "readiness": resolve_out.readiness,
            "brief": brief,
            "warnings": combined_warnings,
            "metadata": updated_metadata,
        }
    )


def _rebuild_brief_from_resolved(
    *,
    existing_brief: ProjectBrief,
    generated_at: str,
    mode: str,
    requirements: List[Requirement],
) -> ProjectBrief:
    relevant = [r for r in requirements if not r.excludedFromScore]
    excluded = [r for r in requirements if r.excludedFromScore]
    confirmed = [r for r in relevant if r.status == "confirmed"]
    unresolved = [r for r in relevant if r.status in ("unclear", "missing")]

    def format_detail(r: Requirement, force_unconfirmed: bool = False) -> str:
        if r.status == "confirmed" and not force_unconfirmed:
            if r.clarificationAnswer is not None:
                return f"Confirmed via client clarification: {r.clarificationAnswer.text}"
            return r.description
        return f"To be confirmed ({r.description})"

    def to_items(reqs: List[Requirement], prefix: str, force_unconfirmed: bool = False) -> List[BriefListItem]:
        return [
            BriefListItem(
                id=f"{prefix}-{idx}",
                label=r.title,
                detail=format_detail(r, force_unconfirmed=force_unconfirmed),
                isConfirmed=not force_unconfirmed and r.status == "confirmed",
                isClarified=(not force_unconfirmed and r.status == "confirmed" and r.clarificationAnswer is not None),
                isUserEdited=False,
                sourceRequirementIds=[r.id],
            )
            for idx, r in enumerate(reqs, start=1)
        ]

    confirmed_timeline = [r for r in confirmed if r.category == "timeline"]
    timeline_val = (
        "; ".join(format_detail(r).rstrip(".") for r in confirmed_timeline) + "."
        if confirmed_timeline
        else "To be confirmed"
    )

    overview_default = (
        existing_brief.overview.defaultValue
        if existing_brief.overview.isConfirmed and existing_brief.overview.defaultValue != "To be confirmed"
        else (
            f"Confirmed scope covers: {', '.join(r.title for r in confirmed[:4])}."
            if confirmed
            else "To be confirmed"
        )
    )

    checklist = [
        ChecklistItem(
            id=f"CHK-{idx:02d}",
            label=r.title if r.status == "confirmed" else f"{r.title} (pending {r.relatedQuestionId or 'review'})",
            requirementId=r.id,
            status=r.status,
            completed=False,
        )
        for idx, r in enumerate(
            [r for r in relevant if r.category in ("deliverable", "feature", "responsibility")][:12],
            start=1,
        )
    ]

    excluded_items = [
        BriefListItem(
            id=f"excl-{idx}",
            label=r.title,
            detail=r.description,
            isConfirmed=False,
            isUserEdited=False,
            sourceRequirementIds=[r.id],
        )
        for idx, r in enumerate(excluded, start=1)
    ]

    return ProjectBrief(
        projectTitle=existing_brief.projectTitle,
        generatedAt=generated_at,
        analysisMode=mode,  # type: ignore[arg-type]
        overview=BriefField(
            id="brief-overview",
            label="Project overview",
            value=existing_brief.overview.value if existing_brief.overview.isUserEdited else overview_default,
            defaultValue=overview_default,
            isConfirmed=bool(confirmed) and not existing_brief.overview.provenanceNote,
            isUserEdited=existing_brief.overview.isUserEdited,
            sourceRequirementIds=[r.id for r in confirmed[:4]],
            provenanceNote=(
                existing_brief.overview.provenanceNote
                if existing_brief.overview.defaultValue == overview_default
                else None
            ),
        ),
        objectives=to_items(confirmed[:3], "obj"),
        timeline=BriefField(
            id="brief-timeline",
            label="Target launch timeline",
            value=existing_brief.timeline.value if existing_brief.timeline.isUserEdited else timeline_val,
            defaultValue=timeline_val,
            isConfirmed=bool(confirmed_timeline),
            isUserEdited=existing_brief.timeline.isUserEdited,
            sourceRequirementIds=[r.id for r in confirmed_timeline]
            or [r.id for r in unresolved if r.category == "timeline"],
        ),
        confirmedScope=to_items(confirmed, "scope"),
        deliverables=to_items([r for r in relevant if r.category == "deliverable"], "del"),
        functionalRequirements=to_items([r for r in relevant if r.category in ("feature", "technical", "design")], "func"),
        constraints=to_items([r for r in relevant if r.category in ("constraint", "commercial", "operations")], "con"),
        responsibilities=to_items([r for r in relevant if r.category == "responsibility"], "resp"),
        unresolvedDetails=to_items(unresolved, "unres", force_unconfirmed=True),
        excludedScope=excluded_items,
        deliverablesChecklist=checklist,
    )

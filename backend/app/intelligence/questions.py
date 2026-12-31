"""Deterministic prioritised clarification question generator & deduplicator."""

from typing import Dict, List, Optional, Sequence, Set

from app.intelligence.domain_rules import ConditionalGapRule, infer_topic_key
from app.schemas.contract import ClarificationQuestion, Requirement, RRPABreakdown


def generate_prioritised_questions(
    *,
    requirements: Sequence[Requirement],
    ordered_unresolved_ids: Sequence[str],
    rrpa_by_id: Dict[str, RRPABreakdown],
    downstream_ids: Dict[str, List[str]],
    matched_rules_by_id: Dict[str, ConditionalGapRule],
    existing_questions_by_req: Dict[str, ClarificationQuestion],
    follow_up_notes_by_req: Optional[Dict[str, str]] = None,
) -> List[ClarificationQuestion]:
    """Generate non-technical, deduplicated clarification questions for unresolved items only.

    Confirmed requirements NEVER generate clarification questions.
    """
    req_by_id = {r.id: r for r in requirements}
    questions: List[ClarificationQuestion] = []
    seen_question_signatures: Set[str] = set()
    follow_ups = follow_up_notes_by_req or {}

    rank = 1
    for req_id in ordered_unresolved_ids:
        req = req_by_id.get(req_id)
        if req is None or req.status == "confirmed":
            continue

        rrpa = rrpa_by_id[req_id]
        rule = matched_rules_by_id.get(req_id)
        existing = existing_questions_by_req.get(req_id)
        affected = downstream_ids.get(req_id, [])

        # Prefer targeted follow-up if a previous answer remained vague.
        # For source-grounded items (especially contradictions / ambiguities), preserve the
        # specific extraction question ahead of generic domain-rule templates.
        if req_id in follow_ups:
            q_text = follow_ups[req_id]
            why = "Your previous note was still too vague to confirm scope without rework risk."
            answer_type = "text"
            options: List[str] = []
        elif req.origin == "source" and existing and existing.question.strip():
            q_text = existing.question.strip()
            why = existing.whyItMatters or "Clarifying this item reduces scope ambiguity."
            answer_type = existing.answerType
            options = list(existing.suggestedOptions)
        elif rule and rule.question_template:
            q_text = rule.question_template
            why = rule.why_it_matters or "Clarifying this rule avoids architectural rework."
            answer_type = rule.answer_type
            options = list(rule.suggested_options)
        elif existing and existing.question.strip():
            q_text = existing.question.strip()
            why = existing.whyItMatters or "Clarifying this item reduces scope ambiguity."
            answer_type = existing.answerType
            options = list(existing.suggestedOptions)
        else:
            topic = infer_topic_key(f"{req.title} {req.description}")
            q_text = _build_fallback_question(req, topic)
            why = _build_why_it_matters(req, affected)
            answer_type = "date_or_text" if req.category == "timeline" else (
                "numeric_or_range" if req.category == "commercial" else "text"
            )
            options = []

        # Deduplicate identical/near-identical questions concerning the same decision
        sig = _normalize_signature(q_text)
        if sig in seen_question_signatures:
            continue
        seen_question_signatures.add(sig)

        # Carry forward any recorded client answer without inventing answers
        recorded_answer = req.clarificationAnswer.text if req.clarificationAnswer else ""
        res_status = (
            existing.resolutionStatus
            if existing and existing.resolutionStatus in ("answered", "accepted_sample")
            else ("answered" if recorded_answer.strip() else "unanswered")
        )

        # Stable question identifier anchored to requirement ID so reprioritisation
        # NEVER reassigns an existing ID (e.g. Q-01) to a different requirement!
        stable_q_id = (
            existing.id
            if existing and existing.id.startswith("Q-R")
            else f"Q-{req.id}"
        )

        questions.append(
            ClarificationQuestion(
                id=stable_q_id,
                priorityRank=rank,
                priorityTier=rrpa.tier,
                requirementId=req.id,
                question=q_text,
                whyItMatters=why,
                affectedRequirementIds=affected,
                resolutionStatus=res_status,
                clientAnswer=recorded_answer,
                updatedAt=req.clarificationAnswer.recordedAt if req.clarificationAnswer else None,
                suggestedResolutionNote=rrpa.explanation,
                answerType=answer_type,
                suggestedOptions=options,
                rrpaScore100=rrpa.score100,
                rrpaExplanation=rrpa.explanation,
            )
        )
        rank += 1

    return questions


def _build_fallback_question(req: Requirement, topic: Optional[str]) -> str:
    if req.ambiguityFlags:
        terms = ", ".join(f'"{t}"' for t in req.ambiguityFlags[:4])
        return f"For '{req.title}', can you replace {terms} with concrete examples or measurable criteria?"
    if req.category == "timeline":
        return f"What exact calendar date or milestone applies to '{req.title}'?"
    if req.category == "commercial":
        return f"What specific amount, range, or payment rule applies to '{req.title}'?"
    if req.status == "missing" and topic:
        return f"Please confirm your decision for {topic.replace('_', ' ')} ({req.title})."
    return f"Please clarify the exact expectations and acceptance criteria for '{req.title}'."


def _build_why_it_matters(req: Requirement, affected: List[str]) -> str:
    if affected:
        return (
            f"Affects {len(affected)} downstream requirement(s) ({', '.join(affected[:4])}); "
            "resolving it early prevents rework."
        )
    if req.status == "missing":
        return "Essential decision absent from the original client request."
    return "Eliminates subjective interpretation before development starts."


def _normalize_signature(text: str) -> str:
    return "".join(ch for ch in text.lower() if ch.isalnum() or ch == " ").strip()

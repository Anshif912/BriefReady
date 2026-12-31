"""Deduplication and optional-scope filtering for honest readiness denominators."""

from typing import List, Sequence, Tuple

from app.intelligence.domain_rules import infer_topic_key
from app.schemas.contract import Requirement
from app.utils.text import tokenize_content_words

_OPTIONAL_HINTS = (
    "nice to have",
    "optional suggestion",
    "is optional",
    "attendance optional",
    "future phase",
    "phase 2",
    "phase two",
    "only in phase two",
    "bonus feature",
    "stretch goal",
    "out of scope",
    "not part of the current project",
    "planned eventually",
    "explicitly excluded",
    "exclusion of ",
    "excluded from the current",
    "do not implement",
    "do not want a ",
    "no login, database",
    "no online payments or booking",
)


def is_optional_suggestion(req: Requirement) -> bool:
    """Detect clearly marked optional, future-phase, or explicitly excluded scope items.

    These stay visible in the review and project brief for transparency, while
    being excluded from the PRS numerator/denominator and critical blockers.
    """
    if req.origin == "domain_rule":
        return False
    combined = f"{req.title} {req.description}".lower()
    return any(hint in combined for hint in _OPTIONAL_HINTS)


def jaccard_similarity(text_a: str, text_b: str) -> float:
    tok_a = tokenize_content_words(text_a)
    tok_b = tokenize_content_words(text_b)
    if not tok_a or not tok_b:
        return 0.0
    union = tok_a.union(tok_b)
    return len(tok_a.intersection(tok_b)) / len(union)


def deduplicate_requirements(
    requirements: Sequence[Requirement],
) -> Tuple[List[Requirement], List[str]]:
    """Collapse overlapping duplicate requirements so denominator is never inflated.

    Preserves source-grounded items (`confirmed`/`unclear` with evidence) ahead
    of redundant domain-rule `missing` items covering the same topic.
    """
    kept: List[Requirement] = []
    removed_notes: List[str] = []

    # Process source-backed confirmed/unclear requirements before missing domain rules
    ordered = sorted(
        requirements,
        key=lambda r: (
            0 if r.status == "confirmed" else (1 if r.status == "unclear" else 2),
            0 if r.origin == "source" else 1,
            r.id,
        ),
    )

    for candidate in ordered:
        cand_topic = infer_topic_key(f"{candidate.title} {candidate.description}")
        cand_text = f"{candidate.title} {candidate.description}"
        duplicate_of: Requirement | None = None

        for existing in kept:
            if candidate.category == existing.category:
                if jaccard_similarity(cand_text, f"{existing.title} {existing.description}") >= 0.62:
                    duplicate_of = existing
                    break
            existing_topic = infer_topic_key(f"{existing.title} {existing.description}")
            if (
                cand_topic
                and cand_topic == existing_topic
                and candidate.status == "missing"
                and existing.status in ("confirmed", "unclear", "missing")
                and candidate.category == existing.category
            ):
                duplicate_of = existing
                break

        if duplicate_of is not None:
            removed_notes.append(
                f"Merged duplicate item '{candidate.title}' into '{duplicate_of.title}' ({duplicate_of.id})."
            )
            continue

        kept.append(candidate)

    return kept, removed_notes

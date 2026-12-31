"""Provider-independent post-extraction semantic validation.

Shared by GeminiProvider, GroqProvider, and RuleBasedProvider so secondary
fallback or verbose model output cannot silently mark vague statements or
unresolved conditional configurations as confirmed commitments.

Preserves exact Slide 6 PRS/RRPA formulas untouched and never mutates rawText.
"""

import re
from typing import Dict, List, Optional, Sequence, Tuple

from app.intelligence.deduplication import is_optional_suggestion
from app.schemas.contract import ClarificationQuestion, Evidence, Requirement
from app.utils.evidence import locate_and_verify_quote

# Qualitative adjectives that cannot stand alone as verifiable acceptance criteria
_QUALITATIVE_ADJECTIVES: Tuple[str, ...] = (
    "simple",
    "modern",
    "clean",
    "user-friendly",
    "user friendly",
    "easy to use",
    "easy",
    "fast",
    "quickly",
    "affordable",
    "cheap",
    "scalable",
    "seamless",
    "flexible",
    "premium",
    "sleek",
    "minimalist",
    "intuitive",
    "attractive",
)

# Relative durations that lack a fixed calendar start/launch date
_RELATIVE_DURATION_RE = re.compile(
    r"\b(?:within|in)\s+(?:a\s+few|\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+"
    r"(?:days?|weeks?|months?)\b|\b(?:asap|soon|shortly|as soon as possible)\b",
    re.I,
)

# Explicit calendar anchor (month name + day/year, or ISO YYYY-MM-DD, or numeric date)
_EXPLICIT_CALENDAR_DATE_RE = re.compile(
    r"\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|"
    r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
    r"\s+\d{1,2}(?:,?\s+\d{4})?|"
    r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{4})\b",
    re.I,
)

# Concrete measurable/technical anchors that justify keeping a feature confirmed
_MEASURABLE_ANCHOR_RE = re.compile(
    r"(?:\b\d+\s*(?:ms|s|sec|seconds?|mb|gb|px|%|users?|products?|photos?|photographs?|doctors?|departments?|warehouses?|hours?|minutes?)\b|"
    r"\b(?:wcag|owasp|pci|oauth|jwt|ssl|https|razorpay|stripe|upi|csv|pdf|json|api|tamil|english)\b)",
    re.I,
)

# Unresolved conditional configuration patterns inside confirmed items:
# (regex, companion_title, companion_question, companion_reason)
_CONDITIONAL_CONFIG_RULES: Tuple[Tuple[re.Pattern[str], str, str, str], ...] = (
    (
        re.compile(r"\bselected\s+(?:postal|pin|zip)\s*codes?\b|\bselected\s+areas?\b", re.I),
        "Eligible postal codes for cash on delivery",
        "Which exact postal/PIN codes or service areas should allow cash on delivery, and how will staff maintain that list?",
        "Conditional COD is requested, but the eligible postal/PIN code rules are not yet supplied.",
    ),
    (
        re.compile(r"\b(?:haven'?t|not)\s+decided\b|\bstill\s+being\s+discussed\b|\bundecided\b|\bnot\s+(?:yet\s+)?final(?:ised|ized)?\b|\bnot\s+supplied\b", re.I),
        "Pending policy or integration decision",
        "Can you supply the final decision, rules, or specification referenced as pending in the request?",
        "The clause explicitly notes an undecided policy, format, or integration readiness.",
    ),
    (
        re.compile(r"\bif\s+(?:the\s+)?(?:budget\s+allows|manager\s+approves|approved)\b", re.I),
        "Approval condition for optional feature",
        "What approval threshold or budget limit determines whether this conditional feature enters phase one?",
        "Feature delivery depends on an external approval or budget condition that is still unresolved.",
    ),
    (
        re.compile(r"\bif\s+(?:our\s+)?(?:existing\s+)?[\w\s]{0,24}\s+provides?\s+a\s+(?:suitable\s+)?api\b", re.I),
        "External system API availability verification",
        "Can your team confirm whether the existing system provides an API and share its documentation, or should manual fallback be scoped?",
        "Automated synchronisation is conditional on unverified external API availability.",
    ),
)

_DERIVED_DATE_FINDER_RE = re.compile(
    r"\b(?:(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}|"
    r"\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}|"
    r"\d{4}-\d{2}-\d{2})\b",
    re.I,
)


def _find_qualitative_terms(text: str) -> List[str]:
    lower = text.lower()
    found: List[str] = []
    for term in _QUALITATIVE_ADJECTIVES:
        if " " in term:
            if term in lower and term not in found:
                found.append(term)
        elif re.search(rf"\b{re.escape(term)}\b", lower):
            if term not in found:
                found.append(term)
    return found


def apply_provider_independent_validation(
    *,
    raw_text: str,
    requirements: Sequence[Requirement],
    seed_questions: Sequence[ClarificationQuestion],
) -> Tuple[List[Requirement], List[ClarificationQuestion]]:
    """Apply deterministic ambiguity & conditional-config guards shared by ALL providers."""
    updated: List[Requirement] = []
    questions: List[ClarificationQuestion] = list(seed_questions)
    existing_q_reqs = {q.requirementId for q in questions}
    existing_titles_lower = [r.title.lower() for r in requirements]
    pending_companions: List[Tuple[Requirement, ClarificationQuestion]] = []
    next_idx = len(requirements) + 1

    # Detect existing unresolved requirements touching conditional config topics to avoid duplicates
    unresolved_corpus = " ".join(
        f"{r.title} {r.description}".lower()
        for r in requirements
        if r.status in ("unclear", "missing")
    )

    for req in requirements:
        # Leave optional/excluded items untouched (they are excluded from PRS separately)
        if is_optional_suggestion(req):
            updated.append(req)
            continue

        if req.status != "confirmed":
            updated.append(req)
            continue

        combined = f"{req.title}. {req.description}"
        ev_text = " ".join(e.quote for e in req.evidence)
        full_check = f"{combined} {ev_text}"
        changed_status = False
        new_flags = list(req.ambiguityFlags)
        new_explanation = req.explanation
        new_question: Optional[str] = None
        new_why: Optional[str] = None

        # 1. Qualitative-only design/UX/NFR guard (e.g. Groq marking "simple interface" confirmed)
        qual_terms = _find_qualitative_terms(combined)
        has_measurable = bool(_MEASURABLE_ANCHOR_RE.search(combined))
        content_word_count = len(re.findall(r"[A-Za-z0-9]+", req.description))
        is_pure_qualitative = bool(qual_terms) and not has_measurable and (
            req.category == "design"
            or content_word_count <= 9
            or re.match(r"^(?:a|an|the)?\s*(?:simple|modern|clean|fast|scalable|affordable|user[- ]friendly|easy)", req.title.strip(), re.I) is not None
        )
        # Do NOT downgrade explicit core deliverables/features with concrete verbs beyond the adjective
        explicit_action = bool(
            re.search(
                r"\b(register|login|checkout|browse|upload|export|scan|synchroni[sz]e|book|reserve|send|notify|gallery|biography|contact form|home page)\b",
                req.description,
                re.I,
            )
        )
        if is_pure_qualitative and not (req.category in ("deliverable", "feature") and explicit_action):
            changed_status = True
            for t in qual_terms:
                if t not in new_flags:
                    new_flags.append(t)
            joined = ", ".join(f'"{t}"' for t in qual_terms[:4])
            new_explanation = (
                f"{req.explanation} Downgraded from Confirmed by provider-independent validation: "
                f"subjective phrasing ({joined}) lacks measurable acceptance criteria."
            ).strip()
            new_question = f"Can you replace subjective terms ({joined}) for '{req.title}' with measurable targets or reference examples?"
            new_why = "Subjective adjectives cannot be verified consistently without agreed criteria."

        # 2. Relative timeline without fixed calendar date (e.g. "within six weeks", "ASAP")
        if not changed_status and req.category == "timeline":
            has_rel = bool(_RELATIVE_DURATION_RE.search(full_check))
            has_cal = bool(_EXPLICIT_CALENDAR_DATE_RE.search(full_check))
            if has_rel and not has_cal:
                # Allow relative timing ONLY when explicitly anchored to another explicit date in raw_text
                # (e.g. "two weeks prior to the event" when "February 20, 2027" is stated in request)
                anchored_to_event_date = bool(
                    re.search(r"\b(?:prior to|before)\s+(?:the\s+)?event\b", full_check, re.I)
                    and _EXPLICIT_CALENDAR_DATE_RE.search(raw_text)
                )
                if not anchored_to_event_date:
                    changed_status = True
                    if "relative timeline" not in new_flags:
                        new_flags.append("relative timeline")
                    new_explanation = (
                        f"{req.explanation} Downgraded from Confirmed by provider-independent validation: "
                        "relative duration lacks a fixed start or calendar delivery date."
                    ).strip()
                    new_question = f"What exact calendar start date or delivery milestone anchors '{req.title}'?"
                    new_why = "Relative durations cannot be scheduled or verified without a fixed date."

        if changed_status:
            updated.append(
                req.model_copy(
                    update={
                        "status": "unclear",
                        "ambiguityFlags": new_flags,
                        "explanation": new_explanation,
                    }
                )
            )
            if new_question and req.id not in existing_q_reqs:
                questions.append(
                    ClarificationQuestion(
                        id=f"Q-SEED-{req.id}",
                        priorityRank=req.priorityRank,
                        priorityTier="medium",
                        requirementId=req.id,
                        question=new_question,
                        whyItMatters=new_why or "Clarifies subjective scope before development.",
                    )
                )
                existing_q_reqs.add(req.id)
            continue

        # 3. Conditional configuration integrity (preserve confirmed capability + flag unresolved config!)
        updated.append(req)
        for pattern, comp_title, comp_q, comp_why in _CONDITIONAL_CONFIG_RULES:
            match = pattern.search(full_check)
            if not match:
                continue
            # Skip if an unresolved item already addresses the same conditional config
            key_tokens = [w for w in re.findall(r"[a-z]+", comp_title.lower()) if len(w) >= 5][:2]
            if any(comp_title.lower() in t for t in existing_titles_lower):
                continue
            if key_tokens and all(tok in unresolved_corpus for tok in key_tokens):
                continue

            snippet = match.group(0).strip()
            verified = locate_and_verify_quote(
                raw_text=raw_text,
                quote=snippet,
                title=comp_title,
                description=comp_why,
            )
            comp_id = f"R-{next_idx:02d}"
            next_idx += 1
            ev_list: List[Evidence] = []
            if verified is not None:
                ev_list.append(
                    Evidence(
                        id=f"EV-COND-{next_idx}",
                        quote=verified.quote,
                        startOffset=verified.start_utf16,
                        endOffset=verified.end_utf16,
                        ambiguityTerms=[snippet],
                        note="Conditional configuration flagged separately from confirmed capability.",
                        offsetVerified=True,
                        supportCheck=verified.support_check,
                    )
                )
            existing_titles_lower.append(comp_title.lower())
            unresolved_corpus += f" {comp_title.lower()} {comp_why.lower()}"
            comp_req = Requirement(
                id=comp_id,
                title=comp_title,
                category="commercial" if "postal" in comp_title.lower() else req.category,
                status="unclear",
                description=comp_why,
                evidence=ev_list,
                explanation=f"{comp_why} Confirmed capability ({req.id}) remains intact; unresolved rule separated for client confirmation.",
                ambiguityFlags=[snippet],
                relatedQuestionId=None,
                origin="source" if ev_list else "domain_rule",
                priorityRank=next_idx,
                priorityTier="high",
                isCriticalBlocker=False,
                missingRuleSource=None,
            )
            comp_q_obj = ClarificationQuestion(
                id=f"Q-SEED-{comp_id}",
                priorityRank=next_idx,
                priorityTier="high",
                requirementId=comp_id,
                question=comp_q,
                whyItMatters=comp_why,
            )
            pending_companions.append((comp_req, comp_q_obj))
            break

    for comp_req, comp_q_obj in pending_companions:
        updated.append(comp_req)
        questions.append(comp_q_obj)

    return updated, questions


def detect_derived_date_note(overview_text: str, raw_text: str) -> Optional[str]:
    """Return a provenance disclosure if the overview contains a calendar date not verbatim in raw_text."""
    if not overview_text.strip():
        return None
    raw_lower = raw_text.lower()
    derived: List[str] = []
    for match in _DERIVED_DATE_FINDER_RE.finditer(overview_text):
        date_str = match.group(0).strip()
        if date_str.lower() not in raw_lower and date_str not in derived:
            derived.append(date_str)
    if not derived:
        return None
    joined = ", ".join(derived[:2])
    return f"Calculated / inferred date ({joined}) — derived from relative timing, not stated verbatim in the original request. Confirm in writing with the client."

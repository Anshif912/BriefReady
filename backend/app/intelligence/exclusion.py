"""Semantic active-scope membership classifier (separate from evidence certainty).

Crucial distinction:
    A client saying "Exclude mobile applications from phase one" is **Confirmed**
    evidence (`status="confirmed"`) that belongs **outside** active delivery scope
    (`scopeMembership="excluded"`, `excludedFromScore=True`).

    Conversely, "Exclude inactive users from the customer export" is a functional
    filtering constraint inside an **active** requirement (`scopeMembership="active"`,
    `excludedFromScore=False`).

Supports English, Hindi (Devanagari), Tamil, Hinglish, and Tanglish cues without
naive keyword-only removal. Never removes `origin="domain_rule"` requirements.
"""

import re
from typing import Literal, Optional, Tuple

from app.schemas.contract import Requirement

ScopeMembership = Literal[
    "active",
    "conditional_active",
    "excluded",
    "optional_unapproved",
    "future_phase",
    "unresolved_membership",
]

# Functional data-filtering constraints inside active requirements — NEVER mark these excluded!
_DATA_FILTER_CONSTRAINT_RE = re.compile(
    r"\b(?:exclude|excluding|filter\s+out|omit|hide|remove|skip|ignore)\s+"
    r"(?:all\s+|any\s+|the\s+)?"
    r"(?:inactive|deleted|archived|expired|duplicate|duplicates|spam|test|draft|"
    r"cancelled|canceled|blocked|suspended|banned|invalid|empty|zero|sold[- ]out|"
    r"out[- ]of[- ]stock|pending|unverified|guest|unpaid|bots?|automated)\b"
    r".{0,40}\b(?:from|in|out\s+of|during|on)\b",
    re.I,
)

# Contrastive connectors indicating a mixed clause (e.g., "X excluded, but Y mandatory")
_CONTRAST_SPLIT_RE = re.compile(
    r"\s*(?:,?\s*\b(?:but|however|whereas|yet|although|though)\b|परंतु|लेकिन|किन्तु|ஆனால்)\s*",
    re.I,
)

_ACTIVE_MANDATE_RE = re.compile(
    r"\b(?:is\s+mandatory|are\s+mandatory|must\s+be|is\s+required|are\s+required|"
    r"should\s+be\s+included|remains?\s+required|remains?\s+in\s+scope|still\s+required|"
    r"mobile[- ]responsive|responsive\s+web)\b|"
    r"(?:अनिवार्य|जरूरी है|ज़रूरी है|अवश्य)|(?:கட்டாயம்|அவசியம்)",
    re.I,
)

# Future-phase patterns (EN, HI, TA, Hinglish, Tanglish)
_FUTURE_PHASE_RE = re.compile(
    r"\b(?:phase\s*(?:2|two|ii|3|three)|future\s+phase|next\s+phase|later\s+phase|"
    r"planned\s+eventually|maybe\s+(?:considered\s+)?in\s+phase\s*(?:2|two)|"
    r"post[- ]launch|v2\.0?\s+roadmap|deferred\s+to\s+phase)\b|"
    r"(?:चरण\s*(?:दो|2)|दूसरे\s+चरण|अगले\s+चरण|भविष्य\s+के\s+चरण|phase\s*2\s*mein)|"
    r"(?:கட்டம்\s*(?:இரண்டு|2)|இரண்டாம்\s+கட்டம்|அடுத்த\s+கட்டம்|phase\s*2\s*la)",
    re.I,
)

# Optional / unapproved scope suggestions (distinct from explicit prohibitions)
_OPTIONAL_RE = re.compile(
    r"\b(?:nice\s+to\s+have|optional\s+suggestion|optional\s+feature|is\s+optional|"
    r"are\s+optional|attendance\s+optional|bonus\s+feature|stretch\s+goal|"
    r"optional\s+(?:if|for|when|add[- ]on)|may\s+be\s+considered|if\s+desired|"
    r"might\s+also\s+need.{0,25}if\s+(?:the\s+)?budget\s+allows)\b|"
    r"(?:वैकल्पिक\s+है|यदि\s+बजट\s+हो\s+तो\s+वैकल्पिक)|(?:விருப்பத்தேர்வு|பட்ஜெட்\s+இருந்தால்\s+மட்டும்)",
    re.I,
)

# Conditional active requirements (stay in active denominator, flagged conditional)
_CONDITIONAL_ACTIVE_RE = re.compile(
    r"\b(?:required\s+only\s+if|only\s+when\s+(?:the\s+)?client\s+approves|"
    r"only\s+if\s+(?:the\s+)?(?:client|manager|stakeholder)\s+approves|"
    r"depends\s+on\s+whether.{0,40}provides?\s+(?:an?\s+)?api|"
    r"conditional\s+(?:on|upon)|available\s+only\s+(?:for|in)\s+selected|"
    r"only\s+if\s+additional\s+cost\s+is\s+approved)\b|"
    r"(?:केवल\s+तभी\s+जब|मंजूरी\s+मिलने\s+पर\s+ही)|(?:ஒப்புதல்\s+அளித்தால்\s+மட்டும்|தேர்ந்தெடுக்கப்பட்ட)",
    re.I,
)

# Explicit scope exclusion patterns (EN, HI, TA, Hinglish, Tanglish)
_EXPLICIT_EXCLUSION_TITLE_RE = re.compile(
    r"^(?:excluded?|exclusion\s+of|no\s+(?:mobile|login|user\s+account|database|online\s+payment|"
    r"online\s+ordering|online\s+consultation|chatbot|app|backend|payments?)|"
    r"out[- ]of[- ]scope)\b",
    re.I,
)

_EXPLICIT_EXCLUSION_BODY_RE = re.compile(
    r"\b(?:explicitly\s+excluded|excluded\s+from\s+(?:the\s+)?(?:current|initial|phase\s*(?:1|one)|mvp|scope|booking|project)|"
    r"exclude\s+(?:mobile|native\s+app|online\s+consultation|online\s+ordering|user\s+account|login|database|chatbot|payment).{0,30}(?:phase\s*(?:1|one)|initial|current|mvp|scope)?|"
    r"exclusion\s+of\s+|out\s+of\s+scope|"
    r"not\s+(?:part\s+of|included\s+in|in\s+scope\s+for)\s+(?:the\s+)?(?:current|initial|phase\s*(?:1|one)|mvp|clinic|booking|project|system)|"
    r"is\s+not\s+included|are\s+not\s+included|is\s+excluded|are\s+excluded|"
    r"should\s+not\s+(?:use|be\s+built|be\s+included)|"
    r"do\s+not\s+(?:want|build|implement|include)\s+(?:a|an|any)?\s*(?:mobile|native|user\s+account|login|database|chatbot|online\s+payment|online\s+ordering|online\s+consultation)|"
    r"not\s+(?:required|needed)\s+(?:for|in)\s+(?:phase\s*(?:1|one)|mvp|initial|v1)|"
    r"no\s+login,\s*database|no\s+online\s+payments?\s+or\s+booking|"
    r"not\s+part\s+of\s+the\s+current\s+project)\b|"
    r"(?:बहिष्कृत|शामिल\s+नहीं|आवश्यक\s+नहीं|जरूरी\s+नहीं|ज़रूरी\s+नहीं|नहीं\s+चाहिए|nahi\s+chahiye|nahin\s+chahiye)|"
    r"(?:விலக்கப்பட்டுள்ளது|விலக்க|சேர்க்கப்படவில்லை|இல்லை|வேண்டாம்|தேவையில்லை|தேவை\s+இல்லை|vendaam|thevai\s+illai)",
    re.I,
)

# Standalone HI/TA negation words can legitimately appear in *active* requirements like
# "கணக்கு இல்லாமல்" (without account -> guest checkout) or "बिना लॉगिन" (without login -> guest checkout)!
_GUEST_CHECKOUT_POSITIVE_RE = re.compile(
    r"\b(?:guest\s+checkout|without\s+(?:creating\s+)?(?:an?\s+)?accounts?|book(?:ing)?\s+without\s+login)\b|"
    r"(?:बिना\s+लॉगिन|बिना\s+खाते|गेस्ट\s+चेकआउट)|(?:கணக்கு\s+இல்லாமல்|உள்நுழையாமல்)",
    re.I,
)


def classify_scope_membership(req: Requirement) -> Tuple[ScopeMembership, str]:
    """Classify a requirement's active scope membership deterministically.

    Returns `(scope_membership, short_reason)`.
    Only `active`, `conditional_active`, and `unresolved_membership` participate
    in the active PRS denominator. `excluded`, `optional_unapproved`, and
    `future_phase` remain visible in the dedicated scope-boundary section.
    """
    if req.origin == "domain_rule":
        return "active", "Domain-rule gap inside active project scope."

    title = (req.title or "").strip()
    desc = (req.description or "").strip()
    combined = f"{title}. {desc}".strip()

    # 1. Counterexample guard: functional data-filtering constraint stays ACTIVE
    if _DATA_FILTER_CONSTRAINT_RE.search(combined) and not _EXPLICIT_EXCLUSION_TITLE_RE.search(title):
        return "active", "Functional filtering constraint inside an active requirement."

    # 2. Positive guest checkout / account-free booking capability stays ACTIVE
    #    (even though quote/desc contains 'without creating an account' / 'இல்லாமல்'!)
    if _GUEST_CHECKOUT_POSITIVE_RE.search(combined) and not _EXPLICIT_EXCLUSION_TITLE_RE.search(title):
        if re.search(r"\b(?:guest|book|checkout|order|purchase|appointment)\b", title, re.I):
            return "active", "Explicit account-free guest capability inside active scope."

    # 3. Mixed contrastive clause handling (e.g., "X excluded, but Y mandatory")
    if _CONTRAST_SPLIT_RE.search(desc):
        parts = _CONTRAST_SPLIT_RE.split(desc)
        # If the title explicitly signals mandatory/responsive side, keep active
        if _ACTIVE_MANDATE_RE.search(title):
            return "active", "Active mandatory clause separated from contrastive exclusion."
        if not _EXPLICIT_EXCLUSION_TITLE_RE.search(title):
            active_score = max(
                (_subject_overlap_score(title, p) for p in parts if _ACTIVE_MANDATE_RE.search(p)),
                default=0,
            )
            excl_score = max(
                (_subject_overlap_score(title, p) for p in parts if _EXPLICIT_EXCLUSION_BODY_RE.search(p)),
                default=0,
            )
            if active_score > 0 and active_score > excl_score:
                return "active", "Active mandatory clause separated from contrastive exclusion."

    # 4. Future-phase check (takes precedence over generic optional wording)
    if _FUTURE_PHASE_RE.search(combined):
        # If the sentence explicitly states "excluded from phase one" AND title is the excluded item
        if _EXPLICIT_EXCLUSION_TITLE_RE.search(title):
            return "excluded", "Explicitly excluded from the current phase."
        return "future_phase", "Deferred to a future phase outside current delivery scope."

    # 5. Conditional active requirement (stays in active denominator!)
    if _CONDITIONAL_ACTIVE_RE.search(combined) and not _EXPLICIT_EXCLUSION_TITLE_RE.search(title):
        # Distinguish "optional if budget allows" vs "required only if client approves cost"
        if _OPTIONAL_RE.search(combined) and not re.search(r"\brequired\s+only\s+if\b", combined, re.I):
            return "optional_unapproved", "Optional conditional item awaiting budget/approval decision."
        return "conditional_active", "Active requirement conditional on client approval or integration availability."

    # 6. Optional / unapproved scope item
    if _OPTIONAL_RE.search(combined):
        return "optional_unapproved", "Explicitly optional / unapproved suggestion outside committed scope."

    # 7. Explicit exclusion (title lead-in OR strong body pattern)
    if _EXPLICIT_EXCLUSION_TITLE_RE.search(title) or _EXPLICIT_EXCLUSION_BODY_RE.search(combined):
        # Guard against "mobile-responsive website" being falsely dropped when body mentions "no mobile app"
        if (
            re.search(r"\b(?:mobile[- ]responsive|responsive\s+(?:web|site|design|layout))\b", title, re.I)
            and not _EXPLICIT_EXCLUSION_TITLE_RE.search(title)
        ):
            return "active", "Mobile-responsive web requirement remains active."
        # Guard against Hindi/Tamil standalone 'இல்லை' / 'नहीं' inside undecided policy descriptions ("payment method not decided yet")
        if not _EXPLICIT_EXCLUSION_TITLE_RE.search(title) and _is_undecided_not_excluded(combined):
            return "active", "Undecided requirement inside active scope (not an exclusion)."
        return "excluded", "Explicitly excluded from active implementation scope."

    return "active", "Active in-scope requirement."


def is_excluded_membership(membership: ScopeMembership) -> bool:
    return membership in ("excluded", "optional_unapproved", "future_phase")


def _subject_overlap_score(title: str, clause: str) -> int:
    t_words = {
        w for w in re.findall(r"[a-z]{3,}", title.lower())
        if w not in {"with", "from", "that", "this", "must", "have", "phase", "feature", "the", "and", "for"}
    }
    if not t_words:
        return 0
    c_low = clause.lower()
    hits = 0
    for w in t_words:
        # Match stem prefixes (e.g. 'application' <-> 'app', 'authentication' <-> 'auth')
        if w in c_low or (len(w) >= 6 and w[:5] in c_low):
            hits += 1
    return hits


def _is_undecided_not_excluded(text: str) -> bool:
    """True when Hindi/Tamil negation simply means 'not decided yet' rather than 'excluded'."""
    return bool(
        re.search(
            r"(?:मुद्द[ाे]|निर्णय\s+नहीं|तय\s+नहीं|अभी\s+तय\s+नहीं|முடிவு\s+செய்யவில்லை|தீர்மானிக்கப்படவில்லை|முடிவாகவில்லை|"
            r"\b(?:not\s+decided|not\s+finalized|not\s+finalised|undecided|not\s+supplied|not\s+specified|not\s+yet\s+known|don'?t\s+know)\b)",
            text,
            re.I,
        )
    )

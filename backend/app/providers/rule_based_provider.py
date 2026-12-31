"""Deterministic Python emergency fallback engine (zero external AI dependency).

Uses clause segmentation, explicit requirement regexes, deadline/budget patterns,
ambiguity dictionaries (English + common Tamil cues), and basic domain-aware
checklists. Clearly labelled `rule_based`; never pretends to match LLM accuracy.
"""

import json
import re
from typing import Dict, List, Optional, Set, Tuple

from app.providers.base import BaseExtractionProvider, RawProviderResult
from app.schemas.contract import RequirementCategory, RequirementStatus
from app.utils.security import detect_injection_signals
from app.utils.text import detect_language, infer_domain, segment_clauses

AMBIGUITY_TERMS: List[Tuple[str, str]] = [
    ("modern", "Subjective visual adjective lacking concrete references."),
    ("simple", "Unmeasured simplicity target; scope could vary widely."),
    ("user-friendly", "Subjective usability phrase lacking acceptance criteria."),
    ("user friendly", "Subjective usability phrase lacking acceptance criteria."),
    ("fast", "Performance adjective without measurable load-time threshold."),
    ("quickly", "Performance adjective without measurable load-time threshold."),
    ("premium", "Subjective visual adjective lacking concrete brand references."),
    ("asap", "Urgent relative timing without a calendar deadline."),
    ("secure", "Security requirement without compliance or auth specification."),
    ("scalable", "Scalability expectation without traffic or growth targets."),
    ("affordable", "Cost descriptor without a numeric budget ceiling."),
    ("tight", "Budget pressure mentioned without an exact spending cap."),
    ("maybe", "Tentative wording leaves scope or timing unconfirmed."),
    ("soon", "Relative timing phrase without a target date."),
    ("in a few weeks", "Imprecise schedule lacking a fixed delivery date."),
    ("few days", "Imprecise schedule lacking a fixed delivery date."),
    ("easy", "Subjective usability/maintenance claim without workflow detail."),
    ("clean", "Subjective aesthetic term without design references."),
    ("warm", "Subjective brand tone needing visual examples."),
    ("seamless", "Unmeasurable integration expectation."),
    ("flexible", "Open-ended requirement lacking concrete boundaries."),
    ("good", "Unmeasurable quality expectation."),
    ("nice", "Unmeasurable aesthetic expectation."),
    ("best", "Subjective quality expectation."),
    ("haven't decided", "Decision explicitly marked as not yet finalised."),
    ("not decided", "Decision explicitly marked as not yet finalised."),
    ("still being discussed", "Policy or requirement is still under discussion."),
    ("not final", "Milestone or detail explicitly marked as not final."),
    ("undecided", "Policy or option remains undecided."),
    ("not supplied", "Required specification or format has not been supplied."),
    ("not been finalised", "Dependency or catalogue has not been finalised."),
    ("not been finalized", "Dependency or catalogue has not been finalized."),
    ("விரைவில்", "Tamil timing cue meaning 'soon' without a calendar date."),
    ("அழகான", "Tamil visual adjective meaning 'beautiful' without concrete references."),
    ("எளிதாக", "Tamil usability cue meaning 'easily' without workflow specification."),
    ("வேகமாக", "Tamil performance cue meaning 'fast' without measurable targets."),
]

_DELIVERABLE_RE = re.compile(
    r"\b(website|web app|mobile app|ios|android|landing page|dashboard|portal|store|shop|"
    r"catalogue|catalog|menu|contact page|booking system|admin panel|cms|report|api|"
    r"portfolio|checkout|form|login|signup|authentication|search|inventory|lms|quiz|course|"
    r"app|platform|integration)\b|இணையதளம்|செயலி|தளம்|பட்டியல்|படிவம்|முகப்பு",
    re.I,
)

_DEADLINE_RE = re.compile(
    r"\b(deadline|launch|live by|deliver|delivery date|due|timeline|release|milestone|"
    r"before\s+\w+|by\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|next\s+\w+|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}))\b|"
    r"\b(asap|in a few weeks|few days|next month|next week)\b|காலக்கெடு|விரைவில்",
    re.I,
)

_EXPLICIT_DATE_RE = re.compile(
    r"(\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|"
    r"\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,?\s+\d{4})?\b|"
    r"\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+\d{4})?\b)",
    re.I,
)

_BUDGET_RE = re.compile(
    r"(\$|₹|€|£|\busd\b|\binr\b|\brs\.?\b|\bbudget\b|\bcost\b|\bpricing\b|\baffordable\b|\bdelivery charges\b|பட்ஜெட்|விலை|செலவு)",
    re.I,
)

_NEGATION_CLAUSE_RE = re.compile(
    r"\b(do not want|do not implement|don't want|don't implement|no login,|excluded from|phase two only|only in phase two)\b",
    re.I,
)

_EXPLICIT_AMOUNT_RE = re.compile(
    r"(?:[$₹€£]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|l|lakhs?|crores?))?\b|\b\d[\d,]*(?:\.\d+)?\s?(?:usd|inr|eur|gbp|rs\.?|lakhs?|thousand)\b)",
    re.I,
)

_RESPONSIBILITY_RE = re.compile(
    r"\b(we will provide|we already have|our team will|client will|you will|developer will|"
    r"staff to update|owner|hosting|domain|copywriting|photos ready|logo ready|we'll send|we provide)\b|"
    r"நாங்கள்\s+வழங்குவோம்",
    re.I,
)

_REQUIREMENT_CUE_RE = re.compile(
    r"\b(need|needs|must|should|require|requires|required|want|wants|include|includes|"
    r"support|allow|enable|build|create|develop|add|show|display|track|export|send|notify|accept|book)\b|"
    r"வேண்டும்|வேணும்|தேவை",
    re.I,
)

_CONTRADICTION_PAIRS = [
    (re.compile(r"\bno login\b|\bwithout (?:login|accounts?|auth)", re.I),
     re.compile(r"\buser accounts?\b|\blogin required\b|\bpersonal dashboards?\b|\bsave (?:their )?history\b", re.I),
     "Potential contradiction: request mentions no login/accounts alongside account-dependent features."),
    (re.compile(r"\bno backend\b|\bstatic only\b|\bstatic website\b", re.I),
     re.compile(r"\bpayments?\b|\bdatabase\b|\breal-?time\b|\badmin panel\b|\blogin\b|\bbooking\b", re.I),
     "Potential contradiction: static/no-backend phrasing conflicts with dynamic server-side features."),
    (re.compile(r"\bonly pickup\b|\bpickup only\b|\bno delivery\b", re.I),
     re.compile(r"\bhome delivery\b|\bdelivery tracking\b|\bcourier\b", re.I),
     "Potential contradiction: pickup-only wording appears alongside delivery requirements."),
    (re.compile(r"\blow budget\b|\bzero cost\b|\bfree hosting\b|\btight budget\b", re.I),
     re.compile(r"\bcustom (?:ios and android|native)\b|\bai chatbot\b|\benterprise\b|\bpayment gateway\b", re.I),
     "Potential scope/budget tension: tight or low-budget framing alongside complex features."),
]

# Basic domain checklists: (keyword_group_checked, missing_title, category, question, reason)
DOMAIN_CHECKLISTS: Dict[str, List[Tuple[List[str], str, RequirementCategory, str, str]]] = {
    "ecommerce": [
        (["payment", "stripe", "razorpay", "upi", "pay on pickup", "cod", "paypal", "கட்டணம்"],
         "Payment collection method and gateway",
         "commercial",
         "Which payment methods must be supported at launch (online gateway, UPI, cash on pickup)?",
         "Basic e-commerce rule: payment handling was not stated in the request."),
        (["shipping", "delivery", "pickup", "fulfilment", "fulfillment", "courier", "cancellation"],
         "Fulfilment rules, delivery scope, and cancellations",
         "operations",
         "What are the delivery/pickup rules, lead times, capacity limits, and cancellation policy?",
         "Basic e-commerce rule: fulfilment policy was not specified."),
        (["tax", "gst", "invoice", "receipt"],
         "Tax, invoicing, and receipt expectations",
         "commercial",
         "Should prices include tax/GST, and are automated invoices or receipts required?",
         "Basic e-commerce rule: tax/receipt rules were omitted."),
        (["domain", "hosting", "ssl", "dns"],
         "Domain and hosting ownership",
         "responsibility",
         "Do you already own a domain name and hosting account, and who manages renewals?",
         "General delivery rule: hosting and domain ownership were not specified."),
    ],
    "restaurant_booking": [
        (["capacity", "seats", "tables", "slot", "party size", "time slot"],
         "Table capacity, party sizes, and booking windows",
         "operations",
         "How many tables/seats are available per slot, and what are the allowed party sizes?",
         "Basic booking rule: capacity constraints were not stated."),
        (["cancel", "no-show", "deposit", "refund"],
         "Cancellation, modification, and no-show policy",
         "operations",
         "Can diners cancel or reschedule bookings, and are deposits required for large groups?",
         "Basic booking rule: cancellation rules were omitted."),
        (["sms", "email", "whatsapp", "confirmation", "notification"],
         "Booking confirmation and reminder channel",
         "technical",
         "How should diners and staff receive booking confirmations (email, SMS, WhatsApp, or dashboard)?",
         "Basic booking rule: notification channel was not specified."),
    ],
    "education_platform": [
        (["role", "teacher", "instructor", "student", "admin"],
         "User roles and permissions matrix",
         "feature",
         "Which user roles exist (student, instructor, admin) and what can each role manage?",
         "Basic education platform rule: access roles were not detailed."),
        (["video", "hosting", "pdf", "storage", "scorm"],
         "Learning content hosting and media format",
         "technical",
         "What content formats must be supported (uploaded video, PDFs, quizzes) and where will files be hosted?",
         "Basic education platform rule: media format/storage was omitted."),
        (["payment", "subscription", "free", "fee", "certificate"],
         "Pricing model, access rules, and certification",
         "commercial",
         "Are courses free, one-time paid, or subscription-based, and are completion certificates needed?",
         "Basic education platform rule: monetisation and certificate rules were omitted."),
    ],
    "portfolio": [
        (["case stud", "project count", "number of projects", "bio", "copy", "photos"],
         "Content readiness and number of portfolio items",
         "responsibility",
         "How many projects/case studies will launch, and who supplies final copy and photography?",
         "Basic portfolio rule: content inventory and ownership were not stated."),
        (["domain", "hosting", "cms", "update"],
         "Domain, hosting, and future editing workflow",
         "operations",
         "Do you need to add projects yourself via a CMS, and do you already own a domain?",
         "Basic portfolio rule: hosting and editing expectations were omitted."),
    ],
    "inventory_management": [
        (["barcode", "qr", "sku", "csv", "import", "export"],
         "Data import, SKU schema, and barcode requirements",
         "technical",
         "Do existing SKUs/spreadsheets need importing, and is barcode/QR scanning required?",
         "Basic inventory rule: data model and migration needs were omitted."),
        (["role", "staff", "warehouse", "branch", "multi-location"],
         "Locations, user roles, and audit trail",
         "operations",
         "Will this track a single store or multiple warehouses, and what staff permissions are needed?",
         "Basic inventory rule: location and permission scope were omitted."),
        (["alert", "reorder", "low stock", "threshold"],
         "Low-stock alerts and restock rules",
         "feature",
         "Should the system trigger low-stock alerts or purchase-order suggestions, and via which channel?",
         "Basic inventory rule: reorder notification rules were omitted."),
    ],
    "mobile_app": [
        (["ios", "android", "both", "cross-platform", "flutter", "react native"],
         "Target mobile platforms and OS versions",
         "technical",
         "Should the first release target Android, iOS, or both (and are minimum OS versions required)?",
         "Basic mobile app rule: platform target was not explicitly locked."),
        (["offline", "sync", "push notification", "camera", "gps"],
         "Offline behaviour and device permissions",
         "feature",
         "Does the app need offline support, push notifications, or device hardware access?",
         "Basic mobile app rule: native device capabilities were omitted."),
        (["play store", "app store", "developer account", "release"],
         "App store publishing and account ownership",
         "responsibility",
         "Do you already own Google Play and Apple Developer accounts for store submission?",
         "Basic mobile app rule: store account ownership was omitted."),
    ],
    "general_software": [
        (["deadline", "launch", "date", "timeline", "week", "month", "காலக்கெடு"],
         "Confirmed target deadline and milestones",
         "timeline",
         "What is the target delivery date and are there interim review milestones?",
         "General delivery rule: no concrete delivery date was found."),
        (["budget", "cost", "price", "usd", "inr", "$", "₹", "பட்ஜெட்"],
         "Budget range and ongoing cost expectations",
         "commercial",
         "What is the expected build budget range and ongoing hosting/maintenance limit?",
         "General delivery rule: no budget limit was found."),
    ],
}


class RuleBasedProvider(BaseExtractionProvider):
    """Deterministic local fallback requiring zero API keys or external calls."""

    provider_id = "deterministic_rules"
    mode = "rule_based"
    model_name = "deterministic-rules-v1"

    def is_configured(self) -> bool:
        return True

    async def extract_raw(
        self,
        project_name: str,  # noqa: ARG002
        raw_text: str,
        timeout_seconds: float,  # noqa: ARG002
        repair_feedback: Optional[str] = None,  # noqa: ARG002
    ) -> RawProviderResult:
        payload = self._extract_payload(raw_text)
        return RawProviderResult(
            provider=self.provider_id,
            mode=self.mode,
            model_used=self.model_name,
            raw_json_text=json.dumps(payload, ensure_ascii=False),
        )

    def _extract_payload(self, raw_text: str) -> Dict[str, object]:
        lower_text = raw_text.lower()
        domain = infer_domain(raw_text)
        language = detect_language(raw_text)
        clauses = segment_clauses(raw_text)
        injection_hits = detect_injection_signals(raw_text)

        requirements: List[Dict[str, object]] = []
        notes: List[str] = [
            "Generated by deterministic Python rules (limited accuracy compared to AI extraction; human review required)."
        ]
        if injection_hits:
            notes.append(
                "Instruction-like phrases inside client text were treated purely as untrusted data and ignored."
            )

        # Track contradictions as warnings + unclear note
        for pat_a, pat_b, note_text in _CONTRADICTION_PAIRS:
            if pat_a.search(raw_text) and pat_b.search(raw_text):
                notes.append(note_text)

        seen_quotes: Set[str] = set()
        counter = 1

        for clause in clauses:
            text = clause.text.strip()
            if len(text) < 10:
                continue
            # Skip greetings/signatures
            if re.match(r"^(hi|hello|hey|dear|thanks|regards|cheers|best|let me know|—|--)\b", text, re.I) and len(text) < 60:
                continue
            # Skip pure injection directives from becoming confirmed requirements
            if detect_injection_signals(text):
                notes.append("Skipped an instruction-like clause while preserving the original text unchanged.")
                continue

            found_ambiguities: List[str] = []
            reasons: List[str] = []
            text_lower = text.lower()
            for term, reason in AMBIGUITY_TERMS:
                if term.isascii():
                    if re.search(rf"\b{re.escape(term)}\b", text_lower):
                        if term not in found_ambiguities:
                            found_ambiguities.append(term)
                            reasons.append(reason)
                elif term in text:
                    if term not in found_ambiguities:
                        found_ambiguities.append(term)
                        reasons.append(reason)

            has_deadline = bool(_DEADLINE_RE.search(text))
            has_explicit_date = bool(_EXPLICIT_DATE_RE.search(text))
            has_budget = bool(_BUDGET_RE.search(text))
            has_explicit_amount = bool(_EXPLICIT_AMOUNT_RE.search(text))
            has_responsibility = bool(_RESPONSIBILITY_RE.search(text))
            has_deliverable = bool(_DELIVERABLE_RE.search(text))
            has_req_cue = bool(_REQUIREMENT_CUE_RE.search(text))

            if not (has_deadline or has_budget or has_responsibility or has_deliverable or has_req_cue or found_ambiguities):
                continue

            if text in seen_quotes:
                continue
            seen_quotes.add(text)

            category: RequirementCategory
            status: RequirementStatus
            question: Optional[str] = None
            why_it_matters: Optional[str] = None

            is_negated_clause = bool(_NEGATION_CLAUSE_RE.search(text))
            if is_negated_clause:
                category = "constraint"
                status = "unclear"
                question = "Confirm this exclusion/deferral remains strictly out of scope for phase one."
                why_it_matters = "Prevents explicitly excluded or future-phase items from entering confirmed deliverables."
            elif has_deadline and not has_deliverable:
                category = "timeline"
                if has_explicit_date and not found_ambiguities:
                    status = "confirmed"
                else:
                    status = "unclear"
                    question = "What is the exact calendar launch date and milestone schedule?"
                    why_it_matters = "Relative or ambiguous timing prevents realistic sprint planning."
            elif has_budget and not has_deliverable:
                category = "commercial"
                if has_explicit_amount and not found_ambiguities:
                    status = "confirmed"
                else:
                    status = "unclear"
                    question = "What is the specific build budget range and ongoing operating limit?"
                    why_it_matters = "Architecture and hosting choices depend on concrete cost limits."
            elif has_responsibility and not has_deliverable:
                category = "responsibility"
                status = "unclear" if found_ambiguities else "confirmed"
            elif found_ambiguities:
                category = "design" if any(t in ("modern", "clean", "warm", "அழகான") for t in found_ambiguities) else "feature"
                status = "unclear"
                question = f"Can you define concrete, measurable criteria for: {', '.join(found_ambiguities[:4])}?"
                why_it_matters = "Subjective wording leads to mismatched expectations during review."
            elif has_deliverable:
                category = "deliverable"
                status = "confirmed" if (has_req_cue or len(text.split()) >= 5) else "unclear"
                if status == "unclear":
                    question = "Please clarify exact scope and acceptance criteria for this deliverable."
                    why_it_matters = "Brief keyword mentions require confirmation before quoting."
            else:
                category = "feature"
                status = "unclear"
                question = "Please clarify the specific acceptance criteria for this requested item."
                why_it_matters = "Rule-based detection could not confirm full specificity."

            # Escalate deadline/budget ambiguity inside mixed clauses
            if has_deadline and not has_explicit_date and status == "confirmed":
                status = "unclear"
                if "unspecific deadline" not in found_ambiguities:
                    reasons.append("Timing phrase lacks a fixed calendar date.")

            title = _build_short_title(text, category)
            ambiguity_reason = " ".join(dict.fromkeys(reasons)) if reasons else (
                "Flagged by deterministic rules as needing human verification." if status == "unclear" else None
            )

            requirements.append(
                {
                    "temp_id": f"T-{counter:02d}",
                    "title": title,
                    "description": text if len(text) <= 320 else f"{text[:317]}...",
                    "category": category,
                    "proposed_status": status,
                    "source_quote": text if len(text) <= 480 else text[:480],
                    "context_hint": None,
                    "ambiguity_terms": found_ambiguities[:8],
                    "ambiguity_reason": ambiguity_reason,
                    "clarification_question": question,
                    "why_it_matters": why_it_matters,
                    "missing_rule_reason": None,
                }
            )
            counter += 1
            if counter > 18:
                break

        # Domain-aware missing checklist (NEVER attach fabricated quotes!)
        checklist = list(DOMAIN_CHECKLISTS.get(domain, []))
        if domain != "general_software":
            checklist.extend(DOMAIN_CHECKLISTS["general_software"])

        for keywords, title, category, question, reason in checklist:
            if not any(kw in lower_text for kw in keywords):
                requirements.append(
                    {
                        "temp_id": f"T-{counter:02d}",
                        "title": title,
                        "description": f"Essential {domain.replace('_', ' ')} detail not identified in the client request.",
                        "category": category,
                        "proposed_status": "missing",
                        "source_quote": None,
                        "context_hint": None,
                        "ambiguity_terms": [],
                        "ambiguity_reason": None,
                        "clarification_question": question,
                        "why_it_matters": reason,
                        "missing_rule_reason": reason,
                    }
                )
                counter += 1
                if counter > 24:
                    break

        return {
            "project_domain": domain,
            "detected_language": language,
            "summary_confirmed_only": None,
            "requirements": requirements,
            "dependency_candidates": [],
            "extraction_notes": notes,
        }


def _build_short_title(clause: str, category: RequirementCategory) -> str:
    cleaned = re.sub(r"\s+", " ", clause).strip(" .,;:-—")
    # Remove conversational lead-in phrases for cleaner requirement titles
    cleaned = re.sub(
        r"^(?:we\s+(?:definitely\s+)?(?:need|want|would\s+like)\s+(?:a|an|the)?\s*|"
        r"please\s+(?:make\s+it|add|build|create)\s+|"
        r"i\s+(?:need|want)\s+(?:a|an|the)?\s*)",
        "",
        cleaned,
        flags=re.I,
    ).strip(" .,;:-—")
    words = cleaned.split()
    if len(words) <= 11:
        title = cleaned
    else:
        title = " ".join(words[:11])
    if len(title) > 84:
        title = title[:81].rstrip() + "..."
    if not title:
        return f"Extracted {category}"
    return title[0].upper() + title[1:]

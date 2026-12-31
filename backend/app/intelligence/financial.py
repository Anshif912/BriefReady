"""Financial semantic intelligence across English, Hindi, and Tamil.

Distinguishes project development budgets from registration fees, product prices,
subscriptions, delivery charges, transaction fees, and payment methods so unrelated
monetary amounts (e.g., 'Registration fee ₹100') NEVER suppress a missing build budget.
"""

import re
from dataclasses import dataclass
from typing import List, Literal

FinancialKind = Literal[
    "development_budget",
    "registration_fee",
    "product_price",
    "subscription_fee",
    "delivery_charge",
    "transaction_fee",
    "third_party_cost",
    "payment_method",
]

AmountCertainty = Literal["explicit", "approximate", "range", "undecided"]


@dataclass(frozen=True)
class FinancialMention:
    kind: FinancialKind
    excerpt: str
    certainty: AmountCertainty
    has_currency_value: bool


_AMOUNT_RE = re.compile(
    r"(?:[$₹€£]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|l|lakh|lakhs|crore|crores|thousand|लाख|करोड़|லட்சம்|கோடி))?|"
    r"\b\d[\d,]*(?:\.\d+)?\s?(?:inr|usd|eur|gbp|rs\.?|rupees?|lakhs?|crores?|रुपये|लाख|ரூபாய்|லட்சம்)\b)",
    re.I,
)

_RANGE_RE = re.compile(
    r"(?:[$₹€£]\s?\d[\d,]*(?:\.\d+)?\s*(?:-|–|—|to|से|முதல்)\s*[$₹€£]?\s?\d[\d,]*(?:\.\d+)?|"
    r"\b\d+[kKlL]?\s*(?:-|–|to)\s*\d+[kKlL]?\b)",
    re.I,
)

_APPROX_RE = re.compile(
    r"\b(?:approx(?:imately)?|around|roughly|about|estimate[d]?|nearly)\b|लगभग|करीब|சுமார்",
    re.I,
)

_UNDECIDED_RE = re.compile(
    r"\b(?:tbd|undecided|not decided|not been decided|not yet decided|haven'?t decided|yet to decide|"
    r"not finali[sz]ed|not been finali[sz]ed|still undecided|to be confirmed|still being discussed|to be decided)\b|"
    r"तय नहीं|निर्णय नहीं|முடிவு செய்யவில்லை|decide பண்ணல",
    re.I,
)

_CLAUSE_SPLIT_RE = re.compile(r"(?:(?<![Rr]s)\.(?!\d)|[;\n!?।॥])+")

_DEV_BUDGET_RE = re.compile(
    r"\b(?:project budget|build budget|development budget|website budget|app budget|our budget|"
    r"total budget|budget is|budget of|budget ceiling|budget range|spending cap|spend up to|"
    r"allocated budget|budget allows)\b|बजट|பட்ஜெட்",
    re.I,
)
_REG_FEE_RE = re.compile(
    r"\b(?:registration fee|entry fee|event fee|ticket price|application fee|exam fee|tuition fee)\b|"
    r"पंजीकरण\s+शुल्क|रजिस्ट्रेशन\s+फीस|பதிவு\s+கட்டணம்",
    re.I,
)
_SUB_FEE_RE = re.compile(
    r"\b(?:subscription fee|monthly subscription|annual subscription|membership fee|recurring fee|saas fee)\b|"
    r"सदस्यता\s+शुल्क|சந்தா\s+கட்டணம்",
    re.I,
)
_DELIVERY_CHARGE_RE = re.compile(
    r"\b(?:delivery charge|delivery charges|shipping fee|shipping cost|freight charge|courier fee)\b|"
    r"डिलीवरी\s+चार्ज|டெலிவரி\s+கட்டணம்",
    re.I,
)
_TXN_FEE_RE = re.compile(
    r"\b(?:transaction fee|gateway fee|platform fee|processing fee|commission)\b|"
    r"लेनदेन\s+शुल्क|பரிவர்த்தனை\s+கட்டணம்",
    re.I,
)
_THIRD_PARTY_RE = re.compile(
    r"\b(?:third-party|third party|hosting cost|domain cost|sms cost|sms carrier fee|api cost|cloud bill)\b",
    re.I,
)
_PRODUCT_PRICE_RE = re.compile(
    r"\b(?:product price|item price|selling price|price of|priced at|unlock every course|per course|cost ₹|cost \$)\b|"
    r"कीमत|விலை",
    re.I,
)
_PAY_METHOD_RE = re.compile(
    r"\b(?:razorpay|stripe|upi|paypal|cash on delivery|cod|net banking|credit card|debit card|payment method|payment gateway)\b|"
    r"भुगतान\s+(?:विधि|तरीका)|payment\s+method",
    re.I,
)


def extract_financial_mentions(text: str) -> List[FinancialMention]:
    """Classify every monetary / financial clause across English, Hindi, and Tamil."""
    mentions: List[FinancialMention] = []
    for raw_clause in _CLAUSE_SPLIT_RE.split(text):
        clause = raw_clause.strip()
        if not clause:
            continue
        has_amt = bool(_AMOUNT_RE.search(clause))
        if _UNDECIDED_RE.search(clause):
            certainty: AmountCertainty = "undecided"
        elif _RANGE_RE.search(clause):
            certainty = "range"
        elif _APPROX_RE.search(clause):
            certainty = "approximate"
        else:
            certainty = "explicit"

        # Specific non-budget monetary roles take precedence over generic words
        if _REG_FEE_RE.search(clause):
            mentions.append(FinancialMention("registration_fee", clause, certainty, has_amt))
        elif _DELIVERY_CHARGE_RE.search(clause):
            mentions.append(FinancialMention("delivery_charge", clause, certainty, has_amt))
        elif _SUB_FEE_RE.search(clause):
            mentions.append(FinancialMention("subscription_fee", clause, certainty, has_amt))
        elif _TXN_FEE_RE.search(clause):
            mentions.append(FinancialMention("transaction_fee", clause, certainty, has_amt))
        elif _THIRD_PARTY_RE.search(clause) and not _DEV_BUDGET_RE.search(clause):
            mentions.append(FinancialMention("third_party_cost", clause, certainty, has_amt))
        elif _DEV_BUDGET_RE.search(clause):
            # "if the budget allows" is a conditional flag, NOT a supplied development budget amount!
            if "if the budget allows" in clause.lower() or "if budget allows" in clause.lower():
                mentions.append(FinancialMention("development_budget", clause, "undecided", False))
            else:
                mentions.append(FinancialMention("development_budget", clause, certainty, has_amt))
        elif _PRODUCT_PRICE_RE.search(clause):
            mentions.append(FinancialMention("product_price", clause, certainty, has_amt))
        elif _PAY_METHOD_RE.search(clause):
            mentions.append(FinancialMention("payment_method", clause, certainty, has_amt))
    return mentions


def has_project_development_budget(text: str) -> bool:
    """Return True ONLY when an actual project/build/development budget is mentioned.

    A registration fee (₹100), product price (₹499), delivery charge, or conditional
    phrase like 'if the budget allows' MUST NOT suppress a missing GEN-BUDGET gap.
    """
    for m in extract_financial_mentions(text):
        if m.kind == "development_budget" and m.certainty != "undecided":
            return True
        if m.kind == "development_budget" and m.has_currency_value:
            return True
    return False

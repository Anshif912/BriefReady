"""Configurable domain rules registry for BriefReady Resolve (7 domains + fallback).

Conditional rules activate ONLY when sufficient request context is present so
irrelevant checklist items never inflate the Project Readiness Score denominator.
"""

import re
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

from app.schemas.contract import RequirementCategory

_NEGATED_SCOPE_RE = re.compile(
    r"\b(without\s+(?:creating\s+)?(?:an?\s+)?(?:account|login|accounts?)|"
    r"no\s+login|do\s+not\s+implement|do\s+not\s+want|"
    r"exclusion\s+of|explicitly\s+excluded|excluded\s+from|"
    r"not\s+part\s+of\s+the\s+current\s+project|not\s+required)\b",
    re.I,
)


def matches_keyword(text: str, keyword: str) -> bool:
    """Match ASCII keywords on word boundaries to prevent substring false positives
    (e.g. 'nut' in 'minutes', 'photo' in 'photographer'). Currency symbols and
    non-ASCII scripts (Tamil) fall back to direct substring matching.
    """
    kw = keyword.strip().lower()
    if not kw:
        return False
    lower = text.lower()
    if not kw.isascii() or not any(ch.isalnum() for ch in kw):
        return kw in lower
    # Trailing/leading space in legacy patterns like "pay " means word boundary.
    # For ASCII words >= 4 chars not already ending in 's', accept simple plural suffixes (s/es).
    if keyword.endswith(" "):
        return bool(re.search(rf"\b{re.escape(kw)}(?=\s|$)", lower))
    if kw.isalpha() and len(kw) >= 4 and not kw.endswith("s"):
        return bool(re.search(rf"\b{re.escape(kw)}(?:s|es)?\b", lower))
    return bool(re.search(rf"\b{re.escape(kw)}\b", lower))


@dataclass(frozen=True)
class ConditionalGapRule:
    rule_id: str
    topic_key: str
    title: str
    description: str
    category: RequirementCategory
    importance_weight: int
    weight_reason: str
    covered_keywords: Tuple[str, ...]
    # Empty tuple means always relevant for this domain; non-empty requires at least one keyword in raw_text.
    activation_keywords: Tuple[str, ...] = ()
    is_critical_gate: bool = False
    question_template: str = ""
    why_it_matters: str = ""
    answer_type: str = "single_choice_or_text"
    suggested_options: Tuple[str, ...] = ()


@dataclass(frozen=True)
class DomainDependencyRule:
    rule_id: str
    source_topic: str
    target_keywords: Tuple[str, ...]
    dep_type: str  # "blocks" | "impacts" | "clarifies"
    label: str
    reason: str


@dataclass(frozen=True)
class DomainConfig:
    domain_id: str
    display_name: str
    gap_rules: Tuple[ConditionalGapRule, ...] = field(default_factory=tuple)
    dependency_rules: Tuple[DomainDependencyRule, ...] = field(default_factory=tuple)


# Canonical topic matching hints (used to link requirements & avoid duplicates)
TOPIC_KEYWORDS: Dict[str, Tuple[str, ...]] = {
    "payment": ("payment", "pay ", "stripe", "razorpay", "upi", "cod", "cash on pickup", "deposit", "checkout", "கட்டணம்"),
    "fulfilment": ("pickup", "delivery", "shipping", "fulfilment", "fulfillment", "courier", "cancellation", "lead time"),
    "order_notifications": ("notification", "alert", "confirm", "email", "sms", "whatsapp", "kitchen", "order tracking", "receive orders"),
    "tax_invoicing": ("tax", "gst", "vat", "invoice", "receipt", "billing"),
    "allergens": ("allergen", "gluten", "nut", "dairy", "vegan", "dietary", "food safety", "ingredients"),
    "domain_hosting": ("domain", "hosting", "dns", "ssl", "deployment", "server"),
    "deadline": ("deadline", "launch date", "live by", "release date", "milestone", "due date", "timeline", "asap", "காலக்கெடு", "விரைவில்"),
    "budget": ("budget", "cost", "pricing", "price cap", "afford", "spend", "$", "₹", "inr", "usd", "பட்ஜெட்"),
    "cms_editing": ("cms", "update daily", "edit content", "admin panel", "staff to update", "self-edit", "manage products"),
    "table_capacity": ("capacity", "seats", "tables", "party size", "seating", "covers", "slot", "seating slot"),
    "booking_cancellation": ("cancel", "no-show", "reschedule", "deposit", "refund"),
    "roles_permissions": ("role", "roles", "permission", "permissions", "rbac", "access control", "user roles", "instructor"),
    "content_hosting": ("video", "hosting", "pdf", "storage", "scorm", "upload", "media"),
    "monetisation": ("subscription", "paid", "free", "fee", "tuition", "certificate", "enrollment fee"),
    "portfolio_assets": ("photo", "photos", "logo", "copy", "bio", "case study", "case studies", "images", "content ready"),
    "inventory_schema": ("sku", "barcode", "qr", "csv", "import", "export", "migration", "spreadsheet"),
    "locations": ("warehouse", "branch", "multi-location", "store location", "locations"),
    "stock_alerts": ("low stock", "reorder", "threshold", "restock"),
    "mobile_platform": ("ios", "android", "flutter", "react native", "cross-platform", "mobile platform"),
    "device_features": ("offline", "push notification", "camera", "gps", "sync", "biometric"),
    "store_accounts": ("play store", "app store", "developer account", "store submission"),
    "auth": ("login", "sign up", "signup", "account", "authentication", "oauth", "password"),
}


COMMON_GENERAL_RULES: Tuple[ConditionalGapRule, ...] = (
    ConditionalGapRule(
        rule_id="GEN-DEADLINE",
        topic_key="deadline",
        title="Target launch date and milestones",
        description="No confirmed calendar delivery date or interim milestone schedule was provided.",
        category="timeline",
        importance_weight=4,
        weight_reason="Schedule bounds MVP scope, phasing, and sprint capacity.",
        covered_keywords=("deadline", "launch", "live by", "timeline", "release", "milestone", "due", "week", "month", "202", "காலக்கெடு", "விரைவில்"),
        is_critical_gate=False,
        question_template="What is your target launch date, and are there interim dates for review or soft launch?",
        why_it_matters="Without a concrete date, feature phasing and delivery commitments cannot be verified.",
        answer_type="date_or_text",
    ),
    ConditionalGapRule(
        rule_id="GEN-BUDGET",
        topic_key="budget",
        title="Budget range and ongoing cost expectations",
        description="No build budget ceiling or recurring hosting/tool budget was specified.",
        category="commercial",
        importance_weight=4,
        weight_reason="Budget dictates custom development vs. hosted platform trade-offs.",
        covered_keywords=("budget", "cost", "afford", "spend", "$", "₹", "€", "£", "usd", "inr", "rs.", "பட்ஜெட்", "செலவு"),
        is_critical_gate=False,
        question_template="What is your comfortable build budget range and expected monthly limit for hosting or third-party services?",
        why_it_matters="Prevents proposing architecture or integrations outside financial constraints.",
        answer_type="numeric_or_range",
    ),
    ConditionalGapRule(
        rule_id="GEN-HOSTING",
        topic_key="domain_hosting",
        title="Domain, hosting, and deployment ownership",
        description="Ownership and billing responsibility for the domain name, DNS, and hosting account are unstated.",
        category="responsibility",
        importance_weight=3,
        weight_reason="Launch-week DNS access and billing ownership prevent handover delays.",
        covered_keywords=("domain", "hosting", "dns", "ssl", "deploy", "vercel", "render", "aws", "server"),
        activation_keywords=("website", "web app", "site", "store", "portal", "platform", "lms", "portfolio", "இணையதளம்"),
        is_critical_gate=False,
        question_template="Do you already own a domain name and hosting account, and who will manage renewals after launch?",
        why_it_matters="Clarifies handover responsibilities and avoids deployment delays.",
        answer_type="single_choice_or_text",
        suggested_options=("Client already owns domain & hosting", "Developer helps purchase under client account", "Not decided yet"),
    ),
)


DOMAIN_REGISTRY: Dict[str, DomainConfig] = {
    "ecommerce": DomainConfig(
        domain_id="ecommerce",
        display_name="E-Commerce & Online Ordering",
        gap_rules=(
            ConditionalGapRule(
                rule_id="ECO-PAY",
                topic_key="payment",
                title="Payment collection method and gateway selection",
                description="Request does not specify whether customers pay online at order time, leave a deposit, or pay in person.",
                category="commercial",
                importance_weight=5,
                weight_reason="Critical commercial prerequisite shaping checkout flow, compliance, refunds, and fees.",
                covered_keywords=("payment", "stripe", "razorpay", "upi", "paypal", "cod", "cash on pickup", "pay online", "pay in store", "deposit", "கட்டணம்"),
                activation_keywords=("order", "pre-order", "checkout", "cart", "buy", "sell", "shop", "store", "ஆர்டர்", "கடை"),
                is_critical_gate=True,
                question_template="How should customers pay for orders (online card/UPI checkout, deposit online, or pay in person at pickup)?",
                why_it_matters="Decides whether payment gateway integration, PCI considerations, and refund handling are inside MVP scope.",
                answer_type="single_choice_or_text",
                suggested_options=("Pay in person on pickup", "Online payment (card/UPI/gateway)", "Partial deposit online + balance on pickup"),
            ),
            ConditionalGapRule(
                rule_id="ECO-FULFIL",
                topic_key="fulfilment",
                title="Fulfilment, shipping zones, lead times, and cancellation policy",
                description="Order fulfilment rules (delivery vs. pickup scope, shipping zones, lead times, returns, or cancellations) are unstated.",
                category="operations",
                importance_weight=5,
                weight_reason="Critical operational rule governing delivery scope, lead times, and returns/cancellations.",
                covered_keywords=("cancellation", "cancel", "lead time", "advance notice", "slot limit", "blackout", "delivery radius", "shipping rate", "shipping fee", "return policy", "max orders"),
                activation_keywords=("order", "pre-order", "pickup", "delivery", "shipping", "cake", "food", "sweets", "furniture", "ஆர்டர்", "डिलीवरी"),
                is_critical_gate=True,
                question_template="What are your fulfilment rules (shipping/delivery vs. pickup), service zones, expected lead times, and return or cancellation policy?",
                why_it_matters="Controls checkout validation, delivery fee logic, and post-order return/cancellation handling.",
                answer_type="text",
            ),
            ConditionalGapRule(
                rule_id="ECO-NOTIFY",
                topic_key="order_notifications",
                title="Order confirmation and staff notification workflow",
                description="Unspecified how staff receive, track, and confirm incoming customer orders.",
                category="technical",
                importance_weight=4,
                weight_reason="Core workflow preventing lost orders and defining backend persistence.",
                covered_keywords=("order confirmation", "email notification", "sms alert", "whatsapp", "kitchen display", "admin dashboard", "printable sheet"),
                activation_keywords=("order", "pre-order", "checkout", "ஆர்டர்"),
                is_critical_gate=False,
                question_template="How should staff receive and track incoming orders (email inbox, admin dashboard, printable prep list, or WhatsApp/SMS)?",
                why_it_matters="Determines storage, notification integrations, and daily staff workflow.",
                answer_type="single_choice_or_text",
                suggested_options=("Email notifications", "Simple admin dashboard", "Both email and dashboard"),
            ),
            ConditionalGapRule(
                rule_id="ECO-ALLERGEN",
                topic_key="allergens",
                title="Allergen, dietary, and food-safety disclosures",
                description="No guidance on displaying gluten, dairy, nut, vegan, or cross-contamination warnings on food items.",
                category="constraint",
                importance_weight=4,
                weight_reason="Food-retail compliance affects menu card data fields and checkout notices.",
                covered_keywords=("allergen", "gluten", "nut", "dairy", "vegan", "dietary", "food safety", "halal"),
                activation_keywords=("bakery", "cake", "bread", "pastry", "sweets", "food", "menu", "sourdough"),
                is_critical_gate=False,
                question_template="Which allergen or dietary labels (gluten, dairy, nuts, vegan, cross-contamination note) must appear on menu items?",
                why_it_matters="Prevents missing food-safety disclosures on product listings and orders.",
                answer_type="multi_choice_or_text",
            ),
            ConditionalGapRule(
                rule_id="ECO-TAX",
                topic_key="tax_invoicing",
                title="Tax, invoicing, and receipt expectations",
                description="Unclear whether displayed prices include tax/GST or require automated tax receipts.",
                category="commercial",
                importance_weight=3,
                weight_reason="Affects price display calculations and receipt generation.",
                covered_keywords=("tax", "gst", "vat", "invoice", "receipt"),
                activation_keywords=("price", "prices", "checkout", "payment", "order", "store", "shop"),
                is_critical_gate=False,
                question_template="Should prices include tax/GST, and do customers need downloadable invoices or email receipts?",
                why_it_matters="Impacts checkout totals and accounting exports.",
                answer_type="single_choice_or_text",
            ),
        ),
        dependency_rules=(
            DomainDependencyRule("ECO-DEP-1", "payment", ("pre-order", "order form", "checkout", "order", "cart"), "blocks", "Defines checkout flow", "Payment choice determines whether online checkout, deposit, or pay-on-pickup is built."),
            DomainDependencyRule("ECO-DEP-2", "fulfilment", ("pre-order", "order form", "pickup", "delivery", "shipping", "slot"), "blocks", "Sets fulfilment & delivery rules", "Delivery zones, lead times, and return/cancellation policies govern checkout validation."),
            DomainDependencyRule("ECO-DEP-3", "order_notifications", ("pre-order", "order form", "order tracking", "order intake", "admin dashboard"), "blocks", "Captures submitted orders", "Order intake channel decides where submitted orders are stored and routed."),
            DomainDependencyRule("ECO-DEP-4", "payment", ("budget", "cost", "affordable"), "impacts", "Gateway fees & build effort", "Online payment integration adds gateway fees and engineering effort."),
            DomainDependencyRule("ECO-DEP-5", "allergens", ("menu", "catalogue", "catalog", "product"), "impacts", "Adds dietary disclosure fields", "Allergen tags extend product data schema and listing UI."),
            DomainDependencyRule("ECO-DEP-6", "cms_editing", ("menu", "catalogue", "catalog", "daily specials"), "clarifies", "Controls menu update flow", "CMS decision dictates how staff edit prices and daily items."),
        ),
    ),
    "restaurant_booking": DomainConfig(
        domain_id="restaurant_booking",
        display_name="Restaurant & Table Booking",
        gap_rules=(
            ConditionalGapRule(
                rule_id="RES-CAP",
                topic_key="table_capacity",
                title="Table capacity, party sizes, and seating slots",
                description="Maximum covers per slot, table groupings, and allowed party sizes are unstated.",
                category="operations",
                importance_weight=5,
                weight_reason="Critical prerequisite to prevent double-booking dining tables.",
                covered_keywords=("capacity", "seats", "tables", "seating", "covers", "max party", "per slot"),
                activation_keywords=("table", "booking", "reservation", "dine-in", "restaurant", "முன்பதிவு"),
                is_critical_gate=True,
                question_template="How many tables or seats are available per time slot, and what are the minimum/maximum party sizes?",
                why_it_matters="Core scheduling logic cannot prevent overbooking without capacity caps.",
                answer_type="text",
            ),
            ConditionalGapRule(
                rule_id="RES-CANCEL",
                topic_key="booking_cancellation",
                title="Cancellation, modification, and no-show policy",
                description="Unclear whether diners can modify/cancel bookings and whether deposits apply.",
                category="operations",
                importance_weight=4,
                weight_reason="Affects booking state machine, reminder links, and optional deposit flow.",
                covered_keywords=("cancel", "cancellation", "no-show", "reschedule", "deposit", "refund"),
                activation_keywords=("booking", "reservation", "table", "முன்பதிவு"),
                is_critical_gate=False,
                question_template="Can guests cancel or reschedule reservations online, and do large groups require a deposit?",
                why_it_matters="Defines booking lifecycle states and reduces unexpected no-shows.",
                answer_type="text",
            ),
            ConditionalGapRule(
                rule_id="RES-NOTIFY",
                topic_key="order_notifications",
                title="Booking confirmation and reminder channel",
                description="Notification channel for diners and host-stand staff is not specified.",
                category="technical",
                importance_weight=4,
                weight_reason="Essential for guest confirmation and floor staff awareness.",
                covered_keywords=("sms", "email confirmation", "whatsapp", "reminder", "notification", "host dashboard"),
                activation_keywords=("booking", "reservation", "table", "முன்பதிவு"),
                is_critical_gate=False,
                question_template="How should guests and restaurant staff receive confirmations and reminders (email, SMS, WhatsApp, or staff dashboard)?",
                why_it_matters="Determines messaging provider costs and integration effort.",
                answer_type="single_choice_or_text",
            ),
        ),
        dependency_rules=(
            DomainDependencyRule("RES-DEP-1", "table_capacity", ("table booking", "reservation", "booking", "time slot"), "blocks", "Prevents overbooking", "Availability slots depend directly on seat/table capacity rules."),
            DomainDependencyRule("RES-DEP-2", "booking_cancellation", ("table booking", "reservation", "booking"), "impacts", "Defines booking lifecycle", "Cancellation rules govern edit/cancel actions and deposits."),
            DomainDependencyRule("RES-DEP-3", "order_notifications", ("table booking", "reservation", "booking"), "impacts", "Delivers guest confirmations", "Confirmation workflow requires selecting email, SMS, or WhatsApp."),
        ),
    ),
    "education_platform": DomainConfig(
        domain_id="education_platform",
        display_name="Education & Learning Platform",
        gap_rules=(
            ConditionalGapRule(
                rule_id="EDU-ROLES",
                topic_key="roles_permissions",
                title="User roles and permissions matrix",
                description="Responsibilities and permissions across students, instructors, and admins are unstated.",
                category="feature",
                importance_weight=5,
                weight_reason="Critical architectural boundary governing auth, dashboards, and grading.",
                covered_keywords=("role", "roles", "permission", "admin", "instructor", "teacher dashboard", "rbac"),
                is_critical_gate=True,
                question_template="Which user roles are required (student, instructor, admin), and what actions can each role perform?",
                why_it_matters="Auth schema, dashboard views, and content moderation depend directly on roles.",
                answer_type="text",
            ),
            ConditionalGapRule(
                rule_id="EDU-MEDIA",
                topic_key="content_hosting",
                title="Course content formats and video storage",
                description="Video streaming source, file size limits, and PDF/quiz formats are unspecified.",
                category="technical",
                importance_weight=4,
                weight_reason="Video hosting drives major bandwidth and storage architecture decisions.",
                covered_keywords=("video hosting", "vimeo", "youtube", "s3", "storage", "scorm", "pdf upload", "streaming"),
                activation_keywords=("video", "lesson", "course", "watch", "module", "பாடம்"),
                is_critical_gate=False,
                question_template="Where will lesson videos and materials be hosted (embedded YouTube/Vimeo links or direct file uploads)?",
                why_it_matters="Direct video hosting significantly increases cloud storage and streaming cost.",
                answer_type="single_choice_or_text",
            ),
            ConditionalGapRule(
                rule_id="EDU-PRICE",
                topic_key="monetisation",
                title="Course pricing model and certificate rules",
                description="Unclear whether courses are free, paid, or subscription-based, and if certificates are needed.",
                category="commercial",
                importance_weight=4,
                weight_reason="Determines payment integration, enrollment gates, and PDF certificate templates.",
                covered_keywords=("free", "paid", "subscription", "tuition", "fee", "certificate", "payment"),
                is_critical_gate=False,
                question_template="Will courses be free, one-time paid, or subscription-based, and should completion certificates be generated?",
                why_it_matters="Scopes checkout, access gating, and completion verification features.",
                answer_type="text",
            ),
        ),
        dependency_rules=(
            DomainDependencyRule("EDU-DEP-1", "roles_permissions", ("course", "enroll", "quiz", "dashboard", "student"), "blocks", "Gates platform views", "Role permissions define what students and instructors can view or edit."),
            DomainDependencyRule("EDU-DEP-2", "content_hosting", ("lesson", "video", "course"), "blocks", "Sets media architecture", "Video hosting decision shapes storage, player UI, and bandwidth cost."),
        ),
    ),
    "portfolio": DomainConfig(
        domain_id="portfolio",
        display_name="Freelance & Creative Portfolio",
        gap_rules=(
            ConditionalGapRule(
                rule_id="POR-ASSETS",
                topic_key="portfolio_assets",
                title="Portfolio content count and copy ownership",
                description="Number of launch case studies and who supplies final copy/captions remain unstated.",
                category="responsibility",
                importance_weight=4,
                weight_reason="Content readiness is the primary launch bottleneck for portfolio sites.",
                covered_keywords=("case study count", "number of projects", "copy ready", "final copy", "edited photos", "bio ready"),
                is_critical_gate=False,
                question_template="How many projects or case studies will launch initially, and when will final copy and images be ready?",
                why_it_matters="Sets page templates and avoids holding launch for missing content.",
                answer_type="text",
            ),
            ConditionalGapRule(
                rule_id="POR-CMS",
                topic_key="cms_editing",
                title="Self-editing and future project publishing workflow",
                description="Unclear whether the owner needs a CMS to add projects independently.",
                category="operations",
                importance_weight=3,
                weight_reason="Determines static build vs. headless CMS tooling.",
                covered_keywords=("cms", "self-edit", "update myself", "add projects", "static only"),
                is_critical_gate=False,
                question_template="Do you want a CMS to add new case studies yourself, or are occasional developer updates acceptable?",
                why_it_matters="Avoids building unnecessary admin software if content changes rarely.",
                answer_type="single_choice_or_text",
            ),
        ),
        dependency_rules=(
            DomainDependencyRule("POR-DEP-1", "portfolio_assets", ("gallery", "case study", "portfolio"), "impacts", "Populates project pages", "Page layout depends on actual image orientations and copy volume."),
        ),
    ),
    "inventory_management": DomainConfig(
        domain_id="inventory_management",
        display_name="Inventory & Warehouse Management",
        gap_rules=(
            ConditionalGapRule(
                rule_id="INV-SCHEMA",
                topic_key="inventory_schema",
                title="SKU schema, barcode scanning, and data migration",
                description="Initial spreadsheet migration needs and barcode/QR scanning scope are omitted.",
                category="technical",
                importance_weight=5,
                weight_reason="Critical data-model prerequisite before building stock workflows or imports.",
                covered_keywords=("barcode", "qr", "import", "migration", "spreadsheet", "existing data", "sku format"),
                is_critical_gate=True,
                question_template="Do existing SKUs/spreadsheets need importing, and is barcode or QR scanning required in phase one?",
                why_it_matters="Data migration format and scanner hardware affect database schema and UI workflows.",
                answer_type="text",
            ),
            ConditionalGapRule(
                rule_id="INV-LOC",
                topic_key="locations",
                title="Warehouse locations and staff permissions",
                description="Unclear whether stock spans one site or multiple warehouses and what staff roles apply.",
                category="operations",
                importance_weight=5,
                weight_reason="Critical data-model choice separating single-bin totals from multi-location transfers.",
                covered_keywords=("multi-location", "multiple warehouses", "single warehouse", "branches", "staff roles", "permissions"),
                is_critical_gate=True,
                question_template="Will you track a single warehouse or multiple locations, and do staff need role-based edit permissions?",
                why_it_matters="Retrofitting multi-location inventory later causes significant schema rework.",
                answer_type="single_choice_or_text",
            ),
            ConditionalGapRule(
                rule_id="INV-ALERT",
                topic_key="stock_alerts",
                title="Low-stock thresholds and reorder alerts",
                description="Automatic reorder alerts or notification channels are not defined.",
                category="feature",
                importance_weight=3,
                weight_reason="Useful operational rule affecting background jobs and notifications.",
                covered_keywords=("low stock", "reorder", "threshold", "alert", "restock"),
                is_critical_gate=False,
                question_template="Should the app send low-stock alerts or reorder summaries, and to which channel (dashboard, email, Slack)?",
                why_it_matters="Clarifies whether automated monitoring jobs are part of initial scope.",
                answer_type="text",
            ),
        ),
        dependency_rules=(
            DomainDependencyRule("INV-DEP-1", "inventory_schema", ("stock", "sku", "csv", "report", "inventory"), "blocks", "Defines stock data model", "SKU attributes and barcode fields shape tables, forms, and exports."),
            DomainDependencyRule("INV-DEP-2", "locations", ("stock ledger", "transfer", "consolidated", "dashboard"), "blocks", "Shapes transfers & access", "Single vs. multi-location rules affect stock ledger and transfer design."),
        ),
    ),
    "mobile_app": DomainConfig(
        domain_id="mobile_app",
        display_name="Mobile Application",
        gap_rules=(
            ConditionalGapRule(
                rule_id="MOB-PLAT",
                topic_key="mobile_platform",
                title="Target mobile platforms and minimum OS versions",
                description="Release scope across Android, iOS, or cross-platform frameworks is unstated.",
                category="technical",
                importance_weight=5,
                weight_reason="Critical prerequisite determining stack, testing matrix, and build cost.",
                covered_keywords=("ios", "android", "flutter", "react native", "cross-platform", "both platforms", "iphone"),
                is_critical_gate=True,
                question_template="Should the first release target Android, iOS, or both, and are there minimum OS versions required?",
                why_it_matters="Defines engineering stack, device testing effort, and store submission requirements.",
                answer_type="single_choice_or_text",
                suggested_options=("Android only (MVP)", "iOS only (MVP)", "Both Android and iOS"),
            ),
            ConditionalGapRule(
                rule_id="MOB-DEV",
                topic_key="device_features",
                title="Offline access, push notifications, and device permissions",
                description="Behaviour without connectivity and native permission requirements are unstated.",
                category="feature",
                importance_weight=4,
                weight_reason="Offline sync and push delivery strongly impact architecture and backend services.",
                covered_keywords=("offline", "push notification", "reminder", "reminders", "camera", "gps", "biometric", "sms"),
                is_critical_gate=False,
                question_template="Does the app need offline viewing/sync, native push notifications, or SMS reminders?",
                why_it_matters="Determines local storage strategy and messaging provider costs.",
                answer_type="text",
            ),
            ConditionalGapRule(
                rule_id="MOB-STORE",
                topic_key="store_accounts",
                title="App store publishing and developer account ownership",
                description="Unclear whether Google Play and Apple Developer accounts already exist under client ownership.",
                category="responsibility",
                importance_weight=4,
                weight_reason="Store review lead times and account fees can block public launch.",
                covered_keywords=("play store", "app store", "developer account", "testflight", "internal distribution"),
                is_critical_gate=False,
                question_template="Do you already hold Google Play and Apple Developer accounts, or should submission wait until registration completes?",
                why_it_matters="Apple/Google review and account verification add non-engineering lead time.",
                answer_type="single_choice_or_text",
            ),
        ),
        dependency_rules=(
            DomainDependencyRule("MOB-DEP-1", "mobile_platform", ("mobile app", "book", "appointment", "reminder", "app"), "blocks", "Locks mobile tech stack", "Platform choice determines native vs. cross-platform build and UI testing."),
            DomainDependencyRule("MOB-DEP-2", "store_accounts", ("launch", "asap", "deadline", "public release", "store submission", "play store", "app store"), "impacts", "Gates public app release", "App store approval timelines depend on verified developer accounts."),
        ),
    ),
    "general_software": DomainConfig(
        domain_id="general_software",
        display_name="General Software Project",
        gap_rules=(),
        dependency_rules=(
            DomainDependencyRule("GEN-DEP-1", "auth", ("dashboard", "admin", "account", "booking", "history"), "blocks", "Protects user-specific data", "User accounts and permissions must be defined before private screens."),
        ),
    ),
}


_HEALTHCARE_BOOKING_RE = re.compile(
    r"\b(hospital|clinic|doctor|doctors|patient|patients|healthcare|medical|dental|telemedicine)\b",
    re.I,
)


def get_domain_config(domain_id: str, *, raw_text: str = "") -> DomainConfig:
    normalized = (domain_id or "general_software").strip().lower()
    # Prevent hospital/clinic appointment systems from receiving restaurant table-capacity rules
    if _HEALTHCARE_BOOKING_RE.search(normalized) or (
        normalized in ("restaurant_booking", "booking", "appointment_booking")
        and _HEALTHCARE_BOOKING_RE.search(raw_text)
    ):
        return DOMAIN_REGISTRY["general_software"]
    if normalized in DOMAIN_REGISTRY:
        return DOMAIN_REGISTRY[normalized]
    # Map common aliases (e.g., ecommerce_food_bakery -> ecommerce)
    for key, cfg in DOMAIN_REGISTRY.items():
        if key in normalized:
            return cfg
    if "bakery" in normalized or "shop" in normalized or "store" in normalized or "commerce" in normalized:
        return DOMAIN_REGISTRY["ecommerce"]
    if "restaurant" in normalized or "dining" in normalized or "cafe" in normalized:
        return DOMAIN_REGISTRY["restaurant_booking"]
    if "edu" in normalized or "edtech" in normalized or "lms" in normalized or "school" in normalized or "learning" in normalized:
        return DOMAIN_REGISTRY["education_platform"]
    if "invent" in normalized or "warehouse" in normalized or "stock" in normalized or "supply chain" in normalized or "logistics" in normalized:
        return DOMAIN_REGISTRY["inventory_management"]
    if "mobile" in normalized or "android" in normalized or "ios" in normalized or "ride-hailing" in normalized:
        return DOMAIN_REGISTRY["mobile_app"]
    return DOMAIN_REGISTRY["general_software"]


def infer_topic_key(
    text: str,
    *,
    category: Optional[str] = None,
    domain_id: Optional[str] = None,
) -> Optional[str]:
    # Negated / explicitly excluded phrasing must not trigger authoritative topic rules
    if _NEGATED_SCOPE_RE.search(text):
        return None
    norm_domain = (domain_id or "").strip().lower()
    lower = text.lower()
    # Non-budget monetary phrases (registration fee, product price) must NOT classify as 'budget'
    is_fee_not_budget = bool(
        re.search(
            r"\b(registration fee|entry fee|ticket price|course fee|per course|product price|unlock every course)\b|"
            r"पंजीकरण\s+शुल्क|பதிவு\s+கட்டணம்",
            lower,
        )
    )
    for topic, keywords in TOPIC_KEYWORDS.items():
        if category == "timeline" and topic == "fulfilment":
            continue
        if category == "deliverable" and topic == "deadline":
            continue
        if topic == "budget" and is_fee_not_budget and "project budget" not in lower and "build budget" not in lower:
            continue
        # Domain-scoped guards preventing cross-domain terminology leakage
        if topic == "inventory_schema" and norm_domain and norm_domain != "inventory_management":
            if not any(matches_keyword(text, k) for k in ("sku", "barcode", "inventory", "warehouse", "stock")):
                continue
        if topic == "allergens" and norm_domain and norm_domain != "ecommerce":
            continue
        if topic in ("table_capacity", "booking_cancellation") and norm_domain and norm_domain != "restaurant_booking":
            continue
        if topic == "payment" and norm_domain == "general_software" and not any(
            matches_keyword(text, k) for k in ("razorpay", "stripe", "upi", "cod", "paypal", "payment gateway", "checkout")
        ):
            continue
        if topic == "mobile_platform" and norm_domain and norm_domain != "mobile_app":
            if not any(matches_keyword(text, k) for k in ("ios", "android", "flutter", "react native", "cross-platform")):
                continue
        if any(matches_keyword(text, kw) for kw in keywords):
            return topic
    return None

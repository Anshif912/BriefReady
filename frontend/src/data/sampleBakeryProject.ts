import type {
  AnalysisResult,
  CategoryBreakdownItem,
  ClarificationQuestion,
  Dependency,
  Evidence,
  ProjectBrief,
  ProjectRequest,
  ReadinessResult,
  Requirement,
  RequirementCategory,
} from '../types/briefready'
import { locateExactOffset } from '../utils/evidence'

const GENERATED_AT = '2026-12-31T08:00:00Z'

export const SAMPLE_BAKERY_RAW_TEXT = [
  'Hi team,',
  '',
  'We run a neighbourhood sourdough and pastry bakery called Briar & Crumb and finally need a proper website where customers can browse our daily menu and place pre-orders for in-store pickup.',
  '',
  'Right now people call us or DM us on Instagram and we keep losing track of orders. We definitely need a menu catalogue with clear product photos, descriptions, and prices, a simple pre-order form where customers pick a cake or loaf box and choose a pickup date and time slot, a contact page showing our bakery address and opening hours, and a link to our Instagram account.',
  '',
  'For the look and feel, please make it modern, warm, and super clean — something easy for older customers to use and fast on phones. We already have a logo and most of our bread photos ready to share, though we haven\'t written all the product descriptions yet.',
  '',
  'Ideally we\'d like this live ASAP, maybe before the autumn market rush in a few weeks. Our budget is tight so we\'d prefer keeping things affordable and easy for our staff to update daily specials ourselves without calling a developer every time.',
  '',
  'Let me know what you need to get started!',
  '— Maya, Briar & Crumb Bakery',
].join('\n')

function buildEvidence(
  id: string,
  quote: string,
  ambiguityTerms: string[] = [],
  note?: string,
): Evidence {
  const match = locateExactOffset(SAMPLE_BAKERY_RAW_TEXT, quote)
  if (!match) {
    throw new Error(`Sample evidence quote not found in raw text: ${quote}`)
  }
  return {
    id,
    quote,
    startOffset: match.startOffset,
    endOffset: match.endOffset,
    ambiguityTerms,
    note,
  }
}

export const SAMPLE_PROJECT_REQUEST: ProjectRequest = {
  id: 'sample-bakery-001',
  projectName: 'Briar & Crumb Bakery — Online Ordering Site',
  projectDomain: 'ecommerce_food_bakery',
  rawText: SAMPLE_BAKERY_RAW_TEXT,
  characterCount: SAMPLE_BAKERY_RAW_TEXT.length,
  submittedAt: GENERATED_AT,
  isSample: true,
}

export const SAMPLE_REQUIREMENTS: Requirement[] = [
  {
    id: 'R-10',
    title: 'Payment collection and gateway selection',
    category: 'commercial',
    status: 'missing',
    description:
      'No mention of whether customers pay online at pre-order, place a deposit, or pay in store on pickup.',
    evidence: [],
    explanation:
      'Domain rule flagged an essential e-commerce omission: payment method determines checkout design, gateway fees, compliance, and refund handling.',
    ambiguityFlags: [],
    relatedQuestionId: 'Q-01',
    origin: 'domain_rule',
    priorityRank: 1,
    priorityTier: 'critical',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: true,
    missingRuleSource: 'Food & Bakery E-Commerce Rule: Payment handling',
  },
  {
    id: 'R-11',
    title: 'Fulfilment limits, lead times, and cancellation policy',
    category: 'operations',
    status: 'missing',
    description:
      'Pickup window capacity, minimum notice before ordering, delivery exclusion, and cancellation rules are unstated.',
    evidence: [],
    explanation:
      'Domain rule flagged operational rules required before building the pickup slot picker so the bakery cannot be overbooked.',
    ambiguityFlags: [],
    relatedQuestionId: 'Q-02',
    origin: 'domain_rule',
    priorityRank: 2,
    priorityTier: 'critical',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: true,
    missingRuleSource: 'Food & Bakery E-Commerce Rule: Fulfilment & slot limits',
  },
  {
    id: 'R-12',
    title: 'Order confirmation and kitchen notification workflow',
    category: 'technical',
    status: 'missing',
    description:
      'Request does not specify how staff receive, track, and confirm incoming pre-orders (email, dashboard, SMS, or sheet export).',
    evidence: [],
    explanation:
      'Because the bakery currently loses orders via phone and Instagram DM, backend storage and notification design cannot proceed without this choice.',
    ambiguityFlags: [],
    relatedQuestionId: 'Q-03',
    origin: 'domain_rule',
    priorityRank: 3,
    priorityTier: 'critical',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: true,
    missingRuleSource: 'Food & Bakery E-Commerce Rule: Order intake & alerts',
  },
  {
    id: 'R-07',
    title: 'Target launch date and milestone schedule',
    category: 'timeline',
    status: 'unclear',
    description:
      'Client requests launch "ASAP" ahead of an unspecified autumn market rush "in a few weeks".',
    evidence: [
      buildEvidence(
        'EV-07',
        'live ASAP, maybe before the autumn market rush in a few weeks',
        ['ASAP', 'maybe', 'in a few weeks'],
        'No calendar date or hard event deadline is supplied.',
      ),
    ],
    explanation:
      'Relative timing phrases prevent confirming sprint capacity, launch readiness, and phase trade-offs.',
    ambiguityFlags: ['ASAP', 'maybe', 'in a few weeks'],
    relatedQuestionId: 'Q-04',
    origin: 'source',
    priorityRank: 4,
    priorityTier: 'high',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: false,
    missingRuleSource: null,
  },
  {
    id: 'R-08',
    title: 'Budget ceiling and ongoing operating costs',
    category: 'commercial',
    status: 'unclear',
    description:
      'Client describes the budget as "tight" and asks to keep costs "affordable" without a numeric range.',
    evidence: [
      buildEvidence(
        'EV-08',
        "Our budget is tight so we'd prefer keeping things affordable",
        ['tight', 'affordable'],
        'No build budget range or monthly hosting/CMS budget cap is stated.',
      ),
    ],
    explanation:
      'Architecture choices (custom backend vs. hosted storefront vs. lightweight static CMS) depend on both build and monthly cost limits.',
    ambiguityFlags: ['tight', 'affordable'],
    relatedQuestionId: 'Q-05',
    origin: 'source',
    priorityRank: 5,
    priorityTier: 'high',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: false,
    missingRuleSource: null,
  },
  {
    id: 'R-09',
    title: 'Staff daily specials editing and product copy ownership',
    category: 'operations',
    status: 'unclear',
    description:
      'Staff want to update daily specials independently, and some product descriptions are not yet written.',
    evidence: [
      buildEvidence(
        'EV-09',
        'easy for our staff to update daily specials ourselves without calling a developer every time',
        ['easy'],
        'Does not specify number of editors, approval steps, or acceptable CMS tooling.',
      ),
    ],
    explanation:
      'Requires deciding between a simple CMS admin panel, spreadsheet sync, or scheduled menu updates, plus confirming who writes missing descriptions.',
    ambiguityFlags: ['easy'],
    relatedQuestionId: 'Q-06',
    origin: 'source',
    priorityRank: 6,
    priorityTier: 'high',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: false,
    missingRuleSource: null,
  },
  {
    id: 'R-06',
    title: 'Visual style, accessibility, and mobile speed targets',
    category: 'design',
    status: 'unclear',
    description:
      'Requests a modern, warm, clean aesthetic that older customers find easy and that loads fast on phones.',
    evidence: [
      buildEvidence(
        'EV-06',
        'modern, warm, and super clean — something easy for older customers to use and fast on phones',
        ['modern', 'warm', 'super clean', 'easy', 'fast'],
        'Subjective style and performance adjectives lack measurable criteria or reference sites.',
      ),
    ],
    explanation:
      'Ambiguous visual adjectives should be translated into concrete typography sizes, contrast targets, reference examples, and mobile load benchmarks.',
    ambiguityFlags: ['modern', 'warm', 'super clean', 'easy', 'fast'],
    relatedQuestionId: 'Q-08',
    origin: 'source',
    priorityRank: 8,
    priorityTier: 'medium',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: false,
    missingRuleSource: null,
  },
  {
    id: 'R-13',
    title: 'Allergen, dietary, and food-safety disclosures',
    category: 'constraint',
    status: 'missing',
    description:
      'No guidance on displaying gluten, nut, dairy, vegan, or cross-contamination warnings on menu items.',
    evidence: [],
    explanation:
      'Domain rule flagged food-retail compliance requirements that affect catalogue data fields and checkout acknowledgements.',
    ambiguityFlags: [],
    relatedQuestionId: 'Q-07',
    origin: 'domain_rule',
    priorityRank: 7,
    priorityTier: 'high',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: false,
    missingRuleSource: 'Food & Bakery E-Commerce Rule: Allergen disclosures',
  },
  {
    id: 'R-14',
    title: 'Domain, hosting, tax, and post-launch ownership',
    category: 'responsibility',
    status: 'missing',
    description:
      'Unclear whether the bakery already owns a domain, who pays for hosting, and what tax/receipt requirements apply.',
    evidence: [],
    explanation:
      'Transfer of ownership, DNS access, tax display rules, and maintenance support must be confirmed prior to deployment.',
    ambiguityFlags: [],
    relatedQuestionId: 'Q-09',
    origin: 'domain_rule',
    priorityRank: 9,
    priorityTier: 'medium',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: false,
    missingRuleSource: 'General Delivery Rule: Ownership & compliance',
  },
  {
    id: 'R-01',
    title: 'Menu catalogue with photos, descriptions, and prices',
    category: 'deliverable',
    status: 'confirmed',
    description:
      'A public browseable menu listing bakery products with photographs, written descriptions, and item prices.',
    evidence: [
      buildEvidence(
        'EV-01',
        'a menu catalogue with clear product photos, descriptions, and prices',
        [],
        'Explicit deliverable stated directly in the request.',
      ),
    ],
    explanation:
      'Clearly named core deliverable with concrete display fields (photos, descriptions, prices).',
    ambiguityFlags: [],
    relatedQuestionId: null,
    origin: 'source',
    priorityRank: 10,
    priorityTier: 'medium',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: false,
    missingRuleSource: null,
  },
  {
    id: 'R-02',
    title: 'Pre-order form with item, pickup date, and time slot',
    category: 'feature',
    status: 'confirmed',
    description:
      'Customers select a cake or loaf box and choose an in-store pickup date and time slot via an online form.',
    evidence: [
      buildEvidence(
        'EV-02',
        'pre-order form where customers pick a cake or loaf box and choose a pickup date and time slot',
        [],
        'Explicit core user workflow; operational limits are tracked separately in R-11.',
      ),
    ],
    explanation:
      'Confirmed functional scope for pickup ordering. Payment and slot capacity remain blocked by R-10 and R-11.',
    ambiguityFlags: [],
    relatedQuestionId: null,
    origin: 'source',
    priorityRank: 11,
    priorityTier: 'medium',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: false,
    missingRuleSource: null,
  },
  {
    id: 'R-03',
    title: 'Contact page with bakery address and opening hours',
    category: 'deliverable',
    status: 'confirmed',
    description:
      'Dedicated contact page displaying the physical bakery address and weekly opening hours.',
    evidence: [
      buildEvidence(
        'EV-03',
        'a contact page showing our bakery address and opening hours',
        [],
        'Explicit standalone page requirement.',
      ),
    ],
    explanation:
      'Low-risk deliverable with unambiguous content expectations (address and hours still to be supplied during build).',
    ambiguityFlags: [],
    relatedQuestionId: null,
    origin: 'source',
    priorityRank: 12,
    priorityTier: 'low',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: false,
    missingRuleSource: null,
  },
  {
    id: 'R-04',
    title: 'Link to bakery Instagram account',
    category: 'feature',
    status: 'confirmed',
    description:
      'External link directing site visitors to the Briar & Crumb Instagram profile.',
    evidence: [
      buildEvidence(
        'EV-04',
        'a link to our Instagram account',
        [],
        'Simple profile link; no embedded feed API was requested.',
      ),
    ],
    explanation:
      'Explicitly scoped as a link only, avoiding unnecessary social-embed integration.',
    ambiguityFlags: [],
    relatedQuestionId: null,
    origin: 'source',
    priorityRank: 13,
    priorityTier: 'low',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: false,
    missingRuleSource: null,
  },
  {
    id: 'R-05',
    title: 'Client supplies existing logo and bread photos',
    category: 'responsibility',
    status: 'confirmed',
    description:
      'Briar & Crumb already holds a brand logo and most bread photography to hand off to the development team.',
    evidence: [
      buildEvidence(
        'EV-05',
        'We already have a logo and most of our bread photos ready to share',
        [],
        'Confirmed asset availability from the client.',
      ),
    ],
    explanation:
      'Client owns and supplies core visual brand assets. Missing written descriptions are tracked under Q-06.',
    ambiguityFlags: [],
    relatedQuestionId: null,
    origin: 'source',
    priorityRank: 14,
    priorityTier: 'low',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: false,
    missingRuleSource: null,
  },
]

export const SAMPLE_DEPENDENCIES: Dependency[] = [
  {
    id: 'DEP-01',
    sourceId: 'R-10',
    targetId: 'R-02',
    type: 'blocks',
    label: 'Defines checkout flow',
    isCritical: true,
  },
  {
    id: 'DEP-02',
    sourceId: 'R-11',
    targetId: 'R-02',
    type: 'blocks',
    label: 'Sets valid pickup slots',
    isCritical: true,
  },
  {
    id: 'DEP-03',
    sourceId: 'R-12',
    targetId: 'R-02',
    type: 'blocks',
    label: 'Captures submitted orders',
    isCritical: true,
  },
  {
    id: 'DEP-04',
    sourceId: 'R-10',
    targetId: 'R-08',
    type: 'impacts',
    label: 'Gateway fees & build effort',
    isCritical: true,
  },
  {
    id: 'DEP-05',
    sourceId: 'R-08',
    targetId: 'R-09',
    type: 'impacts',
    label: 'Constrains CMS choice',
    isCritical: false,
  },
  {
    id: 'DEP-06',
    sourceId: 'R-09',
    targetId: 'R-01',
    type: 'clarifies',
    label: 'Controls menu data updates',
    isCritical: false,
  },
  {
    id: 'DEP-07',
    sourceId: 'R-13',
    targetId: 'R-01',
    type: 'impacts',
    label: 'Adds allergen fields',
    isCritical: false,
  },
  {
    id: 'DEP-08',
    sourceId: 'R-06',
    targetId: 'R-01',
    type: 'clarifies',
    label: 'Guides layout & imagery',
    isCritical: false,
  },
  {
    id: 'DEP-09',
    sourceId: 'R-14',
    targetId: 'R-07',
    type: 'blocks',
    label: 'DNS & hosting before launch',
    isCritical: false,
  },
  {
    id: 'DEP-10',
    sourceId: 'R-10',
    targetId: 'R-12',
    type: 'impacts',
    label: 'Receipt & refund triggers',
    isCritical: true,
  },
]

export const SAMPLE_QUESTIONS: ClarificationQuestion[] = [
  {
    id: 'Q-01',
    priorityRank: 1,
    priorityTier: 'critical',
    requirementId: 'R-10',
    question:
      'Will customers pay online when placing a pre-order (full payment or deposit), or pay in person at pickup?',
    whyItMatters:
      'Decides whether payment gateway integration, PCI scope, refund workflows, and tax receipts must be built before launch.',
    affectedRequirementIds: ['R-02', 'R-08', 'R-12'],
    resolutionStatus: 'unanswered',
    clientAnswer: '',
    updatedAt: null,
    suggestedResolutionNote:
      'Choosing pay-on-pickup reduces initial complexity; online checkout requires gateway credentials and refund policy.',
  },
  {
    id: 'Q-02',
    priorityRank: 2,
    priorityTier: 'critical',
    requirementId: 'R-11',
    question:
      'What are the maximum orders per pickup slot, minimum advance notice (e.g., 24 or 48 hours), blackout days, and cancellation rules?',
    whyItMatters:
      'Prevents customers from ordering cakes or loaves faster than the kitchen can bake them and confirms delivery is out of scope.',
    affectedRequirementIds: ['R-02'],
    resolutionStatus: 'unanswered',
    clientAnswer: '',
    updatedAt: null,
  },
  {
    id: 'Q-03',
    priorityRank: 3,
    priorityTier: 'critical',
    requirementId: 'R-12',
    question:
      'How should bakery staff receive and track pre-orders (email inbox, simple admin dashboard, daily printable prep sheet, or SMS)?',
    whyItMatters:
      'Directly addresses the core problem of losing phone and Instagram DM orders and shapes backend persistence.',
    affectedRequirementIds: ['R-02', 'R-09'],
    resolutionStatus: 'unanswered',
    clientAnswer: '',
    updatedAt: null,
  },
  {
    id: 'Q-04',
    priorityRank: 4,
    priorityTier: 'high',
    requirementId: 'R-07',
    question:
      'What is the exact target launch date for the autumn market rush, and is there a soft-launch date for staff testing?',
    whyItMatters:
      'Converts "ASAP" into a real calendar milestone so MVP scope can be sequenced realistically.',
    affectedRequirementIds: ['R-01', 'R-02'],
    resolutionStatus: 'unanswered',
    clientAnswer: '',
    updatedAt: null,
  },
  {
    id: 'Q-05',
    priorityRank: 5,
    priorityTier: 'high',
    requirementId: 'R-08',
    question:
      'What is your target one-time build budget range and comfortable monthly spend for hosting, domain, and tools?',
    whyItMatters:
      'Determines whether a custom lightweight app, static site + forms, or hosted e-commerce platform fits best.',
    affectedRequirementIds: ['R-09', 'R-10', 'R-14'],
    resolutionStatus: 'unanswered',
    clientAnswer: '',
    updatedAt: null,
  },
  {
    id: 'Q-06',
    priorityRank: 6,
    priorityTier: 'high',
    requirementId: 'R-09',
    question:
      'How often do daily specials change, how many staff need editing access, and who will write the remaining product descriptions?',
    whyItMatters:
      'Clarifies CMS permissions, training needs, and copywriting handoff dates before launch.',
    affectedRequirementIds: ['R-01', 'R-05'],
    resolutionStatus: 'unanswered',
    clientAnswer: '',
    updatedAt: null,
  },
  {
    id: 'Q-07',
    priorityRank: 7,
    priorityTier: 'high',
    requirementId: 'R-13',
    question:
      'Which allergen and dietary tags (gluten, dairy, nuts, vegan, cross-contamination disclaimer) are required on every menu item?',
    whyItMatters:
      'Ensures menu cards and checkout confirmation capture mandatory food-safety disclosures.',
    affectedRequirementIds: ['R-01', 'R-02'],
    resolutionStatus: 'unanswered',
    clientAnswer: '',
    updatedAt: null,
  },
  {
    id: 'Q-08',
    priorityRank: 8,
    priorityTier: 'medium',
    requirementId: 'R-06',
    question:
      'Can you share 2–3 bakery websites whose look and clarity you admire, and confirm minimum text-size or mobile accessibility priorities?',
    whyItMatters:
      'Replaces subjective phrases like "modern", "warm", and "fast" with agreed visual references and measurable targets.',
    affectedRequirementIds: ['R-01', 'R-03'],
    resolutionStatus: 'unanswered',
    clientAnswer: '',
    updatedAt: null,
  },
  {
    id: 'Q-09',
    priorityRank: 9,
    priorityTier: 'medium',
    requirementId: 'R-14',
    question:
      'Do you already own a domain name and hosting account, and should tax/GST breakdowns appear on order confirmations?',
    whyItMatters:
      'Prevents launch-week delays around DNS access, billing ownership, and invoice compliance.',
    affectedRequirementIds: ['R-07'],
    resolutionStatus: 'unanswered',
    clientAnswer: '',
    updatedAt: null,
  },
]

function buildCategoryBreakdown(reqs: Requirement[]): CategoryBreakdownItem[] {
  const map = new Map<RequirementCategory, CategoryBreakdownItem>()
  for (const req of reqs) {
    const existing = map.get(req.category) ?? {
      category: req.category,
      confirmed: 0,
      unclear: 0,
      missing: 0,
    }
    if (req.status === 'confirmed') existing.confirmed += 1
    if (req.status === 'unclear') existing.unclear += 1
    if (req.status === 'missing') existing.missing += 1
    map.set(req.category, existing)
  }
  return Array.from(map.values())
}

export const SAMPLE_READINESS: ReadinessResult = {
  score: 41,
  maxScore: 100,
  isProvisional: true,
  formulaNote:
    'Illustrative sample demonstration score matching the proposal formula (100 × SUM(w_i × s_i) / SUM(w_i)). Submit a project request on the Request screen for live scoring.',
  counts: {
    confirmed: SAMPLE_REQUIREMENTS.filter((r) => r.status === 'confirmed').length,
    unclear: SAMPLE_REQUIREMENTS.filter((r) => r.status === 'unclear').length,
    missing: SAMPLE_REQUIREMENTS.filter((r) => r.status === 'missing').length,
    total: SAMPLE_REQUIREMENTS.length,
  },
  criticalBlockerIds: SAMPLE_REQUIREMENTS.filter((r) => r.isCriticalBlocker).map((r) => r.id),
  categoryBreakdown: buildCategoryBreakdown(SAMPLE_REQUIREMENTS),
  disclaimer:
    'This score reflects requirement clarity inside the submitted request only. It is not a guarantee of delivery timing, cost accuracy, or project success.',
}

export const SAMPLE_PROJECT_BRIEF: ProjectBrief = {
  projectTitle: 'Briar & Crumb Bakery — Online Ordering Site',
  generatedAt: GENERATED_AT,
  analysisMode: 'sample',
  overview: {
    id: 'brief-overview',
    label: 'Project overview',
    value:
      'A public website for Briar & Crumb Bakery allowing customers to browse the daily menu and submit pre-orders for in-store pickup, replacing ad-hoc phone and Instagram DM order tracking.',
    defaultValue:
      'A public website for Briar & Crumb Bakery allowing customers to browse the daily menu and submit pre-orders for in-store pickup, replacing ad-hoc phone and Instagram DM order tracking.',
    isConfirmed: true,
    isUserEdited: false,
    sourceRequirementIds: ['R-01', 'R-02'],
  },
  timeline: {
    id: 'brief-timeline',
    label: 'Target launch timeline',
    value: 'To be confirmed',
    defaultValue: 'To be confirmed',
    isConfirmed: false,
    isUserEdited: false,
    sourceRequirementIds: ['R-07'],
  },
  confirmedScope: [
    {
      id: 'scope-1',
      label: 'Public menu catalogue',
      detail: 'Displays daily products with photographs, written descriptions, and prices.',
      isConfirmed: true,
      isUserEdited: false,
      sourceRequirementIds: ['R-01'],
    },
    {
      id: 'scope-2',
      label: 'In-store pickup pre-ordering',
      detail:
        'Customers pick a cake or loaf box and select a pickup date and time slot. Payment and slot capacity rules remain excluded from confirmed scope until answered.',
      isConfirmed: true,
      isUserEdited: false,
      sourceRequirementIds: ['R-02'],
    },
    {
      id: 'scope-3',
      label: 'Contact page & Instagram link',
      detail: 'Dedicated page with bakery address and opening hours, plus an outbound link to Instagram.',
      isConfirmed: true,
      isUserEdited: false,
      sourceRequirementIds: ['R-03', 'R-04'],
    },
  ],
  deliverables: [
    {
      id: 'del-1',
      label: 'Menu catalogue view',
      detail: 'Product listings displaying photography, descriptions, and unit prices.',
      isConfirmed: true,
      isUserEdited: false,
      sourceRequirementIds: ['R-01'],
    },
    {
      id: 'del-2',
      label: 'Pickup pre-order form',
      detail: 'Item selection (cake or loaf box) with pickup date and time-slot picker.',
      isConfirmed: true,
      isUserEdited: false,
      sourceRequirementIds: ['R-02'],
    },
    {
      id: 'del-3',
      label: 'Contact page',
      detail: 'Physical address and weekly opening hours.',
      isConfirmed: true,
      isUserEdited: false,
      sourceRequirementIds: ['R-03'],
    },
    {
      id: 'del-4',
      label: 'Instagram profile link',
      detail: 'Outbound profile link (no embedded feed API requested).',
      isConfirmed: true,
      isUserEdited: false,
      sourceRequirementIds: ['R-04'],
    },
  ],
  functionalRequirements: [
    {
      id: 'func-1',
      label: 'Product browsing',
      detail: 'Visitors browse bakery items with image, description, and price.',
      isConfirmed: true,
      isUserEdited: false,
      sourceRequirementIds: ['R-01'],
    },
    {
      id: 'func-2',
      label: 'Pre-order submission',
      detail: 'Visitors select a cake or loaf box along with a preferred pickup date and time slot.',
      isConfirmed: true,
      isUserEdited: false,
      sourceRequirementIds: ['R-02'],
    },
    {
      id: 'func-3',
      label: 'Payment processing',
      detail: 'To be confirmed',
      isConfirmed: false,
      isUserEdited: false,
      sourceRequirementIds: ['R-10'],
    },
    {
      id: 'func-4',
      label: 'Order notifications & tracking',
      detail: 'To be confirmed',
      isConfirmed: false,
      isUserEdited: false,
      sourceRequirementIds: ['R-12'],
    },
  ],
  constraints: [
    {
      id: 'con-1',
      label: 'Budget ceiling',
      detail: 'To be confirmed (client noted budget is "tight" and requested an "affordable" build).',
      isConfirmed: false,
      isUserEdited: false,
      sourceRequirementIds: ['R-08'],
    },
    {
      id: 'con-2',
      label: 'Mobile usability & speed benchmarks',
      detail: 'To be confirmed (client requested "fast on phones" and "easy for older customers").',
      isConfirmed: false,
      isUserEdited: false,
      sourceRequirementIds: ['R-06'],
    },
    {
      id: 'con-3',
      label: 'Allergen & food-safety disclosures',
      detail: 'To be confirmed',
      isConfirmed: false,
      isUserEdited: false,
      sourceRequirementIds: ['R-13'],
    },
  ],
  responsibilities: [
    {
      id: 'resp-1',
      label: 'Logo and bread photography',
      detail: 'Client supplies existing logo and available bread photos.',
      isConfirmed: true,
      isUserEdited: false,
      sourceRequirementIds: ['R-05'],
    },
    {
      id: 'resp-2',
      label: 'Remaining product descriptions',
      detail: 'To be confirmed (client noted descriptions are not yet complete).',
      isConfirmed: false,
      isUserEdited: false,
      sourceRequirementIds: ['R-09'],
    },
    {
      id: 'resp-3',
      label: 'Domain, hosting & tax ownership',
      detail: 'To be confirmed',
      isConfirmed: false,
      isUserEdited: false,
      sourceRequirementIds: ['R-14'],
    },
  ],
  unresolvedDetails: [
    {
      id: 'unres-1',
      label: 'Payment gateway or pay-on-pickup decision',
      detail: 'To be confirmed',
      isConfirmed: false,
      isUserEdited: false,
      sourceRequirementIds: ['R-10'],
    },
    {
      id: 'unres-2',
      label: 'Pickup slot capacity, lead time & cancellations',
      detail: 'To be confirmed',
      isConfirmed: false,
      isUserEdited: false,
      sourceRequirementIds: ['R-11'],
    },
    {
      id: 'unres-3',
      label: 'Order confirmation & kitchen alert channel',
      detail: 'To be confirmed',
      isConfirmed: false,
      isUserEdited: false,
      sourceRequirementIds: ['R-12'],
    },
    {
      id: 'unres-4',
      label: 'Exact target launch date',
      detail: 'To be confirmed',
      isConfirmed: false,
      isUserEdited: false,
      sourceRequirementIds: ['R-07'],
    },
    {
      id: 'unres-5',
      label: 'Daily specials CMS / editing workflow',
      detail: 'To be confirmed',
      isConfirmed: false,
      isUserEdited: false,
      sourceRequirementIds: ['R-09'],
    },
  ],
  deliverablesChecklist: [
    {
      id: 'CHK-01',
      label: 'Menu catalogue page with photos, descriptions, and prices',
      requirementId: 'R-01',
      status: 'confirmed',
      completed: false,
    },
    {
      id: 'CHK-02',
      label: 'Pre-order pickup form (item, date, and time slot)',
      requirementId: 'R-02',
      status: 'confirmed',
      completed: false,
    },
    {
      id: 'CHK-03',
      label: 'Contact page with address and opening hours',
      requirementId: 'R-03',
      status: 'confirmed',
      completed: false,
    },
    {
      id: 'CHK-04',
      label: 'Instagram profile link',
      requirementId: 'R-04',
      status: 'confirmed',
      completed: false,
    },
    {
      id: 'CHK-05',
      label: 'Asset handoff: existing logo and bread photos from client',
      requirementId: 'R-05',
      status: 'confirmed',
      completed: false,
    },
    {
      id: 'CHK-06',
      label: 'Payment handling flow (pending Q-01)',
      requirementId: 'R-10',
      status: 'missing',
      completed: false,
    },
    {
      id: 'CHK-07',
      label: 'Slot capacity & cancellation rules (pending Q-02)',
      requirementId: 'R-11',
      status: 'missing',
      completed: false,
    },
    {
      id: 'CHK-08',
      label: 'Order confirmation & kitchen notification setup (pending Q-03)',
      requirementId: 'R-12',
      status: 'missing',
      completed: false,
    },
    {
      id: 'CHK-09',
      label: 'Allergen & dietary disclosure fields (pending Q-07)',
      requirementId: 'R-13',
      status: 'missing',
      completed: false,
    },
  ],
}

export function createSampleBakeryAnalysis(): AnalysisResult {
  return {
    schemaVersion: '1.2.0-stage4',
    analysisId: 'analysis-sample-bakery-001',
    mode: 'sample',
    provider: 'none_sample',
    degradedReason: null,
    generatedAt: GENERATED_AT,
    warnings: [
      'Sample demonstration data only. Submit any project request on the Request screen for live AI extraction and BriefReady Resolve scoring.',
    ],
    projectRequest: { ...SAMPLE_PROJECT_REQUEST },
    requirements: SAMPLE_REQUIREMENTS.map((r) => ({ ...r, evidence: r.evidence.map((e) => ({ ...e })) })),
    dependencies: SAMPLE_DEPENDENCIES.map((d) => ({ ...d })),
    questions: SAMPLE_QUESTIONS.map((q) => ({ ...q })),
    readiness: {
      ...SAMPLE_READINESS,
      counts: { ...SAMPLE_READINESS.counts },
      criticalBlockerIds: [...SAMPLE_READINESS.criticalBlockerIds],
      categoryBreakdown: SAMPLE_READINESS.categoryBreakdown.map((c) => ({ ...c })),
    },
    brief: {
      ...SAMPLE_PROJECT_BRIEF,
      overview: { ...SAMPLE_PROJECT_BRIEF.overview },
      timeline: { ...SAMPLE_PROJECT_BRIEF.timeline },
      confirmedScope: SAMPLE_PROJECT_BRIEF.confirmedScope.map((i) => ({ ...i })),
      deliverables: SAMPLE_PROJECT_BRIEF.deliverables.map((i) => ({ ...i })),
      functionalRequirements: SAMPLE_PROJECT_BRIEF.functionalRequirements.map((i) => ({ ...i })),
      constraints: SAMPLE_PROJECT_BRIEF.constraints.map((i) => ({ ...i })),
      responsibilities: SAMPLE_PROJECT_BRIEF.responsibilities.map((i) => ({ ...i })),
      unresolvedDetails: SAMPLE_PROJECT_BRIEF.unresolvedDetails.map((i) => ({ ...i })),
      deliverablesChecklist: SAMPLE_PROJECT_BRIEF.deliverablesChecklist.map((i) => ({ ...i })),
    },
  }
}

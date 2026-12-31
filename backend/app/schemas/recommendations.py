"""Pydantic v2 API schemas for BriefReady Recommend (Stage 6D.2)."""

from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

RecommendationDecision = Literal[
    "pending",
    "accepted",
    "deferred",
    "rejected",
    "approved_for_scope",
    "withdrawn",
]

QualitativeTier = Literal["low", "medium", "high", "unknown"]

RecommendationOrigin = Literal["ai_recommendation", "rule_based_recommendation"]

ScopeApprovalActor = Literal[
    "none",
    "reviewer_accepted",
    "reviewer_approved_addition",
    "client_authorization_asserted_by_reviewer",
]


class ReRPAFactors(BaseModel):
    """Normalized [0, 1] heuristic factors for ReRPA ranking."""

    model_config = ConfigDict(extra="forbid")

    value: float = Field(..., ge=0.0, le=1.0)
    scopeRelevance: float = Field(..., ge=0.0, le=1.0)
    riskReduction: float = Field(..., ge=0.0, le=1.0)
    dependencyCompatibility: float = Field(..., ge=0.0, le=1.0)
    effort: float = Field(..., ge=0.0, le=1.0)


class ReRPABreakdown(BaseModel):
    """Deterministic score breakdown: 100 * (0.30V + 0.25F + 0.20R + 0.15D + 0.10(1 - E))."""

    model_config = ConfigDict(extra="forbid")

    formulaId: Literal["rerpa_v1"] = "rerpa_v1"
    rawScore: float = Field(..., ge=0.0, le=100.0)
    displayScore: float = Field(..., ge=0.0, le=100.0)
    factors: ReRPAFactors
    weightedValue: float
    weightedRelevance: float
    weightedRisk: float
    weightedCompatibility: float
    weightedEffortBenefit: float
    explanation: str


class ProposedDependencyRef(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sourceId: str = Field(..., min_length=1, max_length=24)
    label: str = Field(..., max_length=140)
    type: Literal["depends_on", "impacts", "clarifies"] = "depends_on"


class RecommendationItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    projectRevisionId: str
    title: str = Field(..., max_length=160)
    description: str = Field(..., max_length=600)
    category: Literal[
        "deliverable",
        "feature",
        "design",
        "constraint",
        "timeline",
        "responsibility",
        "commercial",
        "operations",
        "technical",
    ]
    rationale: str = Field(..., max_length=500)
    relatedRequirementIds: List[str] = Field(default_factory=list)
    relationshipType: Literal["requirement_specific", "project_wide", "uncertain"] = "project_wide"
    relationshipReason: Optional[str] = None
    expectedBenefit: str = Field(..., max_length=350)
    potentialDisadvantages: str = Field(..., max_length=350)
    relativeComplexity: QualitativeTier = "medium"
    effortCategory: QualitativeTier = "medium"
    budgetImpact: QualitativeTier = "unknown"
    timelineImpact: QualitativeTier = "unknown"
    proposedWeight: int = Field(default=3, ge=1, le=5)
    proposedDependencies: List[ProposedDependencyRef] = Field(default_factory=list)
    uncertaintyNote: str = "Preliminary estimate — confirm effort, budget, and timeline impact with the client."
    factorExplanations: Dict[str, str] = Field(default_factory=dict)
    rerpa: ReRPABreakdown
    origin: RecommendationOrigin
    provider: str
    modelUsed: Optional[str] = None
    decisionState: RecommendationDecision = "pending"
    approvalActor: ScopeApprovalActor = "none"
    isConfirmedDetail: bool = False
    appliedRequirementId: Optional[str] = None
    contextOnlyNote: str = (
        "Related client requirements provide relevance context only — they do not indicate the client requested this addition."
    )


class FilteredCandidateInfo(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str
    reason: str


class GenerateRecommendationsResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectRevisionId: str
    provider: str
    modelUsed: Optional[str] = None
    credentialSource: str = "unavailable"
    isFallback: bool = False
    fallbackReason: Optional[str] = None
    processingDurationMs: int = Field(..., ge=0)
    generatedCandidateCount: int = Field(..., ge=0)
    validatedCount: int = Field(..., ge=0)
    filteredOutCount: int = Field(..., ge=0)
    filteredReasons: List[FilteredCandidateInfo] = Field(default_factory=list)
    recommendations: List[RecommendationItem] = Field(default_factory=list)
    notice: Optional[str] = None


class DecisionHistoryEntry(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recommendationId: str
    title: str
    fromState: RecommendationDecision
    toState: RecommendationDecision
    timestamp: str
    actor: str = "reviewer_local"
    note: str = ""


class ScopeImpactSummary(BaseModel):
    """Reusable deterministic simulation summary (also prepares Stage 6D.3 What-If Lab)."""

    model_config = ConfigDict(extra="forbid")

    isSimulation: bool = True
    currentRevisionId: str
    proposedCount: int = Field(..., ge=0)
    currentPrs: Optional[int] = None
    projectedPrs: Optional[int] = None
    prsDelta: Optional[float] = None
    currentTotalWeight: int = Field(..., ge=0)
    projectedTotalWeight: int = Field(..., ge=0)
    currentConfirmedWeight: int = Field(..., ge=0)
    projectedConfirmedWeight: int = Field(..., ge=0)
    addedDependenciesCount: int = Field(..., ge=0)
    potentialBlockerIds: List[str] = Field(default_factory=list)
    additionalQuestionCount: int = Field(..., ge=0)
    budgetImpactSummary: QualitativeTier = "unknown"
    timelineImpactSummary: QualitativeTier = "unknown"
    explanation: str


class ScopeDecisionInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recommendationId: str
    markAsConfirmedDetail: bool = False


class ScopeApplyPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Literal["approve", "withdraw"]
    expectedRevisionId: str
    explicitApprovalConfirmed: bool = False
    clientAuthorizationAsserted: bool = False
    recommendationIds: List[str] = Field(default_factory=list, max_length=12)
    markConfirmedIds: List[str] = Field(default_factory=list, max_length=12)
    recommendations: List[RecommendationItem] = Field(default_factory=list, max_length=20)

    @model_validator(mode="after")
    def require_explicit_approval(self) -> "ScopeApplyPayload":
        if self.action == "approve" and not self.explicitApprovalConfirmed:
            raise ValueError("Explicit reviewer approval confirmation is required before adding recommendations to scope.")
        return self

"""Pydantic v2 API contracts for BriefReady What-If Lab (Stage 6D.3).

Also defines reusable ScopeGuard-preparation snapshot interfaces (`ProjectSnapshot`,
`ScopeChangeSummary`) without implementing ScopeGuard itself.

All simulated calculations are computed strictly deterministically on the backend
with ZERO external AI calls and ZERO mutation of canonical project state.
"""

from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.contract import AnalysisResult, RequirementStatus, ScopeMembership
from app.schemas.recommendations import RecommendationItem

PlanningMode = Literal["minimum_questions", "blocker_first"]

PlanningStrategy = Literal[
    "exact",
    "bounded_exact",
    "greedy_heuristic",
    "unreachable",
    "insufficient_data",
]


class SimulationAssumption(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Literal[
        "hypothetical_confirm",
        "hypothetical_add_unresolved",
        "hypothetical_add_confirmed",
    ]
    targetId: str
    label: str
    note: str


class RequirementMarginalGain(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requirementId: str
    title: str
    status: RequirementStatus
    scopeMembership: ScopeMembership
    importanceWeight: int = Field(..., ge=1, le=5)
    mrgPoints: Optional[float] = None
    isApplicable: bool
    reason: str
    rrpaScore100: Optional[float] = None
    isCriticalBlocker: bool = False
    directDownstreamCount: int = Field(default=0, ge=0)
    transitiveDownstreamCount: int = Field(default=0, ge=0)
    relatedQuestionId: Optional[str] = None
    blockedByIds: List[str] = Field(default_factory=list)


class DependencyImpactSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    currentCriticalBlockerIds: List[str] = Field(default_factory=list)
    projectedCriticalBlockerIds: List[str] = Field(default_factory=list)
    resolvedBlockerIds: List[str] = Field(default_factory=list)
    remainingBlockerIds: List[str] = Field(default_factory=list)
    newlyUnblockedIds: List[str] = Field(default_factory=list)
    stillBlockedIds: List[str] = Field(default_factory=list)
    dependencyUnlockCount: int = Field(default=0, ge=0)
    directDownstreamByResolved: Dict[str, int] = Field(default_factory=dict)
    transitiveDownstreamUniqueCount: int = Field(default=0, ge=0)
    remainingPrerequisitesByTarget: Dict[str, List[str]] = Field(default_factory=dict)
    inferredCandidateImpacts: List[str] = Field(default_factory=list)
    cycles: List[List[str]] = Field(default_factory=list)
    isAcyclic: bool = True


class WhatIfRecommendationInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recommendation: RecommendationItem
    markConfirmed: bool = False


class WhatIfSimulationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    analysis: AnalysisResult
    expectedRevisionId: Optional[str] = Field(default=None, max_length=64)
    resolvedRequirementIds: List[str] = Field(default_factory=list, max_length=60)
    proposedRecommendations: List[WhatIfRecommendationInput] = Field(default_factory=list, max_length=12)


class WhatIfSimulationResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    isSimulation: Literal[True] = True
    baseRevisionId: str
    isStaleRevision: bool = False
    hasInsufficientData: bool = False
    baselineConfirmedWeight: int = Field(..., ge=0)
    baselineTotalWeight: int = Field(..., ge=0)
    baselinePrsExact: Optional[float] = None
    baselinePrsRounded: Optional[int] = None
    projectedConfirmedWeight: int = Field(..., ge=0)
    projectedTotalWeight: int = Field(..., ge=0)
    projectedPrsExact: Optional[float] = None
    projectedPrsRounded: Optional[int] = None
    prsDeltaPoints: Optional[float] = None
    baselineAssessment: str
    projectedAssessment: str
    readyAllowedBaseline: bool = False
    readyAllowedProjected: bool = False
    maxPossibleFixedScopePrs: Optional[float] = None
    maxReachableWithQuestionsPrs: Optional[float] = None
    selectedRequirementIds: List[str] = Field(default_factory=list)
    selectedRecommendationIds: List[str] = Field(default_factory=list)
    marginalGains: List[RequirementMarginalGain] = Field(default_factory=list)
    dependencyImpact: DependencyImpactSummary
    assumptions: List[SimulationAssumption] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    formulaNote: str = (
        "Simulation uses frozen Slide 6 PRS = 100 × SUM(w_i × s_i) / SUM(w_i), s_i ∈ {1,0}; "
        "MRG_i = 100 × w_i × (1 − s_i) / W (fixed scope only). Engineering heuristic, not a guarantee."
    )


class ClarificationPlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    analysis: AnalysisResult
    expectedRevisionId: Optional[str] = Field(default=None, max_length=64)
    targetPrs: float = Field(..., ge=0.0, le=100.0)
    mode: PlanningMode = "minimum_questions"

    @field_validator("targetPrs")
    @classmethod
    def check_finite(cls, v: float) -> float:
        import math
        if not math.isfinite(v):
            raise ValueError("targetPrs must be a finite number between 0 and 100.")
        return v


class PlannedQuestionStep(BaseModel):
    model_config = ConfigDict(extra="forbid")

    order: int = Field(..., ge=1)
    questionId: str
    question: str
    coveredRequirementIds: List[str] = Field(default_factory=list)
    addedWeight: int = Field(..., ge=0)
    clearsBlockerIds: List[str] = Field(default_factory=list)
    cumulativeConfirmedWeight: int = Field(..., ge=0)
    cumulativePrsExact: float
    cumulativePrsRounded: int
    rrpaScore100: Optional[float] = None


class ClarificationPlanResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    isSimulation: Literal[True] = True
    baseRevisionId: str
    isStaleRevision: bool = False
    targetPrs: float
    mode: PlanningMode
    strategy: PlanningStrategy
    isOptimalGuaranteed: bool = False
    currentConfirmedWeight: int = Field(..., ge=0)
    totalActiveWeight: int = Field(..., ge=0)
    currentPrsExact: Optional[float] = None
    requiredConfirmedWeight: int = Field(..., ge=0)
    requiredAdditionalWeight: int = Field(..., ge=0)
    plannedAddedWeight: int = Field(..., ge=0)
    projectedConfirmedWeight: int = Field(..., ge=0)
    projectedPrsExact: Optional[float] = None
    projectedPrsRounded: Optional[int] = None
    distinctQuestionCount: int = Field(..., ge=0)
    targetReachable: bool = False
    maxPossibleFixedScopePrs: Optional[float] = None
    maxReachableWithQuestionsPrs: Optional[float] = None
    blockersAddressedIds: List[str] = Field(default_factory=list)
    remainingBlockerIds: List[str] = Field(default_factory=list)
    targetReachedWithBlockersRemaining: bool = False
    steps: List[PlannedQuestionStep] = Field(default_factory=list)
    searchStatesExplored: int = Field(default=0, ge=0)
    executionTimeMs: float = Field(default=0.0, ge=0.0)
    explanation: str
    warnings: List[str] = Field(default_factory=list)


class SimulationScenarioInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., min_length=1, max_length=40)
    name: str = Field(..., min_length=1, max_length=100)
    baseRevisionId: str
    selectedRequirementIds: List[str] = Field(default_factory=list, max_length=60)
    proposedRecommendations: List[WhatIfRecommendationInput] = Field(default_factory=list, max_length=12)
    planningStrategy: Optional[str] = None


class SimulationScenario(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    baseRevisionId: str
    isStale: bool = False
    selectedRequirementIds: List[str] = Field(default_factory=list)
    selectedRecommendationIds: List[str] = Field(default_factory=list)
    assumptions: List[SimulationAssumption] = Field(default_factory=list)
    baselinePrsExact: Optional[float] = None
    projectedPrsExact: Optional[float] = None
    prsDeltaPoints: Optional[float] = None
    resolvedBlockerIds: List[str] = Field(default_factory=list)
    remainingBlockerIds: List[str] = Field(default_factory=list)
    newlyUnblockedIds: List[str] = Field(default_factory=list)
    dependencyUnlockCount: int = Field(default=0, ge=0)
    planningStrategy: Optional[str] = None
    warnings: List[str] = Field(default_factory=list)


class ScenarioComparisonRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    analysis: AnalysisResult
    scenarios: List[SimulationScenarioInput] = Field(..., max_length=3)


class ScenarioComparisonResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    isSimulation: Literal[True] = True
    currentRevisionId: str
    hasMixedOrStaleRevisions: bool = False
    scenarios: List[SimulationScenario] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Reusable Future ScopeGuard Interfaces (NOT implemented in Stage 6D.3)
# ---------------------------------------------------------------------------

class ProjectSnapshot(BaseModel):
    """Immutable snapshot contract reserved for future Stage 6D.4 ScopeGuard."""

    model_config = ConfigDict(extra="forbid")

    snapshotId: str
    revisionId: str
    createdAt: str
    inputMode: Literal["complete_request", "partial_update"] = "complete_request"
    analysis: AnalysisResult


class ScopeChangeSummary(BaseModel):
    """Typed diff summary placeholder reserved for future Stage 6D.4 ScopeGuard."""

    model_config = ConfigDict(extra="forbid")

    baseRevisionId: str
    comparedRevisionId: str
    inputMode: Literal["complete_request", "partial_update"]
    addedRequirementIds: List[str] = Field(default_factory=list)
    removedRequirementIds: List[str] = Field(default_factory=list)
    modifiedRequirementIds: List[str] = Field(default_factory=list)
    prsBeforeExact: Optional[float] = None
    prsAfterExact: Optional[float] = None
    newlyTriggeredBlockerIds: List[str] = Field(default_factory=list)

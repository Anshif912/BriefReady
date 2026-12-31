"""Canonical BriefReady API contract schemas (1.2.0-stage4).

Maintains full compatibility with Stage 1-3 payloads while adding real BriefReady
Resolve deterministic outputs:
- Exact Slide 6 Project Readiness Score (`100 * SUM(w_i * s_i) / SUM(w_i)`, s_i in {1,0})
- Exact Slide 6 RRPA (`P = 0.4C + 0.35D + 0.25R`) with factor breakdown
- NetworkX Dependency Intelligence with provenance, cycle/SCC detection & blockers
- Separate client clarification answer provenance (`AnswerEvidence`)
"""

from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.voicetrace import RequirementAudioEvidence, VoiceSourceMetadata
from app.schemas.recommendations import DecisionHistoryEntry

SchemaVersion = Literal["1.0.0-provisional", "1.1.0-stage3", "1.2.0-stage4"]

RequirementStatus = Literal["confirmed", "unclear", "missing"]

RequirementCategory = Literal[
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

AnalysisMode = Literal["sample", "ai_assisted", "rule_based"]

AIProvider = Literal["none_sample", "gemini", "groq", "deterministic_rules"]

DependencyType = Literal["blocks", "depends_on", "clarifies", "impacts"]

DependencyProvenance = Literal["explicit_client", "domain_rule", "inferred_candidate"]

PriorityTier = Literal["critical", "high", "medium", "low"]

QuestionResolutionStatus = Literal["unanswered", "answered", "accepted_sample"]

RequirementOrigin = Literal["source", "domain_rule", "ai_gap", "user_edit", "voice_transcript"]

ScopeMembership = Literal[
    "active",
    "conditional_active",
    "excluded",
    "optional_unapproved",
    "future_phase",
    "unresolved_membership",
]

ReadinessStatus = Literal["sample_provisional", "pending_stage4", "insufficient_data", "ready"]


class AnalyzeRequestPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectName: str = Field(default="", max_length=160)
    rawText: str = Field(..., max_length=50000)
    inputLanguage: Optional[str] = Field(default=None, max_length=16)
    voiceSource: Optional[VoiceSourceMetadata] = None


class ProjectRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    projectName: str
    projectDomain: str
    rawText: str
    characterCount: int
    submittedAt: str
    isSample: bool = False


class Evidence(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    quote: str
    startOffset: int = Field(..., ge=0)
    endOffset: int = Field(..., ge=0)
    ambiguityTerms: List[str] = Field(default_factory=list)
    note: Optional[str] = None
    offsetVerified: bool = True
    supportCheck: Literal["supported", "weak_lexical_match", "ambiguous_repeat", "contradicted"] = "supported"
    verificationMethod: Optional[str] = None
    verificationStatus: Optional[Literal["supported", "contradicted", "insufficient_evidence", "verification_unavailable"]] = None
    verificationReason: Optional[str] = None
    sourceLanguage: Optional[str] = None

    @model_validator(mode="after")
    def validate_span_order(self) -> "Evidence":
        if self.endOffset <= self.startOffset:
            raise ValueError("endOffset must be strictly greater than startOffset")
        return self


class AnswerEvidence(BaseModel):
    """Separate provenance record for answers submitted after the initial request.

    Never fabricates a quotation inside ProjectRequest.rawText.
    """

    model_config = ConfigDict(extra="forbid")

    text: str = Field(..., max_length=2000)
    recordedAt: str
    provenance: Literal["client_clarification"] = "client_clarification"
    humanConfirmed: bool = False
    specificEnough: bool = False


class RRPABreakdown(BaseModel):
    """Factor decomposition for BuildWithBold.pdf Slide 6: P = 0.4C + 0.35D + 0.25R."""

    model_config = ConfigDict(extra="forbid")

    formulaId: Literal["proposal_rrpa_v1"] = "proposal_rrpa_v1"
    rawScore: float = Field(..., ge=0.0, le=1.0)
    score100: float = Field(..., ge=0.0, le=100.0)
    tier: PriorityTier
    criticality: float = Field(..., ge=0.0, le=1.0)
    dependencyImpact: float = Field(..., ge=0.0, le=1.0)
    reworkRisk: float = Field(..., ge=0.0, le=1.0)
    uncertaintyFactor: float = Field(..., ge=0.0, le=1.0)
    timeSensitivity: float = Field(..., ge=0.0, le=1.0)
    deadlineState: Literal["explicit_urgent", "explicit_near", "explicit_later", "vague_relative", "unknown"]
    weightedCriticality: float = Field(..., ge=0.0, le=1.0)
    weightedDependency: float = Field(..., ge=0.0, le=1.0)
    weightedRework: float = Field(..., ge=0.0, le=1.0)
    explanation: str


class Requirement(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    title: str
    category: RequirementCategory
    status: RequirementStatus
    description: str
    evidence: List[Evidence] = Field(default_factory=list)
    audioEvidence: List[RequirementAudioEvidence] = Field(default_factory=list)
    clarificationAnswer: Optional[AnswerEvidence] = None
    explanation: str
    ambiguityFlags: List[str] = Field(default_factory=list)
    relatedQuestionId: Optional[str] = None
    origin: RequirementOrigin
    scopeMembership: ScopeMembership = "active"
    excludedFromScore: bool = False
    importanceWeight: int = Field(default=3, ge=1, le=5)
    weightReason: Optional[str] = None
    priorityRank: int = Field(..., ge=1)
    priorityTier: PriorityTier
    rrpaScorePlaceholder: Optional[float] = None
    rrpa: Optional[RRPABreakdown] = None
    isCriticalBlocker: bool = False
    directDownstreamCount: int = Field(default=0, ge=0)
    transitiveDownstreamCount: int = Field(default=0, ge=0)
    blockedByIds: List[str] = Field(default_factory=list)
    missingRuleSource: Optional[str] = None

    @model_validator(mode="after")
    def missing_has_no_evidence(self) -> "Requirement":
        if self.status == "missing" and len(self.evidence) > 0:
            raise ValueError("Missing requirements must never carry fabricated evidence.")
        return self


class Dependency(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    sourceId: str
    targetId: str
    type: DependencyType
    label: str
    reason: Optional[str] = None
    provenance: DependencyProvenance = "inferred_candidate"
    isCritical: bool = False
    isAuthoritative: bool = False


class DependencyAnalysisSummarySchema(BaseModel):
    model_config = ConfigDict(extra="forbid")

    nodeCount: int = Field(..., ge=0)
    edgeCount: int = Field(..., ge=0)
    isAcyclic: bool = True
    cycles: List[List[str]] = Field(default_factory=list)
    stronglyConnectedGroups: List[List[str]] = Field(default_factory=list)
    topologicalOrder: Optional[List[str]] = None
    criticalBlockerIds: List[str] = Field(default_factory=list)


class ClarificationQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    priorityRank: int = Field(..., ge=1)
    priorityTier: PriorityTier
    requirementId: str
    question: str
    whyItMatters: str
    affectedRequirementIds: List[str] = Field(default_factory=list)
    resolutionStatus: QuestionResolutionStatus = "unanswered"
    clientAnswer: str = ""
    updatedAt: Optional[str] = None
    suggestedResolutionNote: Optional[str] = None
    answerType: str = "text"
    suggestedOptions: List[str] = Field(default_factory=list)
    rrpaScore100: Optional[float] = None
    rrpaExplanation: Optional[str] = None


class CategoryBreakdownItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: RequirementCategory
    confirmed: int = Field(..., ge=0)
    unclear: int = Field(..., ge=0)
    missing: int = Field(..., ge=0)


class CategoryReadinessScore(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: RequirementCategory
    score: float = Field(..., ge=0.0, le=100.0)
    weightedConfirmed: int = Field(..., ge=0)
    totalWeight: int = Field(..., ge=0)
    confirmed: int = Field(..., ge=0)
    unclear: int = Field(..., ge=0)
    missing: int = Field(..., ge=0)


class ReadinessCounts(BaseModel):
    model_config = ConfigDict(extra="forbid")

    confirmed: int = Field(..., ge=0)
    unclear: int = Field(..., ge=0)
    missing: int = Field(..., ge=0)
    total: int = Field(..., ge=0)


class ReadinessResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    score: Optional[int] = Field(default=None, ge=0, le=100)
    maxScore: int = 100
    status: ReadinessStatus = "ready"
    isProvisional: bool = False
    assessment: str = "Not evaluated"
    assessmentNote: Optional[str] = None
    readyAllowed: bool = False
    formulaId: str = "proposal_prs_v1"
    formulaNote: str
    totalWeight: int = Field(default=0, ge=0)
    weightedConfirmed: int = Field(default=0, ge=0)
    weightedUnclear: int = Field(default=0, ge=0)
    weightedMissing: int = Field(default=0, ge=0)
    criticalBlockerCount: int = Field(default=0, ge=0)
    counts: ReadinessCounts
    criticalBlockerIds: List[str] = Field(default_factory=list)
    categoryBreakdown: List[CategoryBreakdownItem] = Field(default_factory=list)
    categoryScores: List[CategoryReadinessScore] = Field(default_factory=list)
    disclaimer: str


class BriefField(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    label: str
    value: str
    isConfirmed: bool
    isClarified: bool = False
    isUserEdited: bool = False
    sourceRequirementIds: List[str] = Field(default_factory=list)
    defaultValue: str
    provenanceNote: Optional[str] = None


class BriefListItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    label: str
    detail: str
    isConfirmed: bool
    isClarified: bool = False
    isUserEdited: bool = False
    sourceRequirementIds: List[str] = Field(default_factory=list)


class ChecklistItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    label: str
    requirementId: str
    status: RequirementStatus
    completed: bool = False


class ProjectBrief(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectTitle: str
    generatedAt: str
    analysisMode: AnalysisMode
    overview: BriefField
    objectives: List[BriefListItem] = Field(default_factory=list)
    timeline: BriefField
    confirmedScope: List[BriefListItem] = Field(default_factory=list)
    deliverables: List[BriefListItem] = Field(default_factory=list)
    functionalRequirements: List[BriefListItem] = Field(default_factory=list)
    constraints: List[BriefListItem] = Field(default_factory=list)
    responsibilities: List[BriefListItem] = Field(default_factory=list)
    unresolvedDetails: List[BriefListItem] = Field(default_factory=list)
    excludedScope: List[BriefListItem] = Field(default_factory=list)
    deliverablesChecklist: List[ChecklistItem] = Field(default_factory=list)


class ProviderAttemptInfo(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: AIProvider
    outcome: Literal["succeeded", "failed", "skipped"]
    durationMs: int = Field(..., ge=0)
    errorCode: Optional[str] = None
    note: Optional[str] = None


class CapabilityIndicators(BaseModel):
    model_config = ConfigDict(extra="forbid")

    extraction: Literal["live_ai", "rule_based", "sample"]
    evidenceVerification: Literal["verified_utf16"] = "verified_utf16"
    readinessScoring: Literal["deterministic_prs_v1", "pending", "sample_provisional"]
    dependencyIntelligence: Literal["deterministic_networkx_v1", "pending_candidates_only", "sample_provisional"]
    rrpaRanking: Literal["deterministic_rrpa_v1", "pending", "sample_provisional"]
    clarificationQuestions: Literal["prioritised_deterministic", "candidate_questions", "pending", "sample"]


class AnalysisMetadata(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fallbackUsed: bool = False
    fallbackReason: Optional[str] = None
    attemptedProviders: List[ProviderAttemptInfo] = Field(default_factory=list)
    processingDurationMs: int = Field(..., ge=0)
    promptVersion: str
    modelUsed: Optional[str] = None
    injectionSignalsDetected: int = Field(default=0, ge=0)
    evidenceRejectedCount: int = Field(default=0, ge=0)
    evidenceDowngradedCount: int = Field(default=0, ge=0)
    capabilities: CapabilityIndicators
    limitations: List[str] = Field(default_factory=list)


class AnalysisResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    schemaVersion: SchemaVersion = "1.2.0-stage4"
    analysisId: str
    mode: AnalysisMode
    provider: AIProvider
    degradedReason: Optional[str] = None
    generatedAt: str
    warnings: List[str] = Field(default_factory=list)
    projectRequest: ProjectRequest
    requirements: List[Requirement]
    dependencies: List[Dependency]
    dependencyAnalysis: Optional[DependencyAnalysisSummarySchema] = None
    questions: List[ClarificationQuestion]
    readiness: ReadinessResult
    brief: ProjectBrief
    metadata: Optional[AnalysisMetadata] = None
    voiceSource: Optional[VoiceSourceMetadata] = None
    scopeRevisionId: str = "rev-1"
    decisionHistory: List[DecisionHistoryEntry] = Field(default_factory=list)


class ClarificationAnswerUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    requirementId: str = Field(..., min_length=1, max_length=24)
    answerText: str = Field(default="", max_length=2000)
    humanConfirmed: bool = False


class RecalculateRequestPayload(BaseModel):
    """Input for POST /api/v1/resolve/recalculate.

    Client-supplied scores, weights, graph metrics, and RRPA values are NEVER
    trusted; the server recomputes everything deterministically from requirements
    and answer updates.
    """

    model_config = ConfigDict(extra="forbid")

    analysis: AnalysisResult
    answerUpdates: List[ClarificationAnswerUpdate] = Field(default_factory=list, max_length=60)

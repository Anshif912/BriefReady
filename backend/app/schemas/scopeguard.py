"""Pydantic v2 API contracts for BriefReady ScopeGuard (Stage 6D.4).

Extends the Stage 6D.3 `ProjectSnapshot` / `ScopeChangeSummary` foundation with
immutable versioned snapshots, multi-source UTF-16 evidence provenance, 6-stage
semantic change matching, Scope Change Exposure (SCE), Dependency Blast Radius (DBR),
Readiness Delta, and human-controlled approval/restoration lifecycles.
"""

from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.contract import (
    AnalysisResult,
    RequirementCategory,
    RequirementStatus,
    ScopeMembership,
)
from app.schemas.recommendations import RecommendationItem

MAX_WORKSPACE_VERSIONS = 10

ScopeUpdateMode = Literal["partial_update", "complete_revision"]

ChangeType = Literal[
    "added",
    "modified",
    "explicitly_removed",
    "potentially_removed",
    "unchanged",
    "conflict",
    "scope_membership_changed",
    "uncertain_match",
]

ChangeReviewDecision = Literal[
    "pending",
    "approved",
    "rejected",
    "deferred",
    "requires_clarification",
]

ConflictKind = Literal[
    "none",
    "intentional_revision",
    "simultaneous_contradiction",
    "ambiguous_replacement",
    "missing_information",
]

SourceDocumentKind = Literal[
    "original_request",
    "voice_transcript",
    "partial_update",
    "complete_revision",
    "clarification_answer",
    "approved_recommendation",
]


class ScopeSourceDocument(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sourceId: str
    kind: SourceDocumentKind
    title: str = Field(..., max_length=160)
    rawText: str = Field(..., max_length=50000)
    createdAt: str
    versionNumber: int = Field(..., ge=1)
    isVoiceTranscript: bool = False


class VersionedEvidenceRef(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sourceId: str
    quote: str
    startUtf16: int = Field(..., ge=0)
    endUtf16: int = Field(..., ge=0)
    evidenceType: Literal["source_quote", "voice_transcript", "client_clarification", "approved_addition"] = "source_quote"
    versionNumber: int = Field(default=1, ge=1)


class ExtractedUpdateClause(BaseModel):
    """Normalized candidate requirement extracted from a new client message/revision."""

    model_config = ConfigDict(extra="ignore")

    tempId: str = Field(..., min_length=1, max_length=24)
    title: str = Field(..., min_length=2, max_length=180)
    description: str = Field(..., min_length=2, max_length=800)
    category: RequirementCategory = "feature"
    status: RequirementStatus = "confirmed"
    scopeMembership: ScopeMembership = "active"
    isExplicitRemoval: bool = False
    isCosmeticOnly: bool = False
    quote: str = Field(default="", max_length=500)
    suggestedMatchReqId: Optional[str] = None
    importanceWeight: int = Field(default=3, ge=1, le=5)
    conflictNote: Optional[str] = None

    @field_validator("category", mode="before")
    @classmethod
    def _norm_category(cls, v: object) -> str:
        s = str(v or "feature").strip().lower().replace("-", "_").replace(" ", "_")
        aliases = {
            "functional": "feature",
            "non_functional": "constraint",
            "nonfunctional": "constraint",
            "budget": "commercial",
            "cost": "commercial",
            "pricing": "commercial",
            "schedule": "timeline",
            "deadline": "timeline",
            "ui": "design",
            "ux": "design",
            "integration": "technical",
            "security": "constraint",
            "scope": "deliverable",
        }
        s = aliases.get(s, s)
        allowed = {"deliverable", "feature", "design", "constraint", "timeline", "responsibility", "commercial", "operations", "technical"}
        return s if s in allowed else "feature"

    @field_validator("status", mode="before")
    @classmethod
    def _norm_status(cls, v: object) -> str:
        s = str(v or "unclear").strip().lower()
        if s in ("confirmed", "explicit"):
            return "confirmed"
        if s == "missing":
            return "missing"
        return "unclear"

    @field_validator("scopeMembership", mode="before")
    @classmethod
    def _norm_membership(cls, v: object) -> str:
        s = str(v or "active").strip().lower().replace("-", "_").replace(" ", "_")
        aliases = {
            "in_scope": "active",
            "confirmed_active": "active",
            "mandatory": "active",
            "conditional": "conditional_active",
            "out_of_scope": "excluded",
            "exclude": "excluded",
            "removed": "excluded",
            "optional": "optional_unapproved",
            "future": "future_phase",
            "phase_two": "future_phase",
            "phase_2": "future_phase",
        }
        s = aliases.get(s, s)
        allowed = {"active", "conditional_active", "excluded", "optional_unapproved", "future_phase", "unresolved_membership"}
        return s if s in allowed else "active"

    @field_validator("importanceWeight", mode="before")
    @classmethod
    def _norm_weight(cls, v: object) -> int:
        try:
            n = int(round(float(v)))  # type: ignore[arg-type]
        except Exception:
            return 3
        return max(1, min(5, n))

    @field_validator("title", mode="before")
    @classmethod
    def _norm_title(cls, v: object) -> str:
        s = str(v or "").strip()
        return s[:180] if len(s) >= 2 else "Updated requirement"

    @field_validator("description", mode="before")
    @classmethod
    def _norm_desc(cls, v: object) -> str:
        s = str(v or "").strip()
        return s[:800] if len(s) >= 2 else "Updated requirement details."

    @field_validator("quote", mode="before")
    @classmethod
    def _norm_quote(cls, v: object) -> str:
        return str(v or "").strip()[:500]


class ScopeChangeCandidate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    changeId: str
    oldRequirementId: Optional[str] = None
    newRequirementId: Optional[str] = None
    changeTypes: List[ChangeType] = Field(default_factory=list)
    primaryChangeType: ChangeType
    category: RequirementCategory = "feature"
    previousTitle: Optional[str] = None
    proposedTitle: Optional[str] = None
    previousDescription: Optional[str] = None
    proposedDescription: Optional[str] = None
    previousStatus: Optional[RequirementStatus] = None
    proposedStatus: Optional[RequirementStatus] = None
    previousScopeMembership: Optional[ScopeMembership] = None
    proposedScopeMembership: Optional[ScopeMembership] = None
    previousWeight: int = Field(default=0, ge=0, le=5)
    proposedWeight: int = Field(default=0, ge=0, le=5)
    previousEvidence: List[VersionedEvidenceRef] = Field(default_factory=list)
    newEvidence: List[VersionedEvidenceRef] = Field(default_factory=list)
    hasHistoricalAudioEvidence: bool = False
    matchScore: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    matchStrategy: str = "deterministic"
    matchRationale: str = ""
    conflictKind: ConflictKind = "none"
    clarificationQuestion: Optional[str] = None
    validationWarnings: List[str] = Field(default_factory=list)
    decision: ChangeReviewDecision = "pending"
    preserveHistoricalAnswer: bool = False
    historicalAnswerInvalidated: bool = False
    isSubstantive: bool = True


class ImpactPath(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sourceId: str
    targetId: str
    label: str
    provenance: Literal["explicit_client", "domain_rule", "inferred_candidate"]
    isRemovedPrerequisite: bool = False


class ScopeImpactMetrics(BaseModel):
    model_config = ConfigDict(extra="forbid")

    baselineConfirmedWeight: int = Field(..., ge=0)
    baselineTotalWeight: int = Field(..., ge=0)
    baselinePrsExact: Optional[float] = None
    baselinePrsRounded: Optional[int] = None
    proposedConfirmedWeight: int = Field(..., ge=0)
    proposedTotalWeight: int = Field(..., ge=0)
    proposedPrsExact: Optional[float] = None
    proposedPrsRounded: Optional[int] = None
    prsDeltaPoints: Optional[float] = None
    sceExact: Optional[float] = None
    sceChangedWeight: int = Field(default=0, ge=0)
    sceUnionWeight: int = Field(default=0, ge=0)
    sceHasInsufficientData: bool = False
    directChangedCount: int = Field(default=0, ge=0)
    dbrCount: int = Field(default=0, ge=0)
    dbrPercent: Optional[float] = None
    combinedAffectedCount: int = Field(default=0, ge=0)
    directChangedIds: List[str] = Field(default_factory=list)
    indirectImpactedIds: List[str] = Field(default_factory=list)
    authoritativeImpactPaths: List[ImpactPath] = Field(default_factory=list)
    inferredCandidateImpacts: List[ImpactPath] = Field(default_factory=list)
    newBlockerIds: List[str] = Field(default_factory=list)
    removedBlockerIds: List[str] = Field(default_factory=list)
    affectedExistingBlockerIds: List[str] = Field(default_factory=list)
    clarificationQuestions: List[str] = Field(default_factory=list)
    staleRecommendationIds: List[str] = Field(default_factory=list)
    satisfiedRecommendationIds: List[str] = Field(default_factory=list)
    conflictingRecommendationIds: List[str] = Field(default_factory=list)
    explanation: str = (
        "SCE measures weighted direct scope exposure across baseline ∪ proposed active identities; "
        "DBR counts unique authoritative downstream descendants not directly changed. "
        "Neither metric predicts project cost, duration, or delivery failure."
    )


class ProjectVersionSnapshot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    projectId: str
    snapshotId: str
    versionNumber: int = Field(..., ge=1)
    parentSnapshotId: Optional[str] = None
    restoredFromSnapshotId: Optional[str] = None
    scopeRevisionId: str
    createdAt: str
    versionName: str = Field(..., max_length=120)
    note: str = Field(default="", max_length=400)
    sourceDocuments: List[ScopeSourceDocument] = Field(default_factory=list)
    analysis: AnalysisResult
    changeCount: int = Field(default=0, ge=0)
    audioUnavailableIds: List[str] = Field(default_factory=list)


class ScopeInterpretRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    analysis: AnalysisResult
    updateText: str = Field(..., min_length=5, max_length=12000)
    mode: ScopeUpdateMode = "partial_update"


class ScopeInterpretResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider: str
    modelUsed: Optional[str] = None
    isFallback: bool = False
    fallbackReason: Optional[str] = None
    processingDurationMs: int = Field(..., ge=0)
    mode: ScopeUpdateMode
    sourceDocument: ScopeSourceDocument
    clauses: List[ExtractedUpdateClause] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)


class ScopeDiffRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    analysis: AnalysisResult
    updateText: str = Field(..., min_length=1, max_length=12000)
    mode: ScopeUpdateMode = "partial_update"
    sourceDocument: Optional[ScopeSourceDocument] = None
    interpretedClauses: List[ExtractedUpdateClause] = Field(default_factory=list, max_length=60)
    existingRecommendations: List[RecommendationItem] = Field(default_factory=list, max_length=20)
    baselineVersionNumber: int = Field(default=1, ge=1)


class ScopeDiffResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    baseProjectId: str
    baseRevisionId: str
    baselineVersionNumber: int
    mode: ScopeUpdateMode
    sourceDocument: ScopeSourceDocument
    changes: List[ScopeChangeCandidate] = Field(default_factory=list)
    impact: ScopeImpactMetrics
    warnings: List[str] = Field(default_factory=list)


class ScopePreviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    analysis: AnalysisResult
    baselineVersionNumber: int = Field(default=1, ge=1)
    changes: List[ScopeChangeCandidate] = Field(default_factory=list, max_length=80)
    decisions: Dict[str, ChangeReviewDecision] = Field(default_factory=dict)
    existingRecommendations: List[RecommendationItem] = Field(default_factory=list, max_length=20)


class ScopePreviewResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    isPreview: Literal[True] = True
    baseRevisionId: str
    baselineVersionNumber: int
    proposedVersionNumber: int
    approvedCount: int
    rejectedCount: int
    deferredCount: int
    unresolvedConflictCount: int
    addedCount: int
    modifiedCount: int
    removedCount: int
    scopeMembershipChangedCount: int
    impact: ScopeImpactMetrics
    checklistChanges: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)


class ScopeApprovalRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    analysis: AnalysisResult
    expectedRevisionId: str
    explicitApprovalConfirmed: bool = False
    versionName: str = Field(default="", max_length=120)
    sourceDocument: Optional[ScopeSourceDocument] = None
    existingSourceDocuments: List[ScopeSourceDocument] = Field(default_factory=list, max_length=20)
    existingVersionCount: int = Field(default=1, ge=1)
    parentSnapshotId: Optional[str] = None
    changes: List[ScopeChangeCandidate] = Field(default_factory=list, max_length=80)
    decisions: Dict[str, ChangeReviewDecision] = Field(default_factory=dict)
    retainUnresolvedConflicts: bool = False
    existingRecommendations: List[RecommendationItem] = Field(default_factory=list, max_length=20)
    appliedChangeIds: List[str] = Field(default_factory=list, max_length=100)


class ScopeApprovalResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    newRevisionId: str
    newSnapshot: ProjectVersionSnapshot
    updatedAnalysis: AnalysisResult
    appliedChangeIds: List[str] = Field(default_factory=list)
    impact: ScopeImpactMetrics
    staleRecommendationIds: List[str] = Field(default_factory=list)
    satisfiedRecommendationIds: List[str] = Field(default_factory=list)
    conflictingRecommendationIds: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)


class ScopeCompareRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    baseSnapshot: ProjectVersionSnapshot
    targetSnapshot: ProjectVersionSnapshot


class ScopeCompareResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    baseVersionNumber: int
    targetVersionNumber: int
    changes: List[ScopeChangeCandidate] = Field(default_factory=list)
    impact: ScopeImpactMetrics


class ScopeRestoreRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    currentAnalysis: AnalysisResult
    expectedRevisionId: str
    restoreSnapshot: ProjectVersionSnapshot
    existingVersionCount: int = Field(..., ge=1)
    explicitConfirm: bool = False
    deletedAudioIds: List[str] = Field(default_factory=list, max_length=60)

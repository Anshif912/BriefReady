import type { AnalysisResult, RequirementCategory, RequirementStatus } from './briefready'
import type { RecommendationItem } from './recommendations'

export type ScopeUpdateMode = 'partial_update' | 'complete_revision'

export type ChangeType =
  | 'added'
  | 'modified'
  | 'explicitly_removed'
  | 'potentially_removed'
  | 'unchanged'
  | 'conflict'
  | 'scope_membership_changed'
  | 'uncertain_match'

export type ChangeReviewDecision =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'deferred'
  | 'requires_clarification'

export interface ScopeSourceDocument {
  sourceId: string
  kind:
    | 'original_request'
    | 'voice_transcript'
    | 'partial_update'
    | 'complete_revision'
    | 'clarification_answer'
    | 'approved_recommendation'
  title: string
  rawText: string
  createdAt: string
  versionNumber: number
  isVoiceTranscript: boolean
}

export interface VersionedEvidenceRef {
  sourceId: string
  quote: string
  startUtf16: number
  endUtf16: number
  evidenceType: 'source_quote' | 'voice_transcript' | 'client_clarification' | 'approved_addition'
  versionNumber: number
}

export interface ExtractedUpdateClause {
  tempId: string
  title: string
  description: string
  category: RequirementCategory
  status: RequirementStatus
  scopeMembership:
    | 'active'
    | 'conditional_active'
    | 'excluded'
    | 'optional_unapproved'
    | 'future_phase'
    | 'unresolved_membership'
  isExplicitRemoval: boolean
  isCosmeticOnly: boolean
  quote: string
  suggestedMatchReqId?: string | null
  importanceWeight: number
  conflictNote?: string | null
}

export interface ScopeChangeCandidate {
  changeId: string
  oldRequirementId: string | null
  newRequirementId: string | null
  changeTypes: ChangeType[]
  primaryChangeType: ChangeType
  category: RequirementCategory
  previousTitle: string | null
  proposedTitle: string | null
  previousDescription: string | null
  proposedDescription: string | null
  previousStatus: RequirementStatus | null
  proposedStatus: RequirementStatus | null
  previousScopeMembership: string | null
  proposedScopeMembership: string | null
  previousWeight: number
  proposedWeight: number
  previousEvidence: VersionedEvidenceRef[]
  newEvidence: VersionedEvidenceRef[]
  hasHistoricalAudioEvidence: boolean
  matchScore: number | null
  matchStrategy: string
  matchRationale: string
  conflictKind: 'none' | 'intentional_revision' | 'simultaneous_contradiction' | 'ambiguous_replacement' | 'missing_information'
  clarificationQuestion: string | null
  validationWarnings: string[]
  decision: ChangeReviewDecision
  preserveHistoricalAnswer: boolean
  historicalAnswerInvalidated: boolean
  isSubstantive: boolean
}

export interface ImpactPath {
  sourceId: string
  targetId: string
  label: string
  provenance: 'explicit_client' | 'domain_rule' | 'inferred_candidate'
  isRemovedPrerequisite: boolean
}

export interface ScopeImpactMetrics {
  baselineConfirmedWeight: number
  baselineTotalWeight: number
  baselinePrsExact: number | null
  baselinePrsRounded: number | null
  proposedConfirmedWeight: number
  proposedTotalWeight: number
  proposedPrsExact: number | null
  proposedPrsRounded: number | null
  prsDeltaPoints: number | null
  sceExact: number | null
  sceChangedWeight: number
  sceUnionWeight: number
  sceHasInsufficientData: boolean
  directChangedCount: number
  dbrCount: number
  dbrPercent: number | null
  combinedAffectedCount: number
  directChangedIds: string[]
  indirectImpactedIds: string[]
  authoritativeImpactPaths: ImpactPath[]
  inferredCandidateImpacts: ImpactPath[]
  newBlockerIds: string[]
  removedBlockerIds: string[]
  affectedExistingBlockerIds: string[]
  clarificationQuestions: string[]
  staleRecommendationIds: string[]
  satisfiedRecommendationIds: string[]
  conflictingRecommendationIds: string[]
  explanation: string
}

export interface ProjectVersionSnapshot {
  projectId: string
  snapshotId: string
  versionNumber: number
  parentSnapshotId: string | null
  restoredFromSnapshotId: string | null
  scopeRevisionId: string
  createdAt: string
  versionName: string
  note: string
  sourceDocuments: ScopeSourceDocument[]
  analysis: AnalysisResult
  changeCount: number
  audioUnavailableIds: string[]
}

export interface ScopeInterpretResult {
  provider: string
  modelUsed: string | null
  isFallback: boolean
  fallbackReason: string | null
  processingDurationMs: number
  mode: ScopeUpdateMode
  sourceDocument: ScopeSourceDocument
  clauses: ExtractedUpdateClause[]
  warnings: string[]
}

export interface ScopeDiffResult {
  baseProjectId: string
  baseRevisionId: string
  baselineVersionNumber: number
  mode: ScopeUpdateMode
  sourceDocument: ScopeSourceDocument
  changes: ScopeChangeCandidate[]
  impact: ScopeImpactMetrics
  warnings: string[]
}

export interface ScopePreviewResult {
  isPreview: true
  baseRevisionId: string
  baselineVersionNumber: number
  proposedVersionNumber: number
  approvedCount: number
  rejectedCount: number
  deferredCount: number
  unresolvedConflictCount: number
  addedCount: number
  modifiedCount: number
  removedCount: number
  scopeMembershipChangedCount: number
  impact: ScopeImpactMetrics
  checklistChanges: string[]
  warnings: string[]
}

export interface ScopeApprovalResult {
  newRevisionId: string
  newSnapshot: ProjectVersionSnapshot
  updatedAnalysis: AnalysisResult
  appliedChangeIds: string[]
  impact: ScopeImpactMetrics
  staleRecommendationIds: string[]
  satisfiedRecommendationIds: string[]
  conflictingRecommendationIds: string[]
  warnings: string[]
}

export interface ScopeCompareResult {
  baseVersionNumber: number
  targetVersionNumber: number
  changes: ScopeChangeCandidate[]
  impact: ScopeImpactMetrics
}

export type { RecommendationItem }

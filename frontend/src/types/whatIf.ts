import type { AnalysisResult, RequirementStatus } from './briefready'
import type { RecommendationItem } from './recommendations'

export type PlanningMode = 'minimum_questions' | 'blocker_first'

export type PlanningStrategy =
  | 'exact'
  | 'bounded_exact'
  | 'greedy_heuristic'
  | 'unreachable'
  | 'insufficient_data'

export interface SimulationAssumption {
  kind: 'hypothetical_confirm' | 'hypothetical_add_unresolved' | 'hypothetical_add_confirmed'
  targetId: string
  label: string
  note: string
}

export interface RequirementMarginalGain {
  requirementId: string
  title: string
  status: RequirementStatus
  scopeMembership:
    | 'active'
    | 'conditional_active'
    | 'excluded'
    | 'optional_unapproved'
    | 'future_phase'
    | 'unresolved_membership'
  importanceWeight: number
  mrgPoints: number | null
  isApplicable: boolean
  reason: string
  rrpaScore100: number | null
  isCriticalBlocker: boolean
  directDownstreamCount: number
  transitiveDownstreamCount: number
  relatedQuestionId: string | null
  blockedByIds: string[]
}

export interface DependencyImpactSummary {
  currentCriticalBlockerIds: string[]
  projectedCriticalBlockerIds: string[]
  resolvedBlockerIds: string[]
  remainingBlockerIds: string[]
  newlyUnblockedIds: string[]
  stillBlockedIds: string[]
  dependencyUnlockCount: number
  directDownstreamByResolved: Record<string, number>
  transitiveDownstreamUniqueCount: number
  remainingPrerequisitesByTarget: Record<string, string[]>
  inferredCandidateImpacts: string[]
  cycles: string[][]
  isAcyclic: boolean
}

export interface WhatIfRecommendationInput {
  recommendation: RecommendationItem
  markConfirmed: boolean
}

export interface WhatIfSimulationResult {
  isSimulation: true
  baseRevisionId: string
  isStaleRevision: boolean
  hasInsufficientData: boolean
  baselineConfirmedWeight: number
  baselineTotalWeight: number
  baselinePrsExact: number | null
  baselinePrsRounded: number | null
  projectedConfirmedWeight: number
  projectedTotalWeight: number
  projectedPrsExact: number | null
  projectedPrsRounded: number | null
  prsDeltaPoints: number | null
  baselineAssessment: string
  projectedAssessment: string
  readyAllowedBaseline: boolean
  readyAllowedProjected: boolean
  maxPossibleFixedScopePrs: number | null
  maxReachableWithQuestionsPrs: number | null
  selectedRequirementIds: string[]
  selectedRecommendationIds: string[]
  marginalGains: RequirementMarginalGain[]
  dependencyImpact: DependencyImpactSummary
  assumptions: SimulationAssumption[]
  warnings: string[]
  formulaNote: string
}

export interface PlannedQuestionStep {
  order: number
  questionId: string
  question: string
  coveredRequirementIds: string[]
  addedWeight: number
  clearsBlockerIds: string[]
  cumulativeConfirmedWeight: number
  cumulativePrsExact: number
  cumulativePrsRounded: number
  rrpaScore100: number | null
}

export interface ClarificationPlanResult {
  isSimulation: true
  baseRevisionId: string
  isStaleRevision: boolean
  targetPrs: number
  mode: PlanningMode
  strategy: PlanningStrategy
  isOptimalGuaranteed: boolean
  currentConfirmedWeight: number
  totalActiveWeight: number
  currentPrsExact: number | null
  requiredConfirmedWeight: number
  requiredAdditionalWeight: number
  plannedAddedWeight: number
  projectedConfirmedWeight: number
  projectedPrsExact: number | null
  projectedPrsRounded: number | null
  distinctQuestionCount: number
  targetReachable: boolean
  maxPossibleFixedScopePrs: number | null
  maxReachableWithQuestionsPrs: number | null
  blockersAddressedIds: string[]
  remainingBlockerIds: string[]
  targetReachedWithBlockersRemaining: boolean
  steps: PlannedQuestionStep[]
  searchStatesExplored: number
  executionTimeMs: number
  explanation: string
  warnings: string[]
}

export interface SavedScenarioDraft {
  id: string
  name: string
  baseRevisionId: string
  selectedRequirementIds: string[]
  proposedRecommendations: WhatIfRecommendationInput[]
  planningStrategy: string | null
  baselinePrsExact: number | null
  projectedPrsExact: number | null
  prsDeltaPoints: number | null
  resolvedBlockerIds: string[]
  remainingBlockerIds: string[]
  newlyUnblockedIds: string[]
  dependencyUnlockCount: number
}

export interface WhatIfSimulatePayload {
  analysis: AnalysisResult
  expectedRevisionId?: string | null
  resolvedRequirementIds: string[]
  proposedRecommendations: WhatIfRecommendationInput[]
}

export interface WhatIfPlanPayload {
  analysis: AnalysisResult
  expectedRevisionId?: string | null
  targetPrs: number
  mode: PlanningMode
}

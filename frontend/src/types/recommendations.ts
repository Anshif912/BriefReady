import type { RequirementCategory } from './briefready'

export type RecommendationDecision =
  | 'pending'
  | 'accepted'
  | 'deferred'
  | 'rejected'
  | 'approved_for_scope'
  | 'withdrawn'

export type QualitativeTier = 'low' | 'medium' | 'high' | 'unknown'

export interface ReRPAFactors {
  value: number
  scopeRelevance: number
  riskReduction: number
  dependencyCompatibility: number
  effort: number
}

export interface ReRPABreakdown {
  formulaId: 'rerpa_v1'
  rawScore: number
  displayScore: number
  factors: ReRPAFactors
  weightedValue: number
  weightedRelevance: number
  weightedRisk: number
  weightedCompatibility: number
  weightedEffortBenefit: number
  explanation: string
}

export interface ProposedDependencyRef {
  sourceId: string
  label: string
  type: 'depends_on' | 'impacts' | 'clarifies'
}

export interface RecommendationItem {
  id: string
  projectRevisionId: string
  title: string
  description: string
  category: RequirementCategory
  rationale: string
  relatedRequirementIds: string[]
  relationshipType?: 'requirement_specific' | 'project_wide' | 'uncertain'
  relationshipReason?: string | null
  expectedBenefit: string
  potentialDisadvantages: string
  relativeComplexity: QualitativeTier
  effortCategory: QualitativeTier
  budgetImpact: QualitativeTier
  timelineImpact: QualitativeTier
  proposedWeight: number
  proposedDependencies: ProposedDependencyRef[]
  uncertaintyNote: string
  factorExplanations: Record<string, string>
  rerpa: ReRPABreakdown
  origin: 'ai_recommendation' | 'rule_based_recommendation'
  provider: string
  modelUsed?: string | null
  decisionState: RecommendationDecision
  approvalActor: string
  isConfirmedDetail: boolean
  appliedRequirementId?: string | null
  contextOnlyNote: string
}

export interface GenerateRecommendationsResponse {
  projectRevisionId: string
  provider: string
  modelUsed?: string | null
  credentialSource: string
  isFallback: boolean
  fallbackReason?: string | null
  processingDurationMs: number
  generatedCandidateCount: number
  validatedCount: number
  filteredOutCount: number
  filteredReasons: Array<{ title: string; reason: string }>
  recommendations: RecommendationItem[]
  notice?: string | null
}

export interface DecisionHistoryEntry {
  recommendationId: string
  title: string
  fromState: RecommendationDecision
  toState: RecommendationDecision
  timestamp: string
  actor: string
  note: string
}

export interface ScopeImpactSummary {
  isSimulation: boolean
  currentRevisionId: string
  proposedCount: number
  currentPrs: number | null
  projectedPrs: number | null
  prsDelta: number | null
  currentTotalWeight: number
  projectedTotalWeight: number
  currentConfirmedWeight: number
  projectedConfirmedWeight: number
  addedDependenciesCount: number
  potentialBlockerIds: string[]
  additionalQuestionCount: number
  budgetImpactSummary: QualitativeTier
  timelineImpactSummary: QualitativeTier
  explanation: string
}

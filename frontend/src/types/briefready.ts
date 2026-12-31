import type { RequirementAudioEvidence, VoiceSourceMetadata } from './voicetrace'
import type { DecisionHistoryEntry } from './recommendations'

export type SchemaVersion = '1.0.0-provisional' | '1.1.0-stage3' | '1.2.0-stage4'

export type RequirementStatus = 'confirmed' | 'unclear' | 'missing'

export type RequirementCategory =
  | 'deliverable'
  | 'feature'
  | 'design'
  | 'constraint'
  | 'timeline'
  | 'responsibility'
  | 'commercial'
  | 'operations'
  | 'technical'

export type AnalysisMode = 'sample' | 'ai_assisted' | 'rule_based'

export type AIProvider = 'none_sample' | 'gemini' | 'groq' | 'deterministic_rules'

export type DependencyType = 'blocks' | 'depends_on' | 'clarifies' | 'impacts'

export type PriorityTier = 'critical' | 'high' | 'medium' | 'low'

export type QuestionResolutionStatus = 'unanswered' | 'answered' | 'accepted_sample'

export type RequirementOrigin = 'source' | 'domain_rule' | 'ai_gap' | 'user_edit' | 'voice_transcript'

export interface ProjectRequest {
  id: string
  projectName: string
  projectDomain: string
  rawText: string
  characterCount: number
  submittedAt: string
  isSample: boolean
}

export interface Evidence {
  id: string
  quote: string
  /** 0-indexed start offset (inclusive), UTF-16 code units against ProjectRequest.rawText */
  startOffset: number
  /** 0-indexed end offset (exclusive), UTF-16 code units against ProjectRequest.rawText */
  endOffset: number
  ambiguityTerms: string[]
  note?: string | null
  offsetVerified?: boolean
  supportCheck?: 'supported' | 'weak_lexical_match' | 'ambiguous_repeat' | 'contradicted'
  verificationMethod?: string | null
  verificationStatus?: 'supported' | 'contradicted' | 'insufficient_evidence' | 'verification_unavailable' | null
  verificationReason?: string | null
  sourceLanguage?: string | null
}

export type DependencyProvenance = 'explicit_client' | 'domain_rule' | 'inferred_candidate'

export interface AnswerEvidence {
  text: string
  recordedAt: string
  provenance: 'client_clarification'
  humanConfirmed: boolean
  specificEnough: boolean
}

export interface RRPABreakdown {
  formulaId: 'proposal_rrpa_v1'
  rawScore: number
  score100: number
  tier: PriorityTier
  criticality: number
  dependencyImpact: number
  reworkRisk: number
  uncertaintyFactor: number
  timeSensitivity: number
  deadlineState: 'explicit_urgent' | 'explicit_near' | 'explicit_later' | 'vague_relative' | 'unknown'
  weightedCriticality: number
  weightedDependency: number
  weightedRework: number
  explanation: string
}

export interface DependencyAnalysisSummary {
  nodeCount: number
  edgeCount: number
  isAcyclic: boolean
  cycles: string[][]
  stronglyConnectedGroups: string[][]
  topologicalOrder: string[] | null
  criticalBlockerIds: string[]
}

export interface CategoryReadinessScore {
  category: RequirementCategory
  score: number
  weightedConfirmed: number
  totalWeight: number
  confirmed: number
  unclear: number
  missing: number
}

export interface ClarificationAnswerUpdate {
  requirementId: string
  answerText: string
  humanConfirmed: boolean
}

export interface Requirement {
  id: string
  title: string
  category: RequirementCategory
  status: RequirementStatus
  description: string
  /** Must remain empty when status === 'missing' */
  evidence: Evidence[]
  audioEvidence?: RequirementAudioEvidence[]
  clarificationAnswer?: AnswerEvidence | null
  explanation: string
  ambiguityFlags: string[]
  relatedQuestionId: string | null
  origin: RequirementOrigin
  scopeMembership?:
    | 'active'
    | 'conditional_active'
    | 'excluded'
    | 'optional_unapproved'
    | 'future_phase'
    | 'unresolved_membership'
  excludedFromScore?: boolean
  importanceWeight?: number
  weightReason?: string | null
  priorityRank: number
  priorityTier: PriorityTier
  /** Holds computed RRPA score (0..100) from Resolve Stage 4, or null for Stage 1 sample */
  rrpaScorePlaceholder: number | null
  rrpa?: RRPABreakdown | null
  isCriticalBlocker: boolean
  directDownstreamCount?: number
  transitiveDownstreamCount?: number
  blockedByIds?: string[]
  missingRuleSource: string | null
}

export interface Dependency {
  id: string
  sourceId: string
  targetId: string
  type: DependencyType
  label: string
  reason?: string | null
  provenance?: DependencyProvenance
  isCritical: boolean
  isAuthoritative?: boolean
}

export interface ClarificationQuestion {
  id: string
  priorityRank: number
  priorityTier: PriorityTier
  requirementId: string
  question: string
  whyItMatters: string
  affectedRequirementIds: string[]
  resolutionStatus: QuestionResolutionStatus
  clientAnswer: string
  updatedAt: string | null
  suggestedResolutionNote?: string | null
  answerType?: string
  suggestedOptions?: string[]
  rrpaScore100?: number | null
  rrpaExplanation?: string | null
}

export interface CategoryBreakdownItem {
  category: RequirementCategory
  confirmed: number
  unclear: number
  missing: number
}

export interface ReadinessCounts {
  confirmed: number
  unclear: number
  missing: number
  total: number
}

export type ReadinessStatus = 'sample_provisional' | 'pending_stage4' | 'insufficient_data' | 'ready'

export interface ReadinessResult {
  score: number | null
  maxScore: number
  status?: ReadinessStatus
  isProvisional: boolean
  assessment?: string
  assessmentNote?: string | null
  readyAllowed?: boolean
  formulaId?: string
  formulaNote: string
  totalWeight?: number
  weightedConfirmed?: number
  weightedUnclear?: number
  weightedMissing?: number
  criticalBlockerCount?: number
  counts: ReadinessCounts
  criticalBlockerIds: string[]
  categoryBreakdown: CategoryBreakdownItem[]
  categoryScores?: CategoryReadinessScore[]
  disclaimer: string
}

export interface BriefField {
  id: string
  label: string
  value: string
  isConfirmed: boolean
  isUserEdited: boolean
  sourceRequirementIds: string[]
  defaultValue: string
  provenanceNote?: string | null
}

export interface BriefListItem {
  id: string
  label: string
  detail: string
  isConfirmed: boolean
  isClarified?: boolean
  isUserEdited: boolean
  sourceRequirementIds: string[]
}

export interface ChecklistItem {
  id: string
  label: string
  requirementId: string
  status: RequirementStatus
  completed: boolean
}

export interface ProjectBrief {
  projectTitle: string
  generatedAt: string
  analysisMode: AnalysisMode
  overview: BriefField
  objectives?: BriefListItem[]
  timeline: BriefField
  confirmedScope: BriefListItem[]
  deliverables: BriefListItem[]
  functionalRequirements: BriefListItem[]
  constraints: BriefListItem[]
  responsibilities: BriefListItem[]
  unresolvedDetails: BriefListItem[]
  excludedScope?: BriefListItem[]
  deliverablesChecklist: ChecklistItem[]
}

export interface ProviderAttemptInfo {
  provider: AIProvider
  outcome: 'succeeded' | 'failed' | 'skipped'
  durationMs: number
  errorCode?: string | null
  note?: string | null
}

export interface CapabilityIndicators {
  extraction: 'live_ai' | 'rule_based' | 'sample'
  evidenceVerification: 'verified_utf16'
  readinessScoring: 'deterministic_prs_v1' | 'pending' | 'sample_provisional'
  dependencyIntelligence: 'deterministic_networkx_v1' | 'pending_candidates_only' | 'sample_provisional'
  rrpaRanking: 'deterministic_rrpa_v1' | 'pending' | 'sample_provisional'
  clarificationQuestions: 'prioritised_deterministic' | 'candidate_questions' | 'pending' | 'sample'
}

export interface AnalysisMetadata {
  fallbackUsed: boolean
  fallbackReason: string | null
  attemptedProviders: ProviderAttemptInfo[]
  processingDurationMs: number
  promptVersion: string
  modelUsed: string | null
  injectionSignalsDetected: number
  evidenceRejectedCount: number
  evidenceDowngradedCount: number
  capabilities: CapabilityIndicators
  limitations: string[]
}

export interface AnalysisResult {
  schemaVersion: SchemaVersion
  analysisId: string
  mode: AnalysisMode
  provider: AIProvider
  degradedReason: string | null
  generatedAt: string
  warnings: string[]
  projectRequest: ProjectRequest
  requirements: Requirement[]
  dependencies: Dependency[]
  dependencyAnalysis?: DependencyAnalysisSummary | null
  questions: ClarificationQuestion[]
  readiness: ReadinessResult
  brief: ProjectBrief
  metadata?: AnalysisMetadata | null
  voiceSource?: VoiceSourceMetadata | null
  scopeRevisionId?: string
  decisionHistory?: DecisionHistoryEntry[]
}

export interface AnalyzeRequestInput {
  projectName: string
  rawText: string
  inputLanguage?: string
  voiceSource?: VoiceSourceMetadata | null
}

export interface TranslatableReq {
  id: string
  title: string
  description: string
  explanation: string
}

export interface TranslatableQuestion {
  id: string
  question: string
  whyItMatters: string
}

export interface TranslatableSimpleItem {
  id: string
  label: string
  detail: string
}

export interface TranslateRequestPayload {
  targetLanguage: 'en' | 'hi' | 'ta'
  projectTitle: string
  overview: string
  timeline: string
  requirements: TranslatableReq[]
  questions: TranslatableQuestion[]
  excludedItems: TranslatableSimpleItem[]
}

export interface TranslateResponsePayload {
  targetLanguage: 'en' | 'hi' | 'ta'
  provider: string
  modelUsed: string | null
  isFallback: boolean
  notice: string | null
  projectTitle: string
  overview: string
  timeline: string
  requirements: TranslatableReq[]
  questions: TranslatableQuestion[]
  excludedItems: TranslatableSimpleItem[]
}

export interface SavedDraft {
  savedAt: string
  projectName: string
  rawText: string
  isSampleLoaded: boolean
  answers: Record<string, { text: string; status: QuestionResolutionStatus; updatedAt: string }>
  briefEdits: {
    overview?: string
    timeline?: string
    projectTitle?: string
  }
  checklistState: Record<string, boolean>
}

export interface CustomRequestNotice {
  kind: 'stage1_live_analysis_pending'
  projectName: string
  rawText: string
  characterCount: number
  submittedAt: string
  message: string
}

export const CATEGORY_LABELS: Record<RequirementCategory, string> = {
  deliverable: 'Deliverable',
  feature: 'Feature',
  design: 'Design',
  constraint: 'Constraint',
  timeline: 'Timeline',
  responsibility: 'Responsibility',
  commercial: 'Commercial',
  operations: 'Operations',
  technical: 'Technical',
}

export const STATUS_LABELS: Record<RequirementStatus, string> = {
  confirmed: 'Confirmed',
  unclear: 'Unclear',
  missing: 'Missing',
}

export const PRIORITY_LABELS: Record<PriorityTier, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

export const ANALYSIS_MODE_LABELS: Record<AnalysisMode, string> = {
  sample: 'Sample demonstration',
  ai_assisted: 'Live AI analysis',
  rule_based: 'Limited rule-based analysis',
}

import { createContext } from 'react'
import type {
  AnalysisResult,
  CustomRequestNotice,
  QuestionResolutionStatus,
} from '../types/briefready'
import type { TranscriptionResponse, VoiceTraceCapabilities, VoiceTraceSession } from '../types/voicetrace'
import type {
  GenerateRecommendationsResponse,
  RecommendationDecision,
  RecommendationItem,
  ScopeImpactSummary,
} from '../types/recommendations'
import type { SavedScenarioDraft } from '../types/whatIf'
import type { ProjectVersionSnapshot } from '../types/scopeguard'
import type { ServerFeatureCapabilities, WorkspaceLogicalState } from '../utils/workflowState'

export interface AnswerDraft {
  text: string
  status: QuestionResolutionStatus
  updatedAt: string
}

export interface BriefEdits {
  projectTitle?: string
  overview?: string
  timeline?: string
}

export interface WorkspaceContextValue {
  projectName: string
  rawText: string
  isSampleTextLoaded: boolean
  analysis: AnalysisResult | null
  hasValidAnalysis: boolean
  workspaceState: WorkspaceLogicalState
  serverCapabilities: ServerFeatureCapabilities
  voiceCapabilities: VoiceTraceCapabilities
  ensureCapabilitiesLoaded: () => void
  customNotice: CustomRequestNotice | null
  isAnalyzing: boolean
  analyzeError: string | null
  activeRequirementId: string | null
  answers: Record<string, AnswerDraft>
  briefEdits: BriefEdits
  checklistState: Record<string, boolean>
  draftPersistenceEnabled: boolean
  lastDraftSavedAt: string | null
  hasSavedDraft: boolean
  setProjectName: (value: string) => void
  setRawText: (value: string) => void
  setActiveRequirementId: (id: string | null) => void
  loadSampleIntoEditor: () => void
  clearRequest: () => void
  runAnalysis: () => Promise<'analysis' | 'error'>
  cancelAnalysis: () => void
  openSampleWorkspace: () => Promise<void>
  updateQuestionAnswer: (questionId: string, text: string) => void
  setQuestionResolutionStatus: (questionId: string, status: QuestionResolutionStatus) => void
  recalculateWithAnswers: (confirmIds: Record<string, boolean>) => Promise<void>
  isRecalculating: boolean
  recalculateError: string | null
  recalculateSuccessMessage: string | null
  updateBriefEdit: (field: keyof BriefEdits, value: string) => void
  resetBriefField: (field: keyof BriefEdits) => void
  toggleChecklistItem: (itemId: string) => void
  setDraftPersistenceEnabled: (enabled: boolean) => void
  saveDraftNow: () => void
  clearSavedDraft: () => void
  simulateDegradedBanner: boolean
  setSimulateDegradedBanner: (enabled: boolean) => void
  voiceSession: VoiceTraceSession | null
  setVoiceAudio: (blob: Blob, ext: string, mime: string) => void
  setVoiceTranscription: (transcription: TranscriptionResponse) => void
  setReviewedTranscript: (text: string) => void
  restoreOriginalTranscript: () => void
  setVoiceReviewerApproved: (approved: boolean) => void
  deleteVoiceAudio: () => void
  clearVoiceSession: () => void
  runVoiceAnalysis: () => Promise<'analysis' | 'error'>
  recommendations: RecommendationItem[]
  recommendMeta: Omit<GenerateRecommendationsResponse, 'recommendations'> | null
  isGeneratingRecommendations: boolean
  recommendError: string | null
  scopePreview: ScopeImpactSummary | null
  isUpdatingScope: boolean
  scopeError: string | null
  runGenerateRecommendations: () => Promise<void>
  setRecommendationDecision: (recId: string, state: RecommendationDecision) => void
  undoRecommendationDecision: (recId: string) => void
  runPreviewScope: (markConfirmedIds: string[]) => Promise<void>
  runApplyScope: (params: {
    explicitApprovalConfirmed: boolean
    clientAuthorizationAsserted: boolean
    markConfirmedIds: string[]
  }) => Promise<boolean>
  runWithdrawAddition: (requirementId: string) => Promise<boolean>
  whatIfScenarios: SavedScenarioDraft[]
  saveWhatIfScenario: (scenario: SavedScenarioDraft) => void
  deleteWhatIfScenario: (scenarioId: string) => void
  clearWhatIfScenarios: () => void
  versionSnapshots: ProjectVersionSnapshot[]
  recordVersionSnapshot: (snapshot: ProjectVersionSnapshot, nextAnalysis: AnalysisResult) => void
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

import { useEffect, useState, useCallback, useMemo, useRef, type ReactNode } from 'react'
import { createSampleBakeryAnalysis, SAMPLE_PROJECT_REQUEST } from '../data/sampleBakeryProject'
import { useI18n } from '../i18n/useI18n'
import { stopAllAudioPlayback } from '../features/voicetrace/audioPlaybackCoordinator'
import { AnalysisApiError, getAnalysisService } from '../services/analysisService'
import {
  DEFAULT_VOICETRACE_CAPABILITIES,
  alignAnalysisToAudio,
  fetchServerHealthCapabilities,
} from '../services/voiceTraceService'
import {
  DEFAULT_SERVER_FEATURE_CAPABILITIES,
  deriveWorkspaceLogicalState,
  isValidAnalysisResult,
  type ServerFeatureCapabilities,
} from '../utils/workflowState'
import type { VoiceTraceCapabilities } from '../types/voicetrace'
import {
  applyScopeUpdate,
  generateRecommendations,
  previewScopeImpact,
} from '../services/recommendationService'
import type {
  AnalysisResult,
  CustomRequestNotice,
  QuestionResolutionStatus,
  SavedDraft,
} from '../types/briefready'
import type {
  RequirementAudioEvidence,
  TranscriptionResponse,
  VoiceSourceMetadata,
  VoiceTraceSession,
} from '../types/voicetrace'
import type {
  GenerateRecommendationsResponse,
  RecommendationDecision,
  RecommendationItem,
  ScopeImpactSummary,
} from '../types/recommendations'
import type { SavedScenarioDraft } from '../types/whatIf'
import type { ProjectVersionSnapshot } from '../types/scopeguard'
import {
  WorkspaceContext,
  type AnswerDraft,
  type BriefEdits,
  type WorkspaceContextValue,
} from './workspaceContext'

const DRAFT_STORAGE_KEY = 'briefready_stage1_draft_v1'
const DRAFT_OPT_IN_KEY = 'briefready_stage1_draft_opt_in_v1'

function readStoredOptIn(): boolean {
  try {
    return window.localStorage.getItem(DRAFT_OPT_IN_KEY) === 'true'
  } catch {
    return false
  }
}

function readStoredDraft(): SavedDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as SavedDraft
  } catch {
    return null
  }
}

function writeStoredDraft(payload: {
  projectName: string
  rawText: string
  isSampleLoaded: boolean
  answers: Record<string, AnswerDraft>
  briefEdits: BriefEdits
  checklistState: Record<string, boolean>
}): string | null {
  try {
    const now = new Date().toISOString()
    const draft: SavedDraft = {
      savedAt: now,
      projectName: payload.projectName,
      rawText: payload.rawText,
      isSampleLoaded: payload.isSampleLoaded,
      answers: payload.answers,
      briefEdits: payload.briefEdits,
      checklistState: payload.checklistState,
    }
    window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft))
    return now
  } catch {
    return null
  }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const service = useMemo(() => getAnalysisService(), [])
  const { inputLangHint } = useI18n()

  const initialOptIn = useMemo(() => readStoredOptIn(), [])
  const initialDraft = useMemo(() => (initialOptIn ? readStoredDraft() : null), [initialOptIn])

  const [projectName, setProjectNameState] = useState<string>(initialDraft?.projectName ?? '')
  const [rawText, setRawTextState] = useState<string>(initialDraft?.rawText ?? '')
  const [isSampleTextLoaded, setIsSampleTextLoaded] = useState<boolean>(
    initialDraft?.isSampleLoaded ?? false,
  )
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(() =>
    initialDraft?.isSampleLoaded ? createSampleBakeryAnalysis() : null,
  )
  const [customNotice, setCustomNotice] = useState<CustomRequestNotice | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analyzeError, setAnalyzeError] = useState<string | null>(null)
  const [activeRequirementId, setActiveRequirementId] = useState<string | null>('R-01')
  const [answers, setAnswers] = useState<Record<string, AnswerDraft>>(initialDraft?.answers ?? {})
  const [briefEdits, setBriefEdits] = useState<BriefEdits>(initialDraft?.briefEdits ?? {})
  const [checklistState, setChecklistState] = useState<Record<string, boolean>>(
    initialDraft?.checklistState ?? {},
  )
  const [draftPersistenceEnabled, setDraftPersistenceEnabledState] = useState<boolean>(initialOptIn)
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<string | null>(
    initialDraft?.savedAt ?? null,
  )
  const [hasSavedDraft, setHasSavedDraft] = useState<boolean>(Boolean(initialDraft))
  const [simulateDegradedBanner, setSimulateDegradedBanner] = useState(false)
  const [isRecalculating, setIsRecalculating] = useState(false)
  const [recalculateError, setRecalculateError] = useState<string | null>(null)
  const [recalculateSuccessMessage, setRecalculateSuccessMessage] = useState<string | null>(null)
  const [voiceSession, setVoiceSession] = useState<VoiceTraceSession | null>(null)
  const [serverCapabilities, setServerCapabilities] = useState<ServerFeatureCapabilities>(
    DEFAULT_SERVER_FEATURE_CAPABILITIES,
  )
  const [voiceCapabilities, setVoiceCapabilities] = useState<VoiceTraceCapabilities>(
    DEFAULT_VOICETRACE_CAPABILITIES,
  )
  const capabilitiesRequestedRef = useRef(false)
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([])
  const [recommendMeta, setRecommendMeta] = useState<Omit<GenerateRecommendationsResponse, 'recommendations'> | null>(null)
  const [rejectedRecTitles, setRejectedRecTitles] = useState<string[]>([])
  const [whatIfScenarios, setWhatIfScenarios] = useState<SavedScenarioDraft[]>([])
  const [versionSnapshots, setVersionSnapshots] = useState<ProjectVersionSnapshot[]>([])
  const [isGeneratingRecommendations, setIsGeneratingRecommendations] = useState(false)
  const [recommendError, setRecommendError] = useState<string | null>(null)
  const [scopePreview, setScopePreview] = useState<ScopeImpactSummary | null>(null)
  const [isUpdatingScope, setIsUpdatingScope] = useState(false)
  const [scopeError, setScopeError] = useState<string | null>(null)
  const recPrevStateRef = useRef<Record<string, RecommendationDecision>>({})
  const voiceUrlRef = useRef<string | null>(null)
  const voiceExtRef = useRef<string>('.webm')
  const abortControllerRef = useRef<AbortController | null>(null)

  const revokeVoiceUrl = useCallback(() => {
    if (voiceUrlRef.current) {
      URL.revokeObjectURL(voiceUrlRef.current)
      voiceUrlRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      stopAllAudioPlayback()
      revokeVoiceUrl()
    }
  }, [revokeVoiceUrl])

  const setVoiceAudio = useCallback(
    (blob: Blob, ext: string, mime: string) => {
      stopAllAudioPlayback()
      revokeVoiceUrl()
      const url = URL.createObjectURL(blob)
      voiceUrlRef.current = url
      voiceExtRef.current = ext
      setVoiceSession({
        projectSessionId: `vs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        audioBlob: blob,
        audioUrl: url,
        audioMimeType: mime,
        audioSizeBytes: blob.size,
        audioDeleted: false,
        transcription: null,
        reviewedTranscript: '',
        transcriptRevisionId: 'rev-1',
        reviewerApproved: false,
        reviewerApprovedAt: null,
        alignmentsByReqId: {},
      })
    },
    [revokeVoiceUrl],
  )

  const setVoiceTranscription = useCallback((transcription: TranscriptionResponse) => {
    setVoiceSession((prev) =>
      prev
        ? {
            ...prev,
            transcription,
            reviewedTranscript: transcription.transcript,
            transcriptRevisionId: 'rev-1',
            reviewerApproved: false,
            reviewerApprovedAt: null,
            alignmentsByReqId: {},
          }
        : null,
    )
  }, [])

  const setReviewedTranscript = useCallback((text: string) => {
    setVoiceSession((prev) => {
      if (!prev) return null
      const rev = text === prev.transcription?.transcript ? 'rev-1' : 'rev-2'
      return {
        ...prev,
        reviewedTranscript: text,
        transcriptRevisionId: rev,
        reviewerApproved: false,
        reviewerApprovedAt: null,
      }
    })
  }, [])

  const restoreOriginalTranscript = useCallback(() => {
    setVoiceSession((prev) =>
      prev && prev.transcription
        ? {
            ...prev,
            reviewedTranscript: prev.transcription.transcript,
            transcriptRevisionId: 'rev-1',
            reviewerApproved: false,
            reviewerApprovedAt: null,
          }
        : prev,
    )
  }, [])

  const setVoiceReviewerApproved = useCallback((approved: boolean) => {
    setVoiceSession((prev) =>
      prev
        ? {
            ...prev,
            reviewerApproved: approved,
            reviewerApprovedAt: approved ? new Date().toISOString() : null,
          }
        : null,
    )
  }, [])

  const deleteVoiceAudio = useCallback(() => {
    stopAllAudioPlayback()
    revokeVoiceUrl()
    setVoiceSession((prev) =>
      prev
        ? {
            ...prev,
            audioBlob: null,
            audioUrl: null,
            audioDeleted: true,
          }
        : null,
    )
    setAnalysis((prev) =>
      prev && prev.voiceSource
        ? {
            ...prev,
            voiceSource: { ...prev.voiceSource, audioDeleted: true },
            requirements: prev.requirements.map((r) => ({
              ...r,
              audioEvidence: (r.audioEvidence ?? []).map((ae) => ({
                ...ae,
                alignmentStatus: 'audio_deleted',
                ranges: [],
                reason: 'Original audio recording was deleted; textual evidence remains preserved.',
              })),
            })),
          }
        : prev,
    )
  }, [revokeVoiceUrl])

  const clearVoiceSession = useCallback(() => {
    stopAllAudioPlayback()
    revokeVoiceUrl()
    setVoiceSession(null)
  }, [revokeVoiceUrl])

  // Debounced external sync to localStorage only when user opted in
  useEffect(() => {
    if (!draftPersistenceEnabled) return
    const timer = window.setTimeout(() => {
      const savedAt = writeStoredDraft({
        projectName,
        rawText,
        isSampleLoaded: isSampleTextLoaded,
        answers,
        briefEdits,
        checklistState,
      })
      if (savedAt) {
        setLastDraftSavedAt(savedAt)
        setHasSavedDraft(true)
      }
    }, 300)
    return () => window.clearTimeout(timer)
  }, [
    draftPersistenceEnabled,
    projectName,
    rawText,
    isSampleTextLoaded,
    answers,
    briefEdits,
    checklistState,
  ])

  const setProjectName = useCallback((value: string) => {
    setProjectNameState(value)
    setAnalyzeError(null)
  }, [])

  const setRawText = useCallback((value: string) => {
    setRawTextState(value)
    setAnalyzeError(null)
    setCustomNotice(null)
    setIsSampleTextLoaded(value.trim() === SAMPLE_PROJECT_REQUEST.rawText.trim())
  }, [])

  const loadSampleIntoEditor = useCallback(() => {
    setProjectNameState(SAMPLE_PROJECT_REQUEST.projectName)
    setRawTextState(SAMPLE_PROJECT_REQUEST.rawText)
    setIsSampleTextLoaded(true)
    setAnalyzeError(null)
    setCustomNotice(null)
  }, [])

  const clearWhatIfScenarios = useCallback(() => {
    setWhatIfScenarios([])
  }, [])

  const saveWhatIfScenario = useCallback((scenario: SavedScenarioDraft) => {
    setWhatIfScenarios((prev) => (prev.length >= 3 ? prev : [...prev, scenario]))
  }, [])

  const deleteWhatIfScenario = useCallback((scenarioId: string) => {
    setWhatIfScenarios((prev) => prev.filter((s) => s.id !== scenarioId))
  }, [])

  const recordVersionSnapshot = useCallback(
    (snapshot: ProjectVersionSnapshot, nextAnalysis: AnalysisResult) => {
      setVersionSnapshots((prev) => {
        if (prev.length === 0 && analysis) {
          const baseSnap: ProjectVersionSnapshot = {
            projectId: analysis.projectRequest.id,
            snapshotId: 'SNAP-V1-BASE',
            versionNumber: 1,
            parentSnapshotId: null,
            restoredFromSnapshotId: null,
            scopeRevisionId: analysis.scopeRevisionId ?? 'rev-1',
            createdAt: analysis.generatedAt,
            versionName: 'V1 — Original request',
            note: 'Immutable baseline snapshot.',
            sourceDocuments: [
              {
                sourceId: 'SRC-V1-BASE',
                kind: analysis.voiceSource ? 'voice_transcript' : 'original_request',
                title: analysis.voiceSource ? 'Reviewed VoiceTrace transcript' : 'Original client request',
                rawText: analysis.projectRequest.rawText,
                createdAt: analysis.generatedAt,
                versionNumber: 1,
                isVoiceTranscript: Boolean(analysis.voiceSource),
              },
            ],
            analysis,
            changeCount: 0,
            audioUnavailableIds: [],
          }
          return [baseSnap, snapshot]
        }
        return [...prev, snapshot]
      })
      setAnalysis(nextAnalysis)
    },
    [analysis],
  )

  const clearRecommendationsState = useCallback(() => {
    setRecommendations([])
    setRecommendMeta(null)
    setRejectedRecTitles([])
    setRecommendError(null)
    setScopePreview(null)
    setScopeError(null)
    setWhatIfScenarios([])
    setVersionSnapshots([])
    recPrevStateRef.current = {}
  }, [])

  const clearRequest = useCallback(() => {
    stopAllAudioPlayback()
    revokeVoiceUrl()
    setVoiceSession(null)
    clearRecommendationsState()
    setProjectNameState('')
    setRawTextState('')
    setIsSampleTextLoaded(false)
    setAnalysis(null)
    setCustomNotice(null)
    setAnalyzeError(null)
    setRecalculateError(null)
    setRecalculateSuccessMessage(null)
    setActiveRequirementId(null)
  }, [revokeVoiceUrl, clearRecommendationsState])

  const openSampleWorkspace = useCallback(async () => {
    setIsAnalyzing(true)
    setAnalyzeError(null)
    setRecalculateError(null)
    setRecalculateSuccessMessage(null)
    setCustomNotice(null)
    try {
      const sample = await service.loadSampleProject()
      setProjectNameState(sample.projectRequest.projectName)
      setRawTextState(sample.projectRequest.rawText)
      setIsSampleTextLoaded(true)
      setAnalysis(sample)
      setActiveRequirementId('R-01')
    } catch {
      setAnalyzeError('Could not load the sample project. Please retry.')
    } finally {
      setIsAnalyzing(false)
    }
  }, [service])

  const cancelAnalysis = useCallback(() => {
    abortControllerRef.current?.abort()
    abortControllerRef.current = null
    setIsAnalyzing(false)
  }, [])

  const runAnalysis = useCallback(async (): Promise<'analysis' | 'error'> => {
    const trimmed = rawText.trim()
    if (trimmed.length === 0) {
      setAnalyzeError('Paste a client project request before running analysis.')
      return 'error'
    }
    if (trimmed.length < 20) {
      setAnalyzeError(
        'Provide at least 20 characters so BriefReady can evaluate requirements meaningfully.',
      )
      return 'error'
    }

    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller

    setIsAnalyzing(true)
    setAnalyzeError(null)
    setRecalculateError(null)
    setRecalculateSuccessMessage(null)
    setCustomNotice(null)

    try {
      const result = await service.analyzeRequest(
        {
          projectName,
          rawText,
          inputLanguage: inputLangHint !== 'auto' ? inputLangHint : undefined,
        },
        controller.signal,
      )
      clearVoiceSession()
      clearRecommendationsState()
      setAnalysis(result)
      setIsSampleTextLoaded(result.mode === 'sample')
      setActiveRequirementId(result.requirements[0]?.id ?? null)
      setAnswers({})
      setBriefEdits({})
      setChecklistState({})
      setSimulateDegradedBanner(false)
      return 'analysis'
    } catch (err) {
      if (err instanceof AnalysisApiError && err.code === 'CANCELLED') {
        setAnalyzeError('Analysis cancelled. Your client request is preserved in the editor.')
      } else if (err instanceof AnalysisApiError) {
        setAnalyzeError(err.message)
      } else {
        setAnalyzeError(
          'Analysis could not complete. Your client request is preserved in the editor.',
        )
      }
      return 'error'
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null
      }
      setIsAnalyzing(false)
    }
  }, [projectName, rawText, inputLangHint, service, clearVoiceSession, clearRecommendationsState])

  const runVoiceAnalysis = useCallback(async (): Promise<'analysis' | 'error'> => {
    if (!voiceSession || !voiceSession.transcription || !voiceSession.reviewerApproved) {
      setAnalyzeError('Review and approve the English transcript before running requirement analysis.')
      return 'error'
    }
    const approvedText = voiceSession.reviewedTranscript.trim()
    if (approvedText.length < 20) {
      setAnalyzeError('Approved transcript must contain at least 20 characters.')
      return 'error'
    }

    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller

    setIsAnalyzing(true)
    setAnalyzeError(null)
    setRecalculateError(null)
    setRecalculateSuccessMessage(null)
    setCustomNotice(null)

    const voiceSource: VoiceSourceMetadata = {
      transcriptionId: voiceSession.transcription.transcriptionId,
      provider: voiceSession.transcription.provider,
      model: voiceSession.transcription.model,
      language: 'en',
      audioDurationSeconds: voiceSession.transcription.audioDurationSeconds,
      timestampGranularity: voiceSession.transcription.timestampGranularity,
      transcriptRevisionId: voiceSession.transcriptRevisionId,
      wasEditedByReviewer:
        voiceSession.reviewedTranscript !== voiceSession.transcription.transcript,
      reviewerApprovedAt: voiceSession.reviewerApprovedAt,
      audioDeleted: voiceSession.audioDeleted,
    }

    try {
      const result = await service.analyzeRequest(
        {
          projectName: projectName || 'VoiceTrace English Client Request',
          rawText: voiceSession.reviewedTranscript,
          inputLanguage: 'en',
          voiceSource,
        },
        controller.signal,
      )

      const aligned = await alignAnalysisToAudio({
        transcription: voiceSession.transcription,
        reviewedTranscript: voiceSession.reviewedTranscript,
        transcriptRevisionId: voiceSession.transcriptRevisionId,
        audioDeleted: voiceSession.audioDeleted,
        analysis: result,
      })

      const byReq: Record<string, RequirementAudioEvidence[]> = {}
      if (aligned) {
        for (const item of aligned.alignments) {
          if (!byReq[item.requirementId]) byReq[item.requirementId] = []
          byReq[item.requirementId]!.push(item)
        }
      }

      const enriched: AnalysisResult = {
        ...result,
        voiceSource,
        requirements: result.requirements.map((r) => ({
          ...r,
          audioEvidence: r.status === 'missing' ? [] : (byReq[r.id] ?? []),
        })),
      }

      setVoiceSession((prev) => (prev ? { ...prev, alignmentsByReqId: byReq } : prev))
      clearRecommendationsState()
      setRawTextState(voiceSession.reviewedTranscript)
      setAnalysis(enriched)
      setIsSampleTextLoaded(false)
      setActiveRequirementId(enriched.requirements[0]?.id ?? null)
      setAnswers({})
      setBriefEdits({})
      setChecklistState({})
      setSimulateDegradedBanner(false)
      return 'analysis'
    } catch (err) {
      if (err instanceof AnalysisApiError) {
        setAnalyzeError(err.message)
      } else {
        setAnalyzeError('Voice transcript analysis failed. Your transcript and recording remain preserved.')
      }
      return 'error'
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null
      setIsAnalyzing(false)
    }
  }, [voiceSession, projectName, service, clearRecommendationsState])

  const runGenerateRecommendations = useCallback(async () => {
    if (!analysis) return
    setIsGeneratingRecommendations(true)
    setRecommendError(null)
    setScopeError(null)
    setScopePreview(null)
    try {
      const resp = await generateRecommendations(analysis, rejectedRecTitles)
      const { recommendations: items, ...meta } = resp
      setRecommendMeta(meta)
      setRecommendations((prev) => {
        // Preserve previously approved/accepted decisions across regeneration
        const kept = prev.filter(
          (p) => p.decisionState === 'approved_for_scope' || p.decisionState === 'accepted',
        )
        const keptTitles = new Set(kept.map((k) => k.title.toLowerCase()))
        const fresh = items.filter((i) => !keptTitles.has(i.title.toLowerCase()))
        return [...kept, ...fresh]
      })
    } catch (err) {
      setRecommendError(
        err instanceof AnalysisApiError
          ? err.message
          : 'Could not generate recommendations. Canonical scope remains unchanged.',
      )
    } finally {
      setIsGeneratingRecommendations(false)
    }
  }, [analysis, rejectedRecTitles])

  const setRecommendationDecision = useCallback(
    (recId: string, state: RecommendationDecision) => {
      setScopePreview(null)
      setRecommendations((prev) =>
        prev.map((item) => {
          if (item.id !== recId) return item
          recPrevStateRef.current[recId] = item.decisionState
          if (state === 'rejected') {
            setRejectedRecTitles((old) =>
              old.includes(item.title) ? old : [...old, item.title],
            )
          }
          return {
            ...item,
            decisionState: state,
            approvalActor: state === 'accepted' ? 'reviewer_accepted' : item.approvalActor,
          }
        }),
      )
    },
    [],
  )

  const undoRecommendationDecision = useCallback((recId: string) => {
    setScopePreview(null)
    const prevState = recPrevStateRef.current[recId] ?? 'pending'
    setRecommendations((prev) =>
      prev.map((item) => {
        if (item.id !== recId) return item
        if (item.decisionState === 'rejected') {
          setRejectedRecTitles((old) => old.filter((t) => t !== item.title))
        }
        return { ...item, decisionState: prevState }
      }),
    )
  }, [])

  const runPreviewScope = useCallback(
    async (markConfirmedIds: string[]) => {
      if (!analysis) return
      const accepted = recommendations.filter((r) => r.decisionState === 'accepted')
      if (accepted.length === 0) return
      setIsUpdatingScope(true)
      setScopeError(null)
      try {
        const preview = await previewScopeImpact(analysis, accepted, markConfirmedIds)
        setScopePreview(preview)
      } catch (err) {
        setScopeError(
          err instanceof AnalysisApiError ? err.message : 'Preview failed. Scope unchanged.',
        )
      } finally {
        setIsUpdatingScope(false)
      }
    },
    [analysis, recommendations],
  )

  const runApplyScope = useCallback(
    async (params: {
      explicitApprovalConfirmed: boolean
      clientAuthorizationAsserted: boolean
      markConfirmedIds: string[]
    }): Promise<boolean> => {
      if (!analysis) return false
      const accepted = recommendations.filter((r) => r.decisionState === 'accepted')
      if (accepted.length === 0 || !params.explicitApprovalConfirmed) return false
      setIsUpdatingScope(true)
      setScopeError(null)
      try {
        const updated = await applyScopeUpdate({
          analysis,
          action: 'approve',
          expectedRevisionId: analysis.scopeRevisionId ?? 'rev-1',
          explicitApprovalConfirmed: params.explicitApprovalConfirmed,
          clientAuthorizationAsserted: params.clientAuthorizationAsserted,
          recommendationIds: accepted.map((a) => a.id),
          markConfirmedIds: params.markConfirmedIds,
          recommendations: accepted,
        })
        setAnalysis(updated)
        setScopePreview(null)
        setRecommendations((prev) =>
          prev.map((item) => {
            if (item.decisionState !== 'accepted') return item
            const matchedReq = updated.requirements.find(
              (r) => r.title === item.title && r.id.startsWith('R-ADD-'),
            )
            return {
              ...item,
              decisionState: 'approved_for_scope',
              projectRevisionId: updated.scopeRevisionId ?? item.projectRevisionId,
              appliedRequirementId: matchedReq?.id ?? item.appliedRequirementId,
              approvalActor: params.clientAuthorizationAsserted
                ? 'client_authorization_asserted_by_reviewer'
                : 'reviewer_approved_addition',
            }
          }),
        )
        return true
      } catch (err) {
        setScopeError(
          err instanceof AnalysisApiError ? err.message : 'Could not apply approved scope.',
        )
        return false
      } finally {
        setIsUpdatingScope(false)
      }
    },
    [analysis, recommendations],
  )

  const runWithdrawAddition = useCallback(
    async (requirementId: string): Promise<boolean> => {
      if (!analysis) return false
      setIsUpdatingScope(true)
      setScopeError(null)
      try {
        const updated = await applyScopeUpdate({
          analysis,
          action: 'withdraw',
          expectedRevisionId: analysis.scopeRevisionId ?? 'rev-1',
          explicitApprovalConfirmed: false,
          clientAuthorizationAsserted: false,
          recommendationIds: [requirementId],
          markConfirmedIds: [],
          recommendations: [],
        })
        setAnalysis(updated)
        setScopePreview(null)
        setRecommendations((prev) =>
          prev.map((item) =>
            item.appliedRequirementId === requirementId
              ? {
                  ...item,
                  decisionState: 'withdrawn',
                  projectRevisionId: updated.scopeRevisionId ?? item.projectRevisionId,
                }
              : item,
          ),
        )
        return true
      } catch (err) {
        setScopeError(
          err instanceof AnalysisApiError ? err.message : 'Could not withdraw addition.',
        )
        return false
      } finally {
        setIsUpdatingScope(false)
      }
    },
    [analysis],
  )

  const updateQuestionAnswer = useCallback((questionId: string, text: string) => {
    const updatedAt = new Date().toISOString()
    setAnswers((prev) => ({
      ...prev,
      [questionId]: {
        text,
        status: text.trim().length > 0 ? 'answered' : 'unanswered',
        updatedAt,
      },
    }))
  }, [])

  const setQuestionResolutionStatus = useCallback(
    (questionId: string, status: QuestionResolutionStatus) => {
      const updatedAt = new Date().toISOString()
      setAnswers((prev) => ({
        ...prev,
        [questionId]: {
          text: prev[questionId]?.text ?? '',
          status,
          updatedAt,
        },
      }))
    },
    [],
  )

  const recalculateWithAnswers = useCallback(
    async (confirmIds: Record<string, boolean>) => {
      if (!analysis || analysis.mode === 'sample') return
      setIsRecalculating(true)
      setRecalculateError(null)
      setRecalculateSuccessMessage(null)

      const updates = analysis.questions
        .map((q) => {
          const text = answers[q.id]?.text ?? q.clientAnswer
          const confirmed = Boolean(confirmIds[q.requirementId] ?? confirmIds[q.id])
          return {
            requirementId: q.requirementId,
            answerText: text,
            humanConfirmed: confirmed,
          }
        })
        .filter((u) => u.answerText.trim().length > 0 || u.humanConfirmed)

      try {
        const updated = await service.recalculate(analysis, updates)
        setAnalysis(updated)
        setAnswers({})
        const scoreLabel =
          updated.readiness.score !== null ? `${updated.readiness.score}%` : 'unavailable'
        setRecalculateSuccessMessage(
          `Recalculated deterministically (zero AI calls). Readiness: ${scoreLabel} (${updated.readiness.assessment ?? 'updated'}), ${updated.questions.length} unresolved question(s) remaining.`,
        )
      } catch (err) {
        if (err instanceof AnalysisApiError) {
          setRecalculateError(err.message)
        } else {
          setRecalculateError('Recalculation failed. Your draft answers remain preserved.')
        }
      } finally {
        setIsRecalculating(false)
      }
    },
    [analysis, answers, service],
  )

  const updateBriefEdit = useCallback((field: keyof BriefEdits, value: string) => {
    setBriefEdits((prev) => ({ ...prev, [field]: value }))
  }, [])

  const resetBriefField = useCallback((field: keyof BriefEdits) => {
    setBriefEdits((prev) => {
      const next = { ...prev }
      delete next[field]
      return next
    })
  }, [])

  const toggleChecklistItem = useCallback((itemId: string) => {
    setChecklistState((prev) => ({ ...prev, [itemId]: !prev[itemId] }))
  }, [])

  const setDraftPersistenceEnabled = useCallback(
    (enabled: boolean) => {
      setDraftPersistenceEnabledState(enabled)
      try {
        window.localStorage.setItem(DRAFT_OPT_IN_KEY, enabled ? 'true' : 'false')
      } catch {
        // Ignore storage failure
      }
      if (enabled) {
        const savedAt = writeStoredDraft({
          projectName,
          rawText,
          isSampleLoaded: isSampleTextLoaded,
          answers,
          briefEdits,
          checklistState,
        })
        if (savedAt) {
          setLastDraftSavedAt(savedAt)
          setHasSavedDraft(true)
        }
      }
    },
    [projectName, rawText, isSampleTextLoaded, answers, briefEdits, checklistState],
  )

  const saveDraftNow = useCallback(() => {
    const savedAt = writeStoredDraft({
      projectName,
      rawText,
      isSampleLoaded: isSampleTextLoaded,
      answers,
      briefEdits,
      checklistState,
    })
    if (savedAt) {
      setLastDraftSavedAt(savedAt)
      setHasSavedDraft(true)
    }
  }, [projectName, rawText, isSampleTextLoaded, answers, briefEdits, checklistState])

  const clearSavedDraft = useCallback(() => {
    try {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY)
      window.localStorage.setItem(DRAFT_OPT_IN_KEY, 'false')
    } catch {
      // Ignore storage failure
    }
    setDraftPersistenceEnabledState(false)
    setLastDraftSavedAt(null)
    setHasSavedDraft(false)
    setAnswers({})
    setBriefEdits({})
    setChecklistState({})
    setRecalculateError(null)
    setRecalculateSuccessMessage(null)
  }, [])

  const ensureCapabilitiesLoaded = useCallback(() => {
    if (capabilitiesRequestedRef.current) return
    capabilitiesRequestedRef.current = true
    void fetchServerHealthCapabilities().then((result) => {
      if (!result) return
      setServerCapabilities(result.featureFlags)
      if (result.speechToText) {
        setVoiceCapabilities(result.speechToText)
      }
    })
  }, [])

  const hasValidAnalysis = useMemo(() => isValidAnalysisResult(analysis), [analysis])

  const workspaceState = useMemo(
    () =>
      deriveWorkspaceLogicalState({
        hasValidAnalysis,
        isAnalyzing,
        analyzeError,
        rawText,
        projectName,
        hasVoiceActivity: Boolean(voiceSession?.audioBlob || voiceSession?.transcription),
      }),
    [
      hasValidAnalysis,
      isAnalyzing,
      analyzeError,
      rawText,
      projectName,
      voiceSession?.audioBlob,
      voiceSession?.transcription,
    ],
  )

  const value: WorkspaceContextValue = {
    projectName,
    rawText,
    isSampleTextLoaded,
    analysis,
    hasValidAnalysis,
    workspaceState,
    serverCapabilities,
    voiceCapabilities,
    ensureCapabilitiesLoaded,
    customNotice,
    isAnalyzing,
    analyzeError,
    activeRequirementId,
    answers,
    briefEdits,
    checklistState,
    draftPersistenceEnabled,
    lastDraftSavedAt,
    hasSavedDraft,
    setProjectName,
    setRawText,
    setActiveRequirementId,
    loadSampleIntoEditor,
    clearRequest,
    runAnalysis,
    cancelAnalysis,
    openSampleWorkspace,
    updateQuestionAnswer,
    setQuestionResolutionStatus,
    recalculateWithAnswers,
    isRecalculating,
    recalculateError,
    recalculateSuccessMessage,
    updateBriefEdit,
    resetBriefField,
    toggleChecklistItem,
    setDraftPersistenceEnabled,
    saveDraftNow,
    clearSavedDraft,
    simulateDegradedBanner,
    setSimulateDegradedBanner,
    voiceSession,
    setVoiceAudio,
    setVoiceTranscription,
    setReviewedTranscript,
    restoreOriginalTranscript,
    setVoiceReviewerApproved,
    deleteVoiceAudio,
    clearVoiceSession,
    runVoiceAnalysis,
    recommendations,
    recommendMeta,
    isGeneratingRecommendations,
    recommendError,
    scopePreview,
    isUpdatingScope,
    scopeError,
    runGenerateRecommendations,
    setRecommendationDecision,
    undoRecommendationDecision,
    runPreviewScope,
    runApplyScope,
    runWithdrawAddition,
    whatIfScenarios,
    saveWhatIfScenario,
    deleteWhatIfScenario,
    clearWhatIfScenarios,
    versionSnapshots,
    recordVersionSnapshot,
  }

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

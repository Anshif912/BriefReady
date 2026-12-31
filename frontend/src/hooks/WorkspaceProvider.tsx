import { useEffect, useState, useCallback, useMemo, useRef, type ReactNode } from 'react'
import { createSampleBakeryAnalysis, SAMPLE_PROJECT_REQUEST } from '../data/sampleBakeryProject'
import { useI18n } from '../i18n/useI18n'
import { AnalysisApiError, getAnalysisService } from '../services/analysisService'
import type {
  AnalysisResult,
  CustomRequestNotice,
  QuestionResolutionStatus,
  SavedDraft,
} from '../types/briefready'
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
  const abortControllerRef = useRef<AbortController | null>(null)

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

  const clearRequest = useCallback(() => {
    setProjectNameState('')
    setRawTextState('')
    setIsSampleTextLoaded(false)
    setAnalysis(null)
    setCustomNotice(null)
    setAnalyzeError(null)
    setRecalculateError(null)
    setRecalculateSuccessMessage(null)
    setActiveRequirementId(null)
  }, [])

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
  }, [projectName, rawText, inputLangHint, service])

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

  const value: WorkspaceContextValue = {
    projectName,
    rawText,
    isSampleTextLoaded,
    analysis,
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
  }

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

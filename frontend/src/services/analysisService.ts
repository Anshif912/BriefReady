import { createSampleBakeryAnalysis } from '../data/sampleBakeryProject'
import type {
  AnalysisResult,
  AnalyzeRequestInput,
  ClarificationAnswerUpdate,
  TranslateRequestPayload,
  TranslateResponsePayload,
} from '../types/briefready'

export class AnalysisApiError extends Error {
  readonly code: string
  readonly recoverable: boolean
  readonly status?: number

  constructor(code: string, message: string, recoverable = true, status?: number) {
    super(message)
    this.name = 'AnalysisApiError'
    this.code = code
    this.recoverable = recoverable
    this.status = status
  }
}

export interface AnalysisService {
  readonly adapterName: 'http'
  loadSampleProject(): Promise<AnalysisResult>
  analyzeRequest(input: AnalyzeRequestInput, signal?: AbortSignal): Promise<AnalysisResult>
  recalculate(
    analysis: AnalysisResult,
    answerUpdates: ClarificationAnswerUpdate[],
  ): Promise<AnalysisResult>
  translateBrief(payload: TranslateRequestPayload): Promise<TranslateResponsePayload>
}

function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ?? ''
  return configured.replace(/\/+$/, '')
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

/**
 * Stage 3 live HTTP adapter.
 * - Explicit "Explore sample project" loads Briar & Crumb Bakery locally (clearly marked `sample`).
 * - Submitting ANY request through `analyzeRequest` calls the FastAPI backend
 *   `POST /api/v1/analyze` (Gemini -> Groq -> deterministic Python rules).
 * - Never substitutes sample bakery data on custom requests or API failures.
 */
export const httpAnalysisService: AnalysisService = {
  adapterName: 'http',

  async loadSampleProject(): Promise<AnalysisResult> {
    await delay(200)
    return createSampleBakeryAnalysis()
  },

  async analyzeRequest(
    input: AnalyzeRequestInput,
    signal?: AbortSignal,
  ): Promise<AnalysisResult> {
    const endpoint = `${getApiBaseUrl()}/api/v1/analyze`
    let response: Response

    // Allow realistic free-tier backend cold starts (~30–60s) plus provider budget (35s)
    // while keeping user cancellation instantaneous.
    const timeoutController = new AbortController()
    let timedOut = false
    const timeoutId = window.setTimeout(() => {
      timedOut = true
      timeoutController.abort()
    }, 90_000)

    const onCallerAbort = () => timeoutController.abort()
    if (signal) {
      if (signal.aborted) {
        window.clearTimeout(timeoutId)
        throw new AnalysisApiError('CANCELLED', 'Analysis request was cancelled.', true)
      }
      signal.addEventListener('abort', onCallerAbort, { once: true })
    }

    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectName: input.projectName,
          rawText: input.rawText,
          ...(input.inputLanguage && input.inputLanguage !== 'auto'
            ? { inputLanguage: input.inputLanguage }
            : {}),
          ...(input.voiceSource ? { voiceSource: input.voiceSource } : {}),
        }),
        signal: timeoutController.signal,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (timedOut) {
          throw new AnalysisApiError(
            'TIMEOUT',
            'The analysis service took too long to respond (it may still be waking from idle). Please retry — your text is preserved.',
            true,
          )
        }
        throw new AnalysisApiError('CANCELLED', 'Analysis request was cancelled.', true)
      }
      throw new AnalysisApiError(
        'BACKEND_UNREACHABLE',
        'Could not reach the BriefReady analysis backend. If hosted on a free tier, it may be waking up or temporarily unreachable. Please retry — your text has been preserved.',
        true,
      )
    } finally {
      window.clearTimeout(timeoutId)
      signal?.removeEventListener('abort', onCallerAbort)
    }

    if (!response.ok) {
      let code = 'API_ERROR'
      let message = `Analysis failed with status ${response.status}. Your text has been preserved.`
      let recoverable = true
      try {
        const body = (await response.json()) as {
          error?: { code?: string; message?: string; recoverable?: boolean }
        }
        if (body.error?.code) code = body.error.code
        if (body.error?.message) message = body.error.message
        if (typeof body.error?.recoverable === 'boolean') recoverable = body.error.recoverable
      } catch {
        // Keep safe generic fallback message
      }
      throw new AnalysisApiError(code, message, recoverable, response.status)
    }

    try {
      const data = (await response.json()) as AnalysisResult
      if (!data || !Array.isArray(data.requirements) || !data.projectRequest) {
        throw new Error('Malformed API payload')
      }
      return data
    } catch {
      throw new AnalysisApiError(
        'INVALID_RESPONSE',
        'The backend returned an unexpected response format. Please retry.',
        true,
      )
    }
  },

  async recalculate(
    analysis: AnalysisResult,
    answerUpdates: ClarificationAnswerUpdate[],
  ): Promise<AnalysisResult> {
    const endpoint = `${getApiBaseUrl()}/api/v1/resolve/recalculate`
    let response: Response

    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysis, answerUpdates }),
      })
    } catch {
      throw new AnalysisApiError(
        'BACKEND_UNREACHABLE',
        'Could not reach the backend to recalculate readiness. Your entered answers are preserved.',
        true,
      )
    }

    if (!response.ok) {
      let message = `Recalculation failed with status ${response.status}.`
      try {
        const body = (await response.json()) as { error?: { message?: string } }
        if (body.error?.message) message = body.error.message
      } catch {
        // Keep safe message
      }
      throw new AnalysisApiError('RECALCULATE_ERROR', message, true, response.status)
    }

    return (await response.json()) as AnalysisResult
  },

  async translateBrief(payload: TranslateRequestPayload): Promise<TranslateResponsePayload> {
    const endpoint = `${getApiBaseUrl()}/api/v1/translate`
    const passthrough = (notice: string): TranslateResponsePayload => ({
      targetLanguage: payload.targetLanguage,
      provider: 'none_fallback',
      modelUsed: null,
      isFallback: true,
      notice,
      projectTitle: payload.projectTitle,
      overview: payload.overview,
      timeline: payload.timeline,
      requirements: payload.requirements,
      questions: payload.questions,
      excludedItems: payload.excludedItems,
    })

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        return passthrough(
          `Translation endpoint returned status ${response.status}; showing original canonical text unchanged.`,
        )
      }
      return (await response.json()) as TranslateResponsePayload
    } catch {
      return passthrough(
        'Translation service is unreachable right now; showing original canonical text unchanged.',
      )
    }
  },
}

export function getAnalysisService(): AnalysisService {
  return httpAnalysisService
}

import { AnalysisApiError } from './analysisService'
import type { AnalysisResult } from '../types/briefready'
import type {
  AudioAlignmentResponse,
  TranscriptionResponse,
  VoiceTraceCapabilities,
} from '../types/voicetrace'
import type { ServerFeatureCapabilities } from '../utils/workflowState'

function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ?? ''
  return configured.replace(/\/+$/, '')
}

export const DEFAULT_VOICETRACE_CAPABILITIES: VoiceTraceCapabilities = {
  enabled: true,
  provider: 'groq',
  model: 'whisper-large-v3-turbo',
  configured: true,
  language: 'en',
  timestampGranularity: 'segment',
  maxDurationSeconds: 120,
  maxUploadBytes: 10_485_760,
  acceptedFormats: ['wav', 'mp3', 'm4a', 'mp4', 'webm', 'ogg', 'flac'],
}

export interface ServerHealthCapabilities {
  speechToText: VoiceTraceCapabilities | null
  featureFlags: ServerFeatureCapabilities
}

export async function fetchServerHealthCapabilities(): Promise<ServerHealthCapabilities | null> {
  try {
    const resp = await fetch(`${getApiBaseUrl()}/api/v1/health`)
    if (!resp.ok) return null
    const data = (await resp.json()) as {
      capabilities?: {
        speechToText?: VoiceTraceCapabilities
        recommendation?: { enabled?: boolean }
        scopeGuard?: { enabled?: boolean }
      }
    }
    const caps = data.capabilities
    const stt = caps?.speechToText ?? null
    return {
      speechToText: stt,
      featureFlags: {
        speechToTextEnabled: stt ? stt.enabled !== false : true,
        recommendationEnabled: caps?.recommendation?.enabled !== false,
        scopeGuardEnabled: caps?.scopeGuard?.enabled !== false,
      },
    }
  } catch {
    return null
  }
}

export async function fetchVoiceTraceCapabilities(): Promise<VoiceTraceCapabilities | null> {
  const res = await fetchServerHealthCapabilities()
  return res?.speechToText ?? null
}

export async function transcribeEnglishAudio(params: {
  audioBlob: Blob
  filename: string
  consent: boolean
  projectSessionId: string
  signal?: AbortSignal
}): Promise<TranscriptionResponse> {
  const form = new FormData()
  form.append('audio', params.audioBlob, params.filename)
  form.append('language', 'en')
  form.append('consent', params.consent ? 'true' : 'false')
  form.append('projectSessionId', params.projectSessionId)

  const timeoutController = new AbortController()
  let timedOut = false
  const timeoutId = window.setTimeout(() => {
    timedOut = true
    timeoutController.abort()
  }, 60_000)

  const onAbort = () => timeoutController.abort()
  if (params.signal) {
    if (params.signal.aborted) {
      window.clearTimeout(timeoutId)
      throw new AnalysisApiError('CANCELLED', 'Transcription request was cancelled.', true)
    }
    params.signal.addEventListener('abort', onAbort, { once: true })
  }

  let response: Response
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/transcribe`, {
      method: 'POST',
      body: form,
      signal: timeoutController.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      if (timedOut) {
        throw new AnalysisApiError(
          'TIMEOUT',
          'Transcription timed out. Your recording is preserved locally — retry or type your request.',
          true,
        )
      }
      throw new AnalysisApiError('CANCELLED', 'Transcription cancelled. Your recording is preserved.', true)
    }
    throw new AnalysisApiError(
      'BACKEND_UNREACHABLE',
      'Could not reach the transcription service. Your recording is preserved locally — please retry.',
      true,
    )
  } finally {
    window.clearTimeout(timeoutId)
    params.signal?.removeEventListener('abort', onAbort)
  }

  if (!response.ok) {
    let code = 'TRANSCRIBE_ERROR'
    let message = `Transcription failed with status ${response.status}. Your recording is preserved.`
    try {
      const body = (await response.json()) as { error?: { code?: string; message?: string } }
      if (body.error?.code) code = body.error.code
      if (body.error?.message) message = body.error.message
    } catch {
      // keep safe generic message
    }
    throw new AnalysisApiError(code, message, true, response.status)
  }

  return (await response.json()) as TranscriptionResponse
}

export async function alignAnalysisToAudio(params: {
  transcription: TranscriptionResponse
  reviewedTranscript: string
  transcriptRevisionId: string
  audioDeleted: boolean
  analysis: AnalysisResult
}): Promise<AudioAlignmentResponse | null> {
  const evidenceItems = params.analysis.requirements.flatMap((req) => {
    if (req.status === 'missing') return []
    return req.evidence.map((ev) => ({
      requirementId: req.id,
      evidenceId: ev.id,
      status: req.status,
      quote: ev.quote,
      startOffset: ev.startOffset,
      endOffset: ev.endOffset,
    }))
  })

  if (evidenceItems.length === 0) {
    return {
      transcriptRevisionId: params.transcriptRevisionId,
      alignments: [],
      exactCount: 0,
      unchangedSpanCount: 0,
      reviewerEditedCount: 0,
      ambiguousCount: 0,
      unavailableCount: 0,
    }
  }

  try {
    const resp = await fetch(`${getApiBaseUrl()}/api/v1/voicetrace/align`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        originalTranscript: params.transcription.transcript,
        reviewedTranscript: params.reviewedTranscript,
        transcriptRevisionId: params.transcriptRevisionId,
        segments: params.transcription.segments,
        audioDurationSeconds: params.transcription.audioDurationSeconds,
        timestampGranularity: params.transcription.timestampGranularity,
        audioDeleted: params.audioDeleted,
        evidenceItems,
      }),
    })
    if (!resp.ok) return null
    return (await resp.json()) as AudioAlignmentResponse
  } catch {
    return null
  }
}

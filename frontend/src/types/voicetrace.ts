export type TimestampGranularity = 'segment' | 'word' | 'none'

export type AudioAlignmentStatus =
  | 'exact_segment_alignment'
  | 'unchanged_span_alignment'
  | 'reviewer_edited'
  | 'ambiguous_alignment'
  | 'timestamp_unavailable'
  | 'audio_deleted'

export interface TranscriptSegment {
  id: string
  startSeconds: number
  endSeconds: number
  text: string
  startUtf16: number
  endUtf16: number
  avgLogProb?: number | null
  noSpeechProb?: number | null
}

export interface TranscriptReviewHighlight {
  kind:
    | 'currency'
    | 'number'
    | 'date_deadline'
    | 'technical_product'
    | 'negation_exclusion'
    | 'conditional_optional'
  text: string
  startUtf16: number
  endUtf16: number
  reason: string
}

export interface TranscriptionResponse {
  transcriptionId: string
  language: 'en'
  provider: string
  model: string
  processingDurationMs: number
  timestampGranularity: TimestampGranularity
  audioDurationSeconds: number | null
  transcript: string
  segments: TranscriptSegment[]
  reviewHighlights: TranscriptReviewHighlight[]
  warnings: string[]
}

export interface AudioEvidenceRange {
  segmentIds: string[]
  startSeconds: number
  endSeconds: number
  originalStartUtf16?: number | null
  originalEndUtf16?: number | null
}

export interface RequirementAudioEvidence {
  requirementId: string
  evidenceId: string
  quote: string
  reviewedStartUtf16: number
  reviewedEndUtf16: number
  originalStartUtf16?: number | null
  originalEndUtf16?: number | null
  ranges: AudioEvidenceRange[]
  segmentIds: string[]
  alignmentStatus: AudioAlignmentStatus
  granularity: TimestampGranularity
  reason: string
}

export interface AudioAlignmentResponse {
  transcriptRevisionId: string
  alignments: RequirementAudioEvidence[]
  exactCount: number
  unchangedSpanCount: number
  reviewerEditedCount: number
  ambiguousCount: number
  unavailableCount: number
}

export interface VoiceSourceMetadata {
  transcriptionId: string
  provider: string
  model: string
  language: 'en'
  audioDurationSeconds?: number | null
  timestampGranularity: TimestampGranularity
  transcriptRevisionId: string
  wasEditedByReviewer: boolean
  reviewerApprovedAt?: string | null
  originalTranscriptHash?: string | null
  audioDeleted?: boolean
}

export interface VoiceTraceSession {
  projectSessionId: string
  /** In-memory session Blob only — NEVER persisted to localStorage or IndexedDB */
  audioBlob: Blob | null
  audioUrl: string | null
  audioMimeType: string
  audioSizeBytes: number
  audioDeleted: boolean
  transcription: TranscriptionResponse | null
  reviewedTranscript: string
  transcriptRevisionId: string
  reviewerApproved: boolean
  reviewerApprovedAt: string | null
  alignmentsByReqId: Record<string, RequirementAudioEvidence[]>
}

export interface VoiceTraceCapabilities {
  enabled: boolean
  provider: string
  model: string
  configured: boolean
  language: string
  timestampGranularity: TimestampGranularity
  maxDurationSeconds: number
  maxUploadBytes: number
  acceptedFormats: string[]
}

export function formatSecondsMMSS(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function formatSecondsDecimal(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0)
  const m = Math.floor(safe / 60)
  const rem = safe - m * 60
  return `${m}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`
}

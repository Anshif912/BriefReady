import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, ArrowRight, Loader2, Play, RotateCcw, Square, Trash2 } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'
import {
  formatSecondsDecimal,
  type TranscriptionResponse,
} from '../../types/voicetrace'
import {
  claimAudioPlayback,
  releaseAudioPlayback,
} from './audioPlaybackCoordinator'

interface TranscriptReviewWorkspaceProps {
  transcription: TranscriptionResponse
  reviewedTranscript: string
  audioUrl: string | null
  audioDeleted: boolean
  reviewerApproved: boolean
  isAnalyzing: boolean
  onReviewedChange: (text: string) => void
  onRestoreOriginal: () => void
  onApprovedChange: (approved: boolean) => void
  onDeleteAudio: () => void
  onConfirmAndAnalyze: () => void
}

export function TranscriptReviewWorkspace({
  transcription,
  reviewedTranscript,
  audioUrl,
  audioDeleted,
  reviewerApproved,
  isAnalyzing,
  onReviewedChange,
  onRestoreOriginal,
  onApprovedChange,
  onDeleteAudio,
  onConfirmAndAnalyze,
}: TranscriptReviewWorkspaceProps) {
  const { t } = useI18n()
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const stopTimerRef = useRef<number | null>(null)
  const [playingSegId, setPlayingSegId] = useState<string | null>(null)

  const wasEdited = reviewedTranscript !== transcription.transcript

  const stopSegment = () => {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current)
      stopTimerRef.current = null
    }
    if (audioRef.current) {
      audioRef.current.pause()
    }
    setPlayingSegId(null)
  }

  useEffect(() => {
    return () => {
      stopSegment()
      releaseAudioPlayback('transcript-preview')
    }
  }, [])

  const playSegment = (segId: string, startSeconds: number, endSeconds: number) => {
    const el = audioRef.current
    if (!el || audioDeleted || !audioUrl) return
    if (playingSegId === segId) {
      stopSegment()
      releaseAudioPlayback('transcript-preview')
      return
    }
    claimAudioPlayback('transcript-preview', stopSegment)
    setPlayingSegId(segId)
    el.currentTime = Math.max(0, startSeconds)
    const durMs = Math.max(150, (endSeconds - startSeconds) * 1000 + 80)
    void el.play().catch(() => {
      stopSegment()
    })
    stopTimerRef.current = window.setTimeout(() => {
      stopSegment()
      releaseAudioPlayback('transcript-preview')
    }, durMs)
  }

  return (
    <section className="space-y-4 rounded-[12px] border border-border-strong bg-surface p-5 shadow-[var(--shadow-sheet)] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <h2 className="editorial-title text-[22px] font-medium text-ink">
            {t.voice.reviewTitle}
          </h2>
          <p className="mt-1 text-[13.5px] text-ink-secondary">{t.voice.reviewSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-muted">
          <span className="rounded-[5px] border border-border bg-cream px-2 py-1 tabular-nums">
            {transcription.provider} · {transcription.model}
          </span>
          {transcription.audioDurationSeconds !== null ? (
            <span className="rounded-[5px] border border-border bg-cream px-2 py-1 tabular-nums">
              {formatSecondsDecimal(transcription.audioDurationSeconds)}
            </span>
          ) : null}
          <span className="rounded-[5px] border border-border bg-cream px-2 py-1">
            {transcription.timestampGranularity === 'segment' ? 'Segment timestamps' : 'No timestamps'}
          </span>
        </div>
      </div>

      {transcription.warnings.length > 0 ? (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-[8px] border border-unclear-border bg-unclear-bg px-3.5 py-2.5 text-[12.5px] text-unclear-ink"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{transcription.warnings.join(' · ')}</span>
        </div>
      ) : null}

      {/* Full recording playback + delete */}
      <div className="rounded-[10px] border border-border bg-cream/55 p-3.5">
        {!audioDeleted && audioUrl ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] font-medium text-ink">Original recording</span>
              <button
                type="button"
                onClick={() => {
                  stopSegment()
                  onDeleteAudio()
                }}
                className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-missing-border bg-surface px-2.5 text-[12px] font-medium text-missing-ink hover:bg-missing-bg"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.voice.deleteAudio}</span>
              </button>
            </div>
            <audio
              ref={audioRef}
              controls
              src={audioUrl}
              onPause={() => setPlayingSegId(null)}
              aria-label="Original English recording player"
              className="w-full"
            />
          </div>
        ) : (
          <p className="text-[12.5px] text-ink-muted">{t.voice.deletedNotice}</p>
        )}
      </div>

      {/* Side-by-side: Immutable original timestamped segments vs editable revision */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-[10px] border border-border bg-cream/35 p-4">
          <h3 className="text-[13px] font-semibold text-ink">
            {t.voice.originalTranscriptLabel}
          </h3>
          {transcription.segments.length > 0 ? (
            <ul className="mt-2.5 max-h-[260px] space-y-2 overflow-y-auto pr-1">
              {transcription.segments.map((seg) => {
                const isPlaying = playingSegId === seg.id
                return (
                  <li
                    key={seg.id}
                    className={`rounded-[8px] border p-2.5 text-[13px] ${
                      isPlaying ? 'border-olive bg-sage-soft' : 'border-border bg-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11.5px] text-ink-muted">
                      <span className="tabular-nums font-medium text-olive">
                        {seg.id} · {formatSecondsDecimal(seg.startSeconds)}–{formatSecondsDecimal(seg.endSeconds)}
                      </span>
                      {!audioDeleted && audioUrl ? (
                        <button
                          type="button"
                          onClick={() => playSegment(seg.id, seg.startSeconds, seg.endSeconds)}
                          className="inline-flex h-6 items-center gap-1 rounded-[5px] border border-border-strong bg-cream px-2 text-[11px] font-medium text-ink hover:bg-sage-soft"
                        >
                          {isPlaying ? (
                            <>
                              <Square className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
                              {t.voice.stopEvidence}
                            </>
                          ) : (
                            <>
                              <Play className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
                              Play
                            </>
                          )}
                        </button>
                      ) : null}
                    </div>
                    <p className="editorial-quote mt-1 text-[13.5px] leading-relaxed text-ink">{seg.text}</p>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="mt-2.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink">
              {transcription.transcript}
            </p>
          )}
        </div>

        <div className="flex flex-col rounded-[10px] border border-border-strong bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="voicetrace-reviewed-transcript"
              className="text-[13px] font-semibold text-ink"
            >
              {t.voice.reviewedTranscriptLabel}
            </label>
            {wasEdited ? (
              <button
                type="button"
                onClick={onRestoreOriginal}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-olive hover:underline"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                {t.voice.restoreOriginal}
              </button>
            ) : null}
          </div>
          <textarea
            id="voicetrace-reviewed-transcript"
            rows={10}
            value={reviewedTranscript}
            onChange={(e) => onReviewedChange(e.target.value)}
            className="mt-2.5 w-full flex-1 rounded-[8px] border border-border-strong bg-cream/30 p-3 text-[13.5px] leading-[1.65] text-ink focus:border-olive focus:bg-surface focus:outline-none focus:ring-2 focus:ring-olive/20"
          />
          {wasEdited ? (
            <p className="mt-2 text-[11.5px] text-unclear-ink">
              Edited revision active — substantively changed quotes will be flagged instead of auto-attaching original audio.
            </p>
          ) : null}
        </div>
      </div>

      {/* Deterministic critical review highlights */}
      {transcription.reviewHighlights.length > 0 ? (
        <div className="rounded-[8px] border border-border bg-cream/40 px-3.5 py-3">
          <p className="text-[12px] font-semibold text-ink">{t.voice.highlightsHeading}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {transcription.reviewHighlights.slice(0, 18).map((h, idx) => (
              <span
                key={`${h.startUtf16}-${idx}`}
                title={h.reason}
                className="rounded-[5px] border border-unclear-border bg-unclear-bg px-2 py-0.5 text-[11.5px] font-medium text-unclear-ink"
              >
                {h.text}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {/* Mandatory explicit reviewer approval gate */}
      <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <label className="inline-flex cursor-pointer items-start gap-2.5 text-[13px] font-medium text-ink">
            <input
              type="checkbox"
              id="voicetrace-approve-checkbox"
              checked={reviewerApproved}
              onChange={(e) => onApprovedChange(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#3D4B2D]"
            />
            <span>{t.voice.approveCheckbox}</span>
          </label>
          <p className="mt-0.5 pl-6 text-[11.5px] text-ink-muted">{t.voice.approveDisclaimer}</p>
        </div>

        <button
          type="button"
          disabled={!reviewerApproved || reviewedTranscript.trim().length < 20 || isAnalyzing}
          onClick={onConfirmAndAnalyze}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[8px] bg-olive px-5 text-[13.5px] font-medium text-surface hover:bg-olive-hover disabled:cursor-not-allowed disabled:opacity-55"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              <span>Analysing...</span>
            </>
          ) : (
            <>
              <span>{t.voice.confirmAnalyzeBtn}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </section>
  )
}

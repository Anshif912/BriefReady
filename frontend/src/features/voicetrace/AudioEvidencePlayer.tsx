import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Play, Square, Volume2 } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'
import {
  formatSecondsDecimal,
  type RequirementAudioEvidence,
} from '../../types/voicetrace'
import {
  claimAudioPlayback,
  releaseAudioPlayback,
} from './audioPlaybackCoordinator'

interface AudioEvidencePlayerProps {
  alignment: RequirementAudioEvidence
  audioUrl: string | null
  audioDeleted: boolean
}

export function AudioEvidencePlayer({
  alignment,
  audioUrl,
  audioDeleted,
}: AudioEvidencePlayerProps) {
  const { t } = useI18n()
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const stopTimerRef = useRef<number | null>(null)
  const [activeRangeIdx, setActiveRangeIdx] = useState<number | null>(null)
  const [playbackError, setPlaybackError] = useState<string | null>(null)

  const stop = () => {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current)
      stopTimerRef.current = null
    }
    if (audioRef.current) audioRef.current.pause()
    setActiveRangeIdx(null)
  }

  useEffect(() => {
    return () => {
      stop()
      releaseAudioPlayback(alignment.requirementId + ':' + alignment.evidenceId)
    }
  }, [alignment.requirementId, alignment.evidenceId])

  const key = `${alignment.requirementId}:${alignment.evidenceId}`

  const playRange = (idx: number, startSeconds: number, endSeconds: number) => {
    setPlaybackError(null)
    if (activeRangeIdx === idx) {
      stop()
      releaseAudioPlayback(key)
      return
    }
    const el = audioRef.current
    if (!el || !audioUrl || audioDeleted) return

    claimAudioPlayback(key, stop)
    setActiveRangeIdx(idx)
    el.currentTime = Math.max(0, startSeconds)
    const ms = Math.max(150, (endSeconds - startSeconds) * 1000 + 80)
    void el.play().catch(() => {
      setPlaybackError('Browser blocked or failed audio playback.')
      stop()
      releaseAudioPlayback(key)
    })
    stopTimerRef.current = window.setTimeout(() => {
      stop()
      releaseAudioPlayback(key)
    }, ms)
  }

  const effectiveStatus = audioDeleted ? 'audio_deleted' : alignment.alignmentStatus

  if (effectiveStatus === 'audio_deleted') {
    return (
      <div className="mt-2.5 flex items-center gap-2 rounded-[7px] border border-border bg-cream/60 px-3 py-2 text-[12px] text-ink-muted">
        <Volume2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>{t.voice.deletedNotice}</span>
      </div>
    )
  }

  if (effectiveStatus === 'reviewer_edited') {
    return (
      <div className="mt-2.5 flex items-start gap-2 rounded-[7px] border border-unclear-border bg-unclear-bg/65 px-3 py-2 text-[12px] text-unclear-ink">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>{t.voice.editedWarning}</span>
      </div>
    )
  }

  if (effectiveStatus === 'ambiguous_alignment') {
    return (
      <div className="mt-2.5 flex items-start gap-2 rounded-[7px] border border-unclear-border bg-unclear-bg/65 px-3 py-2 text-[12px] text-unclear-ink">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>{t.voice.ambiguousWarning}</span>
      </div>
    )
  }

  if (effectiveStatus === 'timestamp_unavailable' || alignment.ranges.length === 0 || !audioUrl) {
    return (
      <div className="mt-2.5 flex items-center gap-2 rounded-[7px] border border-border bg-cream/60 px-3 py-2 text-[12px] text-ink-muted">
        <Volume2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>{t.voice.unavailableNotice}</span>
      </div>
    )
  }

  return (
    <div className="mt-2.5 rounded-[8px] border border-confirmed-border/80 bg-sage-soft/55 px-3 py-2">
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        className="hidden"
        onTimeUpdate={(e) => {
          if (activeRangeIdx === null) return
          const r = alignment.ranges[activeRangeIdx]
          if (r && e.currentTarget.currentTime >= r.endSeconds + 0.12) {
            stop()
            releaseAudioPlayback(key)
          }
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
        <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
          <Volume2 className="h-3.5 w-3.5 text-olive" strokeWidth={1.75} aria-hidden="true" />
          Audio evidence ({alignment.granularity}-level)
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {alignment.ranges.map((r, idx) => {
            const playing = activeRangeIdx === idx
            return (
              <button
                key={`${r.segmentIds.join('-')}-${idx}`}
                type="button"
                onClick={() => playRange(idx, r.startSeconds, r.endSeconds)}
                aria-label={`${playing ? t.voice.stopEvidence : t.voice.playEvidence} ${formatSecondsDecimal(r.startSeconds)} to ${formatSecondsDecimal(r.endSeconds)}`}
                className={`inline-flex h-7 items-center gap-1 rounded-[6px] border px-2.5 tabular-nums text-[11.5px] font-medium transition-colors ${
                  playing
                    ? 'border-olive bg-olive text-surface'
                    : 'border-border-strong bg-surface text-ink hover:bg-cream'
                }`}
              >
                {playing ? (
                  <Square className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Play className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
                )}
                <span>
                  {playing ? t.voice.stopEvidence : t.voice.playEvidence} · {formatSecondsDecimal(r.startSeconds)}–{formatSecondsDecimal(r.endSeconds)}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      {playbackError ? (
        <p className="mt-1 text-[11.5px] text-missing-ink">{playbackError}</p>
      ) : null}
    </div>
  )
}

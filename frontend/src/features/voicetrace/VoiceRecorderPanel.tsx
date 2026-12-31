import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Loader2, Mic, Pause, Play, Square, Trash2 } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'
import { formatSecondsMMSS } from '../../types/voicetrace'
import { AudioLevelMeter } from './AudioLevelMeter'

function pickSupportedMime(): { mimeType: string; ext: string } | null {
  if (typeof MediaRecorder === 'undefined') return null
  const candidates = [
    { mimeType: 'audio/webm;codecs=opus', ext: '.webm' },
    { mimeType: 'audio/webm', ext: '.webm' },
    { mimeType: 'audio/mp4', ext: '.m4a' },
    { mimeType: 'audio/ogg;codecs=opus', ext: '.ogg' },
  ]
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c
  }
  return { mimeType: '', ext: '.webm' }
}

interface VoiceRecorderPanelProps {
  maxDurationSeconds: number
  audioUrl: string | null
  audioBlob: Blob | null
  isTranscribing: boolean
  transcribeError: string | null
  consentChecked: boolean
  onConsentChange: (v: boolean) => void
  onAudioCaptured: (blob: Blob, ext: string, mime: string) => void
  onDiscardAudio: () => void
  onTranscribe: () => void
  onCancelTranscribe: () => void
}

export function VoiceRecorderPanel({
  maxDurationSeconds,
  audioUrl,
  audioBlob,
  isTranscribing,
  transcribeError,
  consentChecked,
  onConsentChange,
  onAudioCaptured,
  onDiscardAudio,
  onTranscribe,
  onCancelTranscribe,
}: VoiceRecorderPanelProps) {
  const { t } = useI18n()
  const [recState, setRecState] = useState<'idle' | 'requesting' | 'recording' | 'paused'>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [recError, setRecError] = useState<string | null>(null)
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)
  const chosenExtRef = useRef<string>('.webm')
  const chosenMimeRef = useRef<string>('audio/webm')

  const cleanupMedia = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop()
      streamRef.current = null
    }
    setLiveStream(null)
    mediaRecorderRef.current = null
  }

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop()
        } catch {
          // ignore cleanup stop errors
        }
      }
      cleanupMedia()
    }
  }, [])

  const startTimer = () => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current)
    timerRef.current = window.setInterval(() => {
      setElapsed((prev) => {
        const next = prev + 1
        if (next >= maxDurationSeconds) {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop()
          }
        }
        return next
      })
    }, 1000)
  }

  const handleStart = async () => {
    setRecError(null)
    if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      setRecError('Microphone recording requires HTTPS or localhost. Use Upload audio or Type request instead.')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecError('This browser does not support MediaRecorder audio capture. Use Upload audio or Type request.')
      return
    }
    const chosen = pickSupportedMime()
    if (!chosen) {
      setRecError('No compatible audio recording format is supported by this browser.')
      return
    }

    setRecState('requesting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      setLiveStream(stream)
      chunksRef.current = []
      chosenExtRef.current = chosen.ext
      chosenMimeRef.current = chosen.mimeType || 'audio/webm'

      const recorder = chosen.mimeType
        ? new MediaRecorder(stream, { mimeType: chosen.mimeType })
        : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data)
      }
      recorder.onstop = () => {
        const mime = recorder.mimeType || chosenMimeRef.current
        const blob = new Blob(chunksRef.current, { type: mime })
        cleanupMedia()
        setRecState('idle')
        if (blob.size < 100) {
          setRecError('The recording was empty. Please speak clearly into your microphone and try again.')
          return
        }
        const safeExt = mime.includes('mp4')
          ? '.m4a'
          : mime.includes('ogg')
            ? '.ogg'
            : chosenExtRef.current
        onAudioCaptured(blob, safeExt, mime)
      }
      recorder.onerror = () => {
        cleanupMedia()
        setRecState('idle')
        setRecError('Recording was interrupted by the browser or audio device. Please try again.')
      }

      // Track unexpected microphone disconnect
      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop()
          }
        }
      })

      setElapsed(0)
      recorder.start(250)
      setRecState('recording')
      startTimer()
    } catch (err) {
      cleanupMedia()
      setRecState('idle')
      const name = err instanceof DOMException ? err.name : ''
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setRecError('Microphone permission was denied or dismissed. Enable microphone access or use Upload audio.')
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setRecError('No microphone device was found. Connect a microphone or use Upload audio.')
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setRecError('Microphone is currently in use by another application or unavailable.')
      } else {
        setRecError('Could not start microphone recording. You can upload an audio file or type your request instead.')
      }
    }
  }

  const handlePauseResume = () => {
    const rec = mediaRecorderRef.current
    if (!rec) return
    if (rec.state === 'recording' && typeof rec.pause === 'function') {
      rec.pause()
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current)
        timerRef.current = null
      }
      setRecState('paused')
    } else if (rec.state === 'paused' && typeof rec.resume === 'function') {
      rec.resume()
      startTimer()
      setRecState('recording')
    }
  }

  const handleStop = () => {
    const rec = mediaRecorderRef.current
    if (rec && rec.state !== 'inactive') {
      rec.stop()
    }
  }

  const handleDiscard = () => {
    setRecError(null)
    setElapsed(0)
    onDiscardAudio()
  }

  const canPause = typeof MediaRecorder !== 'undefined' && 'pause' in MediaRecorder.prototype

  return (
    <div className="space-y-4">
      <div className="rounded-[10px] border border-border bg-cream/55 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[13.5px] font-medium text-ink">
            <Mic className="h-4 w-4 text-olive" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {recState === 'recording'
                ? 'Recording live English audio'
                : recState === 'paused'
                  ? 'Recording paused'
                  : recState === 'requesting'
                    ? 'Requesting microphone permission...'
                    : audioBlob
                      ? 'Recording ready for review and transcription'
                      : 'Microphone recorder'}
            </span>
          </div>
          <span className="tabular-nums text-[13px] font-semibold text-ink-secondary">
            {formatSecondsMMSS(elapsed)} / {formatSecondsMMSS(maxDurationSeconds)}
          </span>
        </div>

        <div className="mt-3">
          <AudioLevelMeter stream={liveStream} active={recState === 'recording'} />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {recState === 'idle' && !audioBlob ? (
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-olive px-4 text-[13.5px] font-medium text-surface hover:bg-olive-hover"
            >
              <Mic className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.voice.startRecord}</span>
            </button>
          ) : null}

          {recState === 'recording' || recState === 'paused' ? (
            <>
              {canPause ? (
                <button
                  type="button"
                  onClick={handlePauseResume}
                  className="inline-flex h-10 items-center gap-1.5 rounded-[8px] border border-border-strong bg-surface px-3.5 text-[13.5px] font-medium text-ink hover:bg-sage-soft"
                >
                  {recState === 'recording' ? (
                    <>
                      <Pause className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.voice.pauseRecord}</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t.voice.resumeRecord}</span>
                    </>
                  )}
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleStop}
                className="inline-flex h-10 items-center gap-1.5 rounded-[8px] bg-missing-ink px-4 text-[13.5px] font-medium text-surface hover:opacity-90"
              >
                <Square className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                <span>{t.voice.stopRecord}</span>
              </button>
            </>
          ) : null}

          {recState === 'idle' && audioBlob ? (
            <>
              <button
                type="button"
                onClick={handleDiscard}
                disabled={isTranscribing}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-border-strong bg-surface px-3 text-[13px] font-medium text-ink hover:bg-sage-soft disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.voice.discardRecord}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDiscard()
                  void handleStart()
                }}
                disabled={isTranscribing}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-border-strong bg-surface px-3 text-[13px] font-medium text-ink hover:bg-sage-soft disabled:opacity-50"
              >
                <Mic className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.voice.recordAgain}</span>
              </button>
            </>
          ) : null}
        </div>

        {audioUrl ? (
          <div className="mt-4">
            <audio
              controls
              src={audioUrl}
              aria-label="Recorded English client request preview"
              className="w-full"
            />
          </div>
        ) : null}
      </div>

      {recError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[8px] border border-missing-border bg-missing-bg px-3.5 py-2.5 text-[13px] text-missing-ink"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{recError}</span>
        </div>
      ) : null}

      {transcribeError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[8px] border border-missing-border bg-missing-bg px-3.5 py-2.5 text-[13px] text-missing-ink"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{transcribeError}</span>
        </div>
      ) : null}

      {audioBlob ? (
        <div className="space-y-3 rounded-[10px] border border-border bg-surface p-4">
          <p className="text-[12.5px] leading-relaxed text-ink-secondary">
            {t.voice.consentDisclosure}
          </p>
          <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => onConsentChange(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#3D4B2D]"
            />
            <span>{t.voice.consentLabel}</span>
          </label>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={!consentChecked || isTranscribing}
              onClick={onTranscribe}
              className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-olive px-4 text-[13.5px] font-medium text-surface hover:bg-olive-hover disabled:cursor-not-allowed disabled:opacity-55"
            >
              {isTranscribing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.voice.transcribingBtn}</span>
                </>
              ) : (
                <span>{t.voice.transcribeBtn}</span>
              )}
            </button>
            {isTranscribing ? (
              <button
                type="button"
                onClick={onCancelTranscribe}
                className="inline-flex h-10 items-center rounded-[8px] border border-border-strong bg-surface px-3.5 text-[13px] font-medium text-ink hover:bg-sage-soft"
              >
                {t.voice.cancelTranscribe}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

import { useRef, useState } from 'react'
import { AlertCircle, Loader2, Trash2, Upload } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'

const ACCEPTED_EXTS = ['.wav', '.mp3', '.m4a', '.mp4', '.webm', '.ogg', '.flac']

interface AudioUploadPanelProps {
  maxUploadBytes: number
  audioUrl: string | null
  audioBlob: Blob | null
  isTranscribing: boolean
  transcribeError: string | null
  consentChecked: boolean
  onConsentChange: (v: boolean) => void
  onFileAccepted: (blob: Blob, ext: string, mime: string, displayName: string) => void
  onDiscardAudio: () => void
  onTranscribe: () => void
  onCancelTranscribe: () => void
}

export function AudioUploadPanel({
  maxUploadBytes,
  audioUrl,
  audioBlob,
  isTranscribing,
  transcribeError,
  consentChecked,
  onConsentChange,
  onFileAccepted,
  onDiscardAudio,
  onTranscribe,
  onCancelTranscribe,
}: AudioUploadPanelProps) {
  const { t } = useI18n()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [selectedName, setSelectedName] = useState<string | null>(null)

  const validateAndAccept = (file: File) => {
    setFileError(null)
    if (file.size === 0) {
      setFileError('Selected file is empty. Choose a valid English audio recording.')
      return
    }
    if (file.size > maxUploadBytes) {
      const mb = (maxUploadBytes / (1024 * 1024)).toFixed(1)
      setFileError(`File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the ${mb} MB limit.`)
      return
    }
    const lower = file.name.toLowerCase()
    const ext = ACCEPTED_EXTS.find((e) => lower.endsWith(e))
    if (!ext) {
      setFileError('Unsupported file format. Accepted: WAV, MP3, M4A, MP4, WebM, OGG, FLAC.')
      return
    }
    setSelectedName(file.name)
    onFileAccepted(file, ext, file.type || 'application/octet-stream', file.name)
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          const f = e.dataTransfer.files?.[0]
          if (f) validateAndAccept(f)
        }}
        className={`rounded-[10px] border border-dashed p-6 text-center transition-colors ${
          dragOver ? 'border-olive bg-sage-soft' : 'border-border-strong bg-cream/45'
        }`}
      >
        <Upload className="mx-auto h-6 w-6 text-olive" strokeWidth={1.75} aria-hidden="true" />
        <p className="mt-2.5 text-[14px] font-medium text-ink">{t.voice.uploadPrompt}</p>
        <p className="mt-1 text-[12px] text-ink-muted">{t.voice.uploadFormats}</p>

        <input
          ref={inputRef}
          id="voicetrace-file-input"
          type="file"
          accept={ACCEPTED_EXTS.join(',')}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) validateAndAccept(f)
            e.target.value = ''
          }}
        />

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-border-strong bg-surface px-4 text-[13px] font-medium text-ink hover:bg-sage-soft"
        >
          <span>{t.voice.chooseFile}</span>
        </button>

        {selectedName && audioBlob ? (
          <p className="mt-3 text-[12.5px] font-medium text-confirmed-ink">
            {selectedName} ({(audioBlob.size / 1024).toFixed(0)} KB)
          </p>
        ) : null}
      </div>

      {fileError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[8px] border border-missing-border bg-missing-bg px-3.5 py-2.5 text-[13px] text-missing-ink"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{fileError}</span>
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

      {audioUrl && audioBlob ? (
        <div className="space-y-3 rounded-[10px] border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-ink">Audio preview</span>
            <button
              type="button"
              disabled={isTranscribing}
              onClick={() => {
                setSelectedName(null)
                setFileError(null)
                onDiscardAudio()
              }}
              className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-border-strong px-2.5 text-[12px] font-medium text-ink hover:bg-sage-soft disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.voice.deleteAudio}</span>
            </button>
          </div>
          <audio
            controls
            src={audioUrl}
            aria-label="Uploaded English audio preview"
            className="w-full"
          />
          <p className="text-[12.5px] leading-relaxed text-ink-secondary">
            {t.voice.consentDisclosure}
          </p>
          <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => onConsentChange(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#0F5C4D]"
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

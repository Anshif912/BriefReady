import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  FileText,
  FlaskConical,
  Loader2,
  Lock,
  Mic,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useWorkspace } from '../hooks/useWorkspace'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useI18n } from '../i18n/useI18n'
import { INPUT_LANGUAGE_OPTIONS, type InputLanguageHint } from '../i18n/types'
import { AudioUploadPanel } from '../features/voicetrace/AudioUploadPanel'
import { TranscriptReviewWorkspace } from '../features/voicetrace/TranscriptReviewWorkspace'
import { VoiceRecorderPanel } from '../features/voicetrace/VoiceRecorderPanel'
import { AnalysisApiError } from '../services/analysisService'
import { transcribeEnglishAudio } from '../services/voiceTraceService'
import type { WorkspaceGuardLocationState } from '../components/WorkspaceRouteGuard'

const MAX_RECOMMENDED_CHARS = 12000

export function RequestPage() {
  useDocumentTitle('Project request workspace')
  const navigate = useNavigate()
  const location = useLocation()
  const { t, inputLangHint, setInputLangHint } = useI18n()
  const errorSummaryRef = useRef<HTMLDivElement>(null)
  const [confirmClearDraft, setConfirmClearDraft] = useState(false)
  const [showColdStartHint, setShowColdStartHint] = useState(false)
  const [dismissedGuardKey, setDismissedGuardKey] = useState<string | null>(null)
  const [inputMode, setInputMode] = useState<'type' | 'record' | 'upload'>('type')
  const [voiceConsent, setVoiceConsent] = useState(false)
  const [voiceExt, setVoiceExt] = useState('.webm')
  const [voiceDisplayName, setVoiceDisplayName] = useState<string | null>(null)
  const [isTranscribing, setIsTranscribing] = useState(false)
  const [transcribeError, setTranscribeError] = useState<string | null>(null)
  const transcribeAbortRef = useRef<AbortController | null>(null)

  const {
    projectName,
    rawText,
    isSampleTextLoaded,
    hasValidAnalysis,
    voiceCapabilities: voiceCaps,
    ensureCapabilitiesLoaded,
    isAnalyzing,
    analyzeError,
    draftPersistenceEnabled,
    lastDraftSavedAt,
    hasSavedDraft,
    setProjectName,
    setRawText,
    loadSampleIntoEditor,
    clearRequest,
    runAnalysis,
    cancelAnalysis,
    setDraftPersistenceEnabled,
    saveDraftNow,
    clearSavedDraft,
    voiceSession,
    setVoiceAudio,
    setVoiceTranscription,
    setReviewedTranscript,
    restoreOriginalTranscript,
    setVoiceReviewerApproved,
    deleteVoiceAudio,
    clearVoiceSession,
    runVoiceAnalysis,
  } = useWorkspace()

  useEffect(() => {
    ensureCapabilitiesLoaded()
    return () => {
      transcribeAbortRef.current?.abort()
    }
  }, [ensureCapabilitiesLoaded])

  const guardState = location.state as WorkspaceGuardLocationState | null
  const activeGuardReason =
    guardState?.guardReason &&
    dismissedGuardKey !== `${location.key}:${guardState.guardReason}` &&
    !(guardState.guardReason === 'requires_project' && hasValidAnalysis)
      ? guardState.guardReason
      : null
  const guardMessage =
    activeGuardReason === 'feature_disabled'
      ? t.nav.lockedFeatureDisabled
      : activeGuardReason === 'requires_project'
        ? t.nav.lockedRequiresProject
        : null

  const handleModeSwitch = (next: 'type' | 'record' | 'upload') => {
    if (next === inputMode) return
    if (next === 'type' && voiceSession?.audioBlob && !voiceSession.transcription) {
      if (!window.confirm(t.voice.switchConfirm)) return
    }
    setTranscribeError(null)
    setInputMode(next)
  }

  const handleTranscribe = async () => {
    if (!voiceSession?.audioBlob || !voiceConsent) return
    transcribeAbortRef.current?.abort()
    const controller = new AbortController()
    transcribeAbortRef.current = controller
    setIsTranscribing(true)
    setTranscribeError(null)
    try {
      const safeName = voiceDisplayName || `recording${voiceExt}`
      const result = await transcribeEnglishAudio({
        audioBlob: voiceSession.audioBlob,
        filename: safeName,
        consent: true,
        projectSessionId: voiceSession.projectSessionId,
        signal: controller.signal,
      })
      setVoiceTranscription(result)
    } catch (err) {
      if (err instanceof AnalysisApiError) {
        setTranscribeError(err.message)
      } else {
        setTranscribeError('Transcription failed. Your recording is preserved locally — retry or type your request.')
      }
    } finally {
      if (transcribeAbortRef.current === controller) transcribeAbortRef.current = null
      setIsTranscribing(false)
    }
  }

  const handleCancelTranscribe = () => {
    transcribeAbortRef.current?.abort()
    transcribeAbortRef.current = null
    setIsTranscribing(false)
  }

  const handleConfirmVoiceAndAnalyze = async () => {
    const outcome = await runVoiceAnalysis()
    if (outcome === 'analysis') {
      navigate('/review')
    }
  }

  const trimmedLength = rawText.trim().length
  const charCount = rawText.length

  useEffect(() => {
    if (!isAnalyzing) {
      return
    }
    const timer = window.setTimeout(() => setShowColdStartHint(true), 4500)
    return () => {
      window.clearTimeout(timer)
      setShowColdStartHint(false)
    }
  }, [isAnalyzing])

  const handleAnalyse = async (event: React.FormEvent) => {
    event.preventDefault()
    const outcome = await runAnalysis()
    if (outcome === 'analysis') {
      navigate('/review')
    } else if (outcome === 'error') {
      window.setTimeout(() => {
        errorSummaryRef.current?.focus()
      }, 20)
    }
  }

  const handleClearSavedDraft = () => {
    clearSavedDraft()
    setConfirmClearDraft(false)
  }

  const formattedSavedTime = lastDraftSavedAt
    ? new Date(lastDraftSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null

  return (
    <div className="bg-cream">
      <div className="workspace-header-band">
        <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="editorial-title text-[clamp(1.75rem,2.6vw,2.25rem)] font-medium leading-[1.16] tracking-[-0.02em] text-ink">
                {t.request.title}
              </h1>
              <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-ink-secondary">
                {t.request.subtitle}
              </p>
            </div>

            {/* Three input modes (Type / Record English voice / Upload English audio) */}
            <div
              role="tablist"
              aria-label="Project request input mode"
              className="inline-flex shrink-0 flex-wrap gap-1 self-start rounded-[10px] border border-border-strong bg-paper p-1 shadow-[var(--shadow-sheet)] lg:self-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'type'}
                onClick={() => handleModeSwitch('type')}
                className={`inline-flex h-9 items-center gap-1.5 rounded-[7px] px-3.5 text-[13px] font-medium transition-colors ${
                  inputMode === 'type'
                    ? 'bg-forest text-forest-ink'
                    : 'text-ink-secondary hover:bg-sage-soft hover:text-ink'
                }`}
              >
                <FileText className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.voice.modeType}</span>
              </button>
              {voiceCaps.enabled ? (
                <>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputMode === 'record'}
                    onClick={() => handleModeSwitch('record')}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-[7px] px-3.5 text-[13px] font-medium transition-colors ${
                      inputMode === 'record'
                        ? 'bg-forest text-forest-ink'
                        : 'text-ink-secondary hover:bg-sage-soft hover:text-ink'
                    }`}
                  >
                    <Mic className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.voice.modeRecord}</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={inputMode === 'upload'}
                    onClick={() => handleModeSwitch('upload')}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-[7px] px-3.5 text-[13px] font-medium transition-colors ${
                      inputMode === 'upload'
                        ? 'bg-forest text-forest-ink'
                        : 'text-ink-secondary hover:bg-sage-soft hover:text-ink'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.voice.modeUpload}</span>
                  </button>
                </>
              ) : null}
            </div>
          </div>

          {!voiceCaps.enabled ? (
            <p className="mt-3 text-[12.5px] text-ink-muted">{t.voice.disabledNotice}</p>
          ) : inputMode !== 'type' ? (
            <p className="mt-3 rounded-[8px] border border-border bg-paper px-3.5 py-2 text-[12.5px] text-ink-secondary">
              {t.voice.englishOnlyNotice}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {guardMessage ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="workspace-guard-notice"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border-strong bg-white px-4 py-3 text-[13.5px] text-ink shadow-[var(--shadow-sheet)]"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-olive" strokeWidth={1.75} aria-hidden="true" />
            <span>{guardMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedGuardKey(`${location.key}:${activeGuardReason ?? ''}`)}
            aria-label={t.request.cancel}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-secondary hover:bg-sage-soft hover:text-ink"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      ) : null}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Main document editor */}
        <div className="lg:col-span-8">

          {inputMode !== 'type' && voiceCaps.enabled ? (
            <div className="space-y-5">
              {/* Avoid stacking duplicate audio preview players once TranscriptReviewWorkspace is open */}
              {!voiceSession?.transcription ? (
              <div className="rounded-[12px] border border-border-strong bg-surface p-5 shadow-[var(--shadow-sheet)] sm:p-7">
                <div className="mb-4">
                  <label
                    htmlFor="voice-project-name-input"
                    className="block text-[13px] font-medium text-ink"
                  >
                    {t.request.projectNameLabel}
                  </label>
                  <input
                    id="voice-project-name-input"
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="Client discovery voice brief"
                    className="mt-1.5 h-10 w-full rounded-[8px] border border-border-strong bg-surface px-3.5 text-[14px] text-ink placeholder:text-ink-muted/75 focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/20"
                  />
                </div>

                {inputMode === 'record' ? (
                  <VoiceRecorderPanel
                    maxDurationSeconds={voiceCaps.maxDurationSeconds}
                    audioUrl={voiceSession?.audioUrl ?? null}
                    audioBlob={voiceSession?.audioBlob ?? null}
                    isTranscribing={isTranscribing}
                    transcribeError={transcribeError}
                    consentChecked={voiceConsent}
                    onConsentChange={setVoiceConsent}
                    onAudioCaptured={(blob, ext, mime) => {
                      setVoiceExt(ext)
                      setVoiceDisplayName(null)
                      setTranscribeError(null)
                      setVoiceAudio(blob, ext, mime)
                    }}
                    onDiscardAudio={() => {
                      setVoiceConsent(false)
                      setVoiceDisplayName(null)
                      setTranscribeError(null)
                      clearVoiceSession()
                    }}
                    onTranscribe={() => void handleTranscribe()}
                    onCancelTranscribe={handleCancelTranscribe}
                  />
                ) : (
                  <AudioUploadPanel
                    maxUploadBytes={voiceCaps.maxUploadBytes}
                    audioUrl={voiceSession?.audioUrl ?? null}
                    audioBlob={voiceSession?.audioBlob ?? null}
                    isTranscribing={isTranscribing}
                    transcribeError={transcribeError}
                    consentChecked={voiceConsent}
                    onConsentChange={setVoiceConsent}
                    onFileAccepted={(blob, ext, mime, displayName) => {
                      setVoiceExt(ext)
                      setVoiceDisplayName(displayName)
                      setTranscribeError(null)
                      setVoiceAudio(blob, ext, mime)
                    }}
                    onDiscardAudio={() => {
                      setVoiceConsent(false)
                      setVoiceDisplayName(null)
                      setTranscribeError(null)
                      clearVoiceSession()
                    }}
                    onTranscribe={() => void handleTranscribe()}
                    onCancelTranscribe={handleCancelTranscribe}
                  />
                )}
              </div>
              ) : null}

              {analyzeError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-[8px] border border-missing-border bg-missing-bg px-4 py-3 text-[13px] text-missing-ink"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{analyzeError}</span>
                </div>
              ) : null}

              {voiceSession?.transcription ? (
                <TranscriptReviewWorkspace
                  transcription={voiceSession.transcription}
                  reviewedTranscript={voiceSession.reviewedTranscript}
                  audioUrl={voiceSession.audioUrl}
                  audioDeleted={voiceSession.audioDeleted}
                  reviewerApproved={voiceSession.reviewerApproved}
                  isAnalyzing={isAnalyzing}
                  onReviewedChange={setReviewedTranscript}
                  onRestoreOriginal={restoreOriginalTranscript}
                  onApprovedChange={setVoiceReviewerApproved}
                  onDeleteAudio={deleteVoiceAudio}
                  onConfirmAndAnalyze={() => void handleConfirmVoiceAndAnalyze()}
                />
              ) : null}
            </div>
          ) : (
          <form
            onSubmit={handleAnalyse}
            noValidate
            className="rounded-[12px] border border-border-strong bg-paper p-5 shadow-[var(--shadow-folio)] sm:p-7"
          >
            {/* Error summary with retry (client text is ALWAYS preserved) */}
            {analyzeError ? (
              <div
                ref={errorSummaryRef}
                role="alert"
                tabIndex={-1}
                className="mb-5 flex items-start gap-3 rounded-[8px] border border-missing-border bg-missing-bg px-4 py-3 text-[13.5px] text-ink outline-none"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-missing-ink"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-missing-ink">{t.request.errorHeading}</p>
                  <p className="mt-0.5 leading-relaxed text-ink-secondary">
                    {analyzeError}{' '}
                    <a
                      href="#client-request-input"
                      className="font-medium text-missing-ink underline underline-offset-2"
                    >
                      {t.request.goToField}
                    </a>
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="inline-flex h-8 items-center rounded-[7px] border border-missing-border bg-surface px-3 text-[12.5px] font-medium text-missing-ink hover:bg-cream"
                    >
                      {t.request.retryBtn}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Honest live analysis status bar (no fake percentages) */}
            {isAnalyzing ? (
              <div
                role="status"
                aria-live="polite"
                className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border-strong bg-sage-soft px-4 py-3 text-[13px] text-ink"
              >
                <div className="flex items-center gap-2.5">
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin text-olive"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    {t.request.analyzingStatus}
                    {showColdStartHint ? (
                      <span className="mt-1 block text-[12px] text-ink-secondary">
                        {t.request.coldStartHint}
                      </span>
                    ) : null}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={cancelAnalysis}
                  className="inline-flex h-8 items-center rounded-[7px] border border-border-strong bg-surface px-3 text-[12.5px] font-medium text-ink hover:bg-cream"
                >
                  {t.request.cancelBtn}
                </button>
              </div>
            ) : null}

            {/* Optional project name + input language hint */}
            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-8">
                <label
                  htmlFor="project-name-input"
                  className="block text-[13px] font-medium text-ink"
                >
                  {t.request.projectNameLabel}
                </label>
                <input
                  id="project-name-input"
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder="Briar & Crumb Bakery — Online Ordering Site"
                  className="mt-1.5 h-10 w-full rounded-[8px] border border-border-strong bg-surface px-3.5 text-[14px] text-ink placeholder:text-ink-muted/75 focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/20"
                />
              </div>
              <div className="sm:col-span-4">
                <label
                  htmlFor="request-input-lang"
                  className="block text-[13px] font-medium text-ink"
                >
                  {t.request.inputLangRow}
                </label>
                <select
                  id="request-input-lang"
                  value={inputLangHint}
                  onChange={(e) => setInputLangHint(e.target.value as InputLanguageHint)}
                  className="mt-1.5 h-10 w-full rounded-[8px] border border-border-strong bg-surface px-3 text-[13.5px] text-ink focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/20"
                >
                  {INPUT_LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Raw request editor */}
            <div className="mt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="client-request-input"
                  className="text-[13px] font-medium text-ink"
                >
                  {t.request.requestLabel}
                </label>
                <span
                  aria-live="polite"
                  className={`tabular-nums text-[12px] ${
                    charCount > MAX_RECOMMENDED_CHARS ? 'text-unclear-ink font-medium' : 'text-ink-muted'
                  }`}
                >
                  {charCount.toLocaleString()} / {MAX_RECOMMENDED_CHARS.toLocaleString()} {t.request.charCounterSuffix}
                  {trimmedLength > 0 && trimmedLength < 20 ? ` ${t.request.minHint}` : ''}
                </span>
              </div>

              <textarea
                id="client-request-input"
                rows={13}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Paste the client email, message thread, or brief verbatim..."
                aria-invalid={Boolean(analyzeError)}
                aria-describedby="request-input-instructions"
                className={`mt-1.5 w-full rounded-[8px] border bg-cream/35 p-4 text-[14.5px] leading-[1.68] text-ink placeholder:text-ink-muted/75 focus:bg-surface focus:outline-none focus:ring-2 ${
                  analyzeError
                    ? 'border-missing-ink focus:border-missing-ink focus:ring-missing-ink/20'
                    : 'border-border-strong focus:border-olive focus:ring-olive/20'
                }`}
              />

              <p id="request-input-instructions" className="mt-2 text-[12.5px] text-ink-muted">
                {t.request.instructions}
              </p>
            </div>

            {/* Action bar */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={loadSampleIntoEditor}
                  className="inline-flex h-10 items-center gap-2 rounded-[8px] border border-border-strong bg-surface px-3.5 text-[13.5px] font-medium text-ink transition-colors duration-150 hover:bg-sage-soft"
                >
                  <FlaskConical
                    className="h-4 w-4 text-olive"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{t.request.loadSample}</span>
                </button>
                <button
                  type="button"
                  onClick={clearRequest}
                  disabled={rawText.length === 0 && projectName.length === 0 && !hasValidAnalysis}
                  className="inline-flex h-10 items-center gap-1.5 rounded-[8px] border border-transparent px-3 text-[13.5px] font-medium text-ink-secondary transition-colors duration-150 hover:bg-sage-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.request.clearRequest}</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={isAnalyzing}
                className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-olive px-5 text-[14px] font-medium text-surface transition-[background-color,transform] duration-150 hover:bg-olive-hover active:scale-[0.98] disabled:opacity-70"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t.request.analysingBtn}</span>
                  </>
                ) : (
                  <>
                    <span>{t.request.analyseBtn}</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </form>
          )}
        </div>

        {/* Right rail: privacy notice, draft controls, Stage 1 disclosure */}
        <aside className="flex flex-col gap-4 lg:col-span-4">
          <section className="rounded-[10px] border border-border bg-surface p-5 shadow-[var(--shadow-sheet)]">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-olive" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-[14px] font-semibold text-ink">
                {t.request.privacyTitle}
              </h2>
            </div>
            <p className="mt-2.5 text-[13px] leading-relaxed text-ink-secondary">
              {t.request.privacyBody1}
            </p>
            <p className="mt-2 text-[12.5px] leading-relaxed text-ink-secondary">
              {t.request.privacyBody2}
            </p>
            <p className="mt-2 text-[12.5px] font-medium leading-relaxed text-unclear-ink">
              {t.request.privacyWarn}
            </p>
          </section>

          <section className="rounded-[10px] border border-border bg-surface p-5 shadow-[var(--shadow-sheet)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Save className="h-4 w-4 text-olive" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-[14px] font-semibold text-ink">{t.request.draftTitle}</h2>
              </div>
              <span className="text-[11.5px] font-medium text-ink-muted">{t.request.optIn}</span>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">
              {t.request.draftBody}
            </p>

            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-[8px] border border-border bg-cream/60 p-3 text-[13px] text-ink">
              <input
                type="checkbox"
                checked={draftPersistenceEnabled}
                onChange={(e) => setDraftPersistenceEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#0F5C4D]"
              />
              <span>
                {t.request.saveLocalLabel}
                {formattedSavedTime ? (
                  <span className="mt-0.5 block text-[12px] text-ink-muted">
                    Last saved at {formattedSavedTime}
                  </span>
                ) : null}
              </span>
            </label>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {draftPersistenceEnabled ? (
                <button
                  type="button"
                  onClick={saveDraftNow}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3 text-[12.5px] font-medium text-ink transition-colors hover:bg-sage-soft"
                >
                  {t.request.saveNow}
                </button>
              ) : null}
              {hasSavedDraft ? (
                confirmClearDraft ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleClearSavedDraft}
                      className="inline-flex h-8 items-center rounded-[7px] border border-missing-border bg-missing-bg px-3 text-[12.5px] font-medium text-missing-ink"
                    >
                      {t.request.confirmDelete}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearDraft(false)}
                      className="inline-flex h-8 items-center rounded-[7px] px-2 text-[12.5px] text-ink-muted hover:text-ink"
                    >
                      {t.request.cancel}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearDraft(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-missing-border bg-surface px-3 text-[12.5px] font-medium text-missing-ink transition-colors hover:bg-missing-bg"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    {t.request.removeDraft}
                  </button>
                )
              ) : null}
            </div>
          </section>

          <section className="rounded-[10px] border border-border bg-sage-soft/60 p-5">
            <h2 className="text-[13.5px] font-semibold text-ink">{t.request.sampleCardTitle}</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">
              {t.request.sampleCardBody}
            </p>
            {isSampleTextLoaded ? (
              <p className="mt-2.5 text-[12px] font-medium text-confirmed-ink">
                Sample bakery request loaded in editor. Submitting runs live backend analysis.
              </p>
            ) : null}
          </section>
        </aside>
      </div>
      </div>
    </div>
  )
}

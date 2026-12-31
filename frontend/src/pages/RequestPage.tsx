import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  FlaskConical,
  Loader2,
  Lock,
  Save,
  Trash2,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useWorkspace } from '../hooks/useWorkspace'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

const MAX_RECOMMENDED_CHARS = 12000

export function RequestPage() {
  useDocumentTitle('Project request workspace')
  const navigate = useNavigate()
  const errorSummaryRef = useRef<HTMLDivElement>(null)
  const [confirmClearDraft, setConfirmClearDraft] = useState(false)
  const [showColdStartHint, setShowColdStartHint] = useState(false)

  const {
    projectName,
    rawText,
    isSampleTextLoaded,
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
  } = useWorkspace()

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
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Main document editor */}
        <div className="lg:col-span-8">
          <div className="mb-6">
            <h1 className="editorial-title text-[clamp(1.75rem,2.6vw,2.25rem)] font-medium leading-[1.15] tracking-[-0.015em] text-ink">
              Submit client project request
            </h1>
            <p className="mt-2 max-w-2xl text-[14.5px] leading-relaxed text-ink-secondary">
              Paste the client&rsquo;s email, message, or discovery notes verbatim. BriefReady
              preserves the original text unchanged so every extracted requirement stays traceable.
            </p>
          </div>

          <form
            onSubmit={handleAnalyse}
            noValidate
            className="rounded-[12px] border border-border-strong bg-surface p-5 shadow-[var(--shadow-sheet)] sm:p-7"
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
                  <p className="font-semibold text-missing-ink">Unable to analyse request</p>
                  <p className="mt-0.5 leading-relaxed text-ink-secondary">
                    {analyzeError}{' '}
                    <a
                      href="#client-request-input"
                      className="font-medium text-missing-ink underline underline-offset-2"
                    >
                      Go to request field
                    </a>
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="inline-flex h-8 items-center rounded-[7px] border border-missing-border bg-surface px-3 text-[12.5px] font-medium text-missing-ink hover:bg-cream"
                    >
                      Retry analysis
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
                    Contacting BriefReady extraction engine (Gemini → Groq → rule-based fallback
                    as needed)...
                    {showColdStartHint ? (
                      <span className="mt-1 block text-[12px] text-ink-secondary">
                        First request after idle can take 30–60 seconds while the server wakes up. Your original text is preserved.
                      </span>
                    ) : null}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={cancelAnalysis}
                  className="inline-flex h-8 items-center rounded-[7px] border border-border-strong bg-surface px-3 text-[12.5px] font-medium text-ink hover:bg-cream"
                >
                  Cancel request
                </button>
              </div>
            ) : null}

            {/* Optional project name */}
            <div>
              <label
                htmlFor="project-name-input"
                className="block text-[13px] font-medium text-ink"
              >
                Project name <span className="font-normal text-ink-muted">(optional)</span>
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

            {/* Raw request editor */}
            <div className="mt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="client-request-input"
                  className="text-[13px] font-medium text-ink"
                >
                  Original client request
                </label>
                <span
                  aria-live="polite"
                  className={`tabular-nums text-[12px] ${
                    charCount > MAX_RECOMMENDED_CHARS ? 'text-unclear-ink font-medium' : 'text-ink-muted'
                  }`}
                >
                  {charCount.toLocaleString()} / {MAX_RECOMMENDED_CHARS.toLocaleString()} characters
                  {trimmedLength > 0 && trimmedLength < 20 ? ' (minimum 20)' : ''}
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
                Keep informal wording, deadlines, and adjectives intact so ambiguity detection can
                flag terms like &ldquo;modern&rdquo;, &ldquo;fast&rdquo;, or &ldquo;ASAP&rdquo;.
                User-supplied text is always rendered safely as plain text.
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
                  <span>Load sample request</span>
                </button>
                <button
                  type="button"
                  onClick={clearRequest}
                  disabled={rawText.length === 0 && projectName.length === 0}
                  className="inline-flex h-10 items-center gap-1.5 rounded-[8px] border border-transparent px-3 text-[13.5px] font-medium text-ink-secondary transition-colors duration-150 hover:bg-sage-soft hover:text-ink disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Clear request</span>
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
                    <span>Analysing...</span>
                  </>
                ) : (
                  <>
                    <span>Analyse request</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Right rail: privacy notice, draft controls, Stage 1 disclosure */}
        <aside className="flex flex-col gap-4 lg:col-span-4 lg:pt-[76px]">
          <section className="rounded-[10px] border border-border bg-surface p-5 shadow-[var(--shadow-sheet)]">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-olive" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-[14px] font-semibold text-ink">
                Privacy &amp; external AI disclosure
              </h2>
            </div>
            <p className="mt-2.5 text-[13px] leading-relaxed text-ink-secondary">
              Submitting a request sends its text to BriefReady&rsquo;s FastAPI backend, which
              forwards it to <strong>Google Gemini</strong> (primary) or <strong>Groq Cloud</strong>{' '}
              (secondary) when server API keys are configured. BriefReady never logs or stores raw
              requests on the server, and never exposes API keys to the browser.
            </p>
            <p className="mt-2 text-[12.5px] leading-relaxed text-ink-secondary">
              Note on provider retention: Google states Gemini API Free Tier inputs may be used to
              improve products; Groq states standard inference inputs are transient by default
              unless retention features are enabled. If providers are unavailable or unconfigured,
              BriefReady falls back to local deterministic Python rules.
            </p>
            <p className="mt-2 text-[12.5px] font-medium leading-relaxed text-unclear-ink">
              Do not submit passwords, API keys, personal identity records, or confidential client
              contracts.
            </p>
          </section>

          <section className="rounded-[10px] border border-border bg-surface p-5 shadow-[var(--shadow-sheet)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Save className="h-4 w-4 text-olive" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-[14px] font-semibold text-ink">Browser draft persistence</h2>
              </div>
              <span className="text-[11.5px] font-medium text-ink-muted">Opt-in</span>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">
              BriefReady never stores client requests in <code className="text-[12px]">localStorage</code>{' '}
              automatically. Enable local saving only if you want this draft kept in this browser.
            </p>

            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-[8px] border border-border bg-cream/60 p-3 text-[13px] text-ink">
              <input
                type="checkbox"
                checked={draftPersistenceEnabled}
                onChange={(e) => setDraftPersistenceEnabled(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#3D4B2D]"
              />
              <span>
                Save draft locally in this browser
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
                  Save now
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
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearDraft(false)}
                      className="inline-flex h-8 items-center rounded-[7px] px-2 text-[12.5px] text-ink-muted hover:text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearDraft(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-missing-border bg-surface px-3 text-[12.5px] font-medium text-missing-ink transition-colors hover:bg-missing-bg"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    Remove saved draft
                  </button>
                )
              ) : null}
            </div>
          </section>

          <section className="rounded-[10px] border border-border bg-sage-soft/60 p-5">
            <h2 className="text-[13.5px] font-semibold text-ink">Live extraction &amp; sample mode</h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">
              Paste any custom client project request to run the live backend extraction pipeline.
              Use <strong>Explore a sample project</strong> from the landing screen to view the
              pre-authored Briar &amp; Crumb Bakery demonstration. Sample data is never substituted
              for custom text.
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
  )
}

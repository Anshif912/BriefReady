import { useEffect, useState } from 'react'
import { AlertCircle, ArrowRight, CheckCircle2, Clock, Link2, Loader2, RefreshCw } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { CopyButton } from '../components/CopyButton'
import { ModeBanner } from '../components/ModeBanner'
import { PriorityBadge } from '../components/StatusBadge'
import { WorkspaceEmptyState } from '../components/WorkspaceEmptyState'
import { useWorkspace } from '../hooks/useWorkspace'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useI18n } from '../i18n/useI18n'
import {
  formatAllQuestionsForCopy,
  formatQuestionForCopy,
} from '../utils/briefFormatters'

export function ClarificationPage() {
  useDocumentTitle('Adaptive clarification')
  const { hash } = useLocation()
  const { t } = useI18n()
  const {
    analysis,
    answers,
    updateQuestionAnswer,
    setQuestionResolutionStatus,
    recalculateWithAnswers,
    isRecalculating,
    recalculateError,
    recalculateSuccessMessage,
    setActiveRequirementId,
  } = useWorkspace()
  const [filterMode, setFilterMode] = useState<'all' | 'unanswered' | 'answered'>('all')
  const [confirmChecks, setConfirmChecks] = useState<Record<string, boolean>>({})
  const checkKey = (reqId: string) => `${analysis?.analysisId ?? 'none'}::${reqId}`

  useEffect(() => {
    if (!hash) return
    const target = document.getElementById(hash.replace('#', ''))
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [hash, analysis])

  if (!analysis) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
        <WorkspaceEmptyState
          title={t.clarification.emptyTitle}
          description={t.clarification.emptyBody}
          targetRouteAfterSample="/clarification"
        />
      </div>
    )
  }

  const isSample = analysis.mode === 'sample'
  const reqMap = new Map(analysis.requirements.map((r) => [r.id, r]))
  const sortedQuestions = [...analysis.questions].sort((a, b) => a.priorityRank - b.priorityRank)

  const resolvedCount = sortedQuestions.filter((q) => {
    const draft = answers[q.id]
    const status = draft?.status ?? q.resolutionStatus
    return status === 'answered' || status === 'accepted_sample'
  }).length

  const visibleQuestions = sortedQuestions.filter((q) => {
    const status = answers[q.id]?.status ?? q.resolutionStatus
    const isResolved = status === 'answered' || status === 'accepted_sample'
    if (filterMode === 'unanswered') return !isResolved
    if (filterMode === 'answered') return isResolved
    return true
  })

  const questionsWithDrafts = sortedQuestions.map((q) => ({
    ...q,
    clientAnswer: answers[q.id]?.text ?? q.clientAnswer,
  }))

  const copyAllPayload = formatAllQuestionsForCopy(questionsWithDrafts, analysis.requirements)

  const handleRecalculate = async () => {
    const scopedConfirm: Record<string, boolean> = {}
    for (const q of sortedQuestions) {
      scopedConfirm[q.requirementId] = Boolean(confirmChecks[checkKey(q.requirementId)])
    }
    await recalculateWithAnswers(scopedConfirm)
    setConfirmChecks({})
  }

  return (
    <div className="bg-cream">
      <div className="workspace-header-band">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-6 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div>
            <h1 className="editorial-title text-[clamp(1.75rem,2.6vw,2.25rem)] font-medium leading-[1.16] tracking-[-0.02em] text-ink">
              {t.clarification.title}
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14px] text-ink-secondary">
              {t.clarification.subtitle}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <CopyButton text={copyAllPayload} label={t.clarification.copyAll} size="md" />
            <Link
              to="/brief"
              className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-olive px-4 text-[13px] font-medium text-surface transition-[background-color,transform] duration-150 hover:bg-olive-hover active:scale-[0.98]"
            >
              <span>{t.clarification.openBrief}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">

      <div className="mb-5">
        <ModeBanner
          mode={analysis.mode}
          provider={analysis.provider}
          metadata={analysis.metadata}
          degradedMessage={analysis.degradedReason}
          compact
        />
      </div>

      {recalculateError ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-[8px] border border-missing-border bg-missing-bg px-4 py-3 text-[13px] text-missing-ink"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{recalculateError}</span>
        </div>
      ) : null}

      {recalculateSuccessMessage ? (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-[8px] border border-confirmed-border bg-confirmed-bg px-4 py-3 text-[13px] text-confirmed-ink"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{recalculateSuccessMessage}</span>
        </div>
      ) : null}

      {/* Progress, recalculate CTA & filter bar */}
      <div className="mb-5 overflow-hidden rounded-[10px] border border-border-strong bg-surface shadow-[var(--shadow-sheet)]">
        <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3 text-[13.5px]">
            <span className="font-semibold text-ink tabular-nums">
              {resolvedCount} of {sortedQuestions.length} draft answers recorded
            </span>
            {!isSample && analysis.readiness.score !== null ? (
              <span className="font-mono-data text-[12px] text-ink-secondary">
                PRS <strong>{analysis.readiness.score}%</strong> ({analysis.readiness.assessment})
              </span>
            ) : (
              <span className="text-[12.5px] text-ink-muted">
                Sample mode (live recalculation runs on analysed requests)
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
          {!isSample ? (
            <button
              type="button"
              onClick={handleRecalculate}
              disabled={isRecalculating}
              className="inline-flex h-8 items-center gap-1.5 rounded-[7px] bg-olive px-3.5 text-[12.5px] font-medium text-surface transition-colors hover:bg-olive-hover disabled:opacity-60"
            >
              {isRecalculating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{isRecalculating ? t.clarification.recalculating : t.clarification.recalculate}</span>
            </button>
          ) : null}

          <div className="flex items-center gap-1.5" role="group" aria-label="Filter questions">
            {(
              [
                { key: 'all', label: t.clarification.filterAll },
                { key: 'unanswered', label: t.clarification.filterUnanswered },
                { key: 'answered', label: t.clarification.filterRecorded },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterMode(tab.key)}
                aria-pressed={filterMode === tab.key}
                className={`h-8 rounded-[7px] border px-3 text-[12.5px] font-medium transition-colors ${
                  filterMode === tab.key
                    ? 'border-olive bg-olive text-surface'
                    : 'border-border bg-cream/60 text-ink-secondary hover:border-border-strong hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        </div>
        <div className="h-1 w-full bg-sage-soft" aria-hidden="true">
          <div
            className="h-full bg-olive transition-[width] duration-300"
            style={{
              width: `${
                sortedQuestions.length > 0
                  ? Math.round((resolvedCount / sortedQuestions.length) * 100)
                  : 0
              }%`,
            }}
          />
        </div>
      </div>

      {visibleQuestions.length === 0 ? (
        <div className="rounded-[10px] border border-border bg-surface p-8 text-center">
          <p className="text-[14px] font-medium text-ink">
            {sortedQuestions.length === 0
              ? t.clarification.noRemaining
              : 'No questions in this view'}
          </p>
          {sortedQuestions.length > 0 ? (
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className="mt-3 inline-flex h-8 items-center rounded-[7px] border border-border-strong bg-surface px-3 text-[12.5px] font-medium text-ink hover:bg-sage-soft"
            >
              Show all questions
            </button>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {visibleQuestions.map((q) => {
            const relatedReq = reqMap.get(q.requirementId)
            const draft = answers[q.id]
            const currentAnswer = draft?.text ?? q.clientAnswer
            const currentStatus = draft?.status ?? q.resolutionStatus
            const isResolved =
              currentStatus === 'answered' || currentStatus === 'accepted_sample'

            const singleCopy = formatQuestionForCopy(
              { ...q, clientAnswer: currentAnswer },
              relatedReq,
            )

            return (
              <article
                key={q.id}
                id={q.id}
                className={`rounded-[12px] border bg-surface p-5 shadow-[var(--shadow-sheet)] transition-colors sm:p-6 ${
                  hash === `#${q.id}` ? 'border-olive ring-1 ring-olive/25' : 'border-border'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-data rounded-[5px] bg-forest px-2 py-1 text-[11.5px] font-medium leading-none text-brass-bright">
                      #{q.priorityRank} · {q.id}
                    </span>
                    <PriorityBadge tier={q.priorityTier} />
                    {q.rrpaScore100 !== null && q.rrpaScore100 !== undefined ? (
                      <span className="font-mono-data rounded-[5px] border border-border bg-cream px-2 py-1 text-[11px] font-medium leading-none text-ink-secondary">
                        RRPA {q.rrpaScore100.toFixed(1)}
                      </span>
                    ) : null}
                    <span
                      className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-1 text-[11px] font-medium leading-none ${
                        isResolved
                          ? 'border-confirmed-border bg-confirmed-bg text-confirmed-ink'
                          : 'border-border bg-cream text-ink-muted'
                      }`}
                    >
                      {isResolved ? (
                        <CheckCircle2 className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <Clock className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      {currentStatus === 'accepted_sample'
                        ? 'Marked resolved (sample)'
                        : currentStatus === 'answered'
                          ? t.clarification.answeredBadge
                          : t.clarification.unansweredBadge}
                    </span>
                  </div>

                  <CopyButton text={singleCopy} label={t.clarification.copyQuestion} />
                </div>

                <h2 className="mt-3 text-[16px] font-semibold leading-snug text-ink">
                  {q.question}
                </h2>

                <div className="mt-3 grid gap-4 border-l-2 border-border-strong pl-4 py-1 text-[13px] md:grid-cols-12">
                  <div className="md:col-span-6">
                    <p className="text-[12px] font-semibold text-ink-secondary">
                      {t.clarification.whyMatters}
                    </p>
                    <p className="mt-1 leading-relaxed text-ink-secondary">{q.whyItMatters}</p>
                    {q.rrpaExplanation ? (
                      <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-muted">
                        {q.rrpaExplanation}
                      </p>
                    ) : null}
                  </div>
                  <div className="md:col-span-3">
                    <p className="text-[12px] font-semibold text-ink-secondary">
                      {t.clarification.relatedReq}
                    </p>
                    {relatedReq ? (
                      <Link
                        to="/review"
                        onClick={() => setActiveRequirementId(relatedReq.id)}
                        className="mt-1 inline-flex items-start gap-1 text-olive hover:underline"
                      >
                        <Link2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>
                          <span className="tabular-nums font-medium">{relatedReq.id}</span>:{' '}
                          {relatedReq.title}
                        </span>
                      </Link>
                    ) : null}
                  </div>
                  <div className="md:col-span-3">
                    <p className="text-[12px] font-semibold text-ink-secondary">
                      {t.clarification.blockedDependents}
                    </p>
                    {q.affectedRequirementIds.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {q.affectedRequirementIds.map((depId) => (
                          <Link
                            key={depId}
                            to="/review"
                            onClick={() => setActiveRequirementId(depId)}
                            className="rounded-[5px] border border-border-strong bg-surface px-2 py-0.5 tabular-nums text-[11.5px] font-medium text-ink hover:bg-sage-soft"
                          >
                            {depId}
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-[12px] text-ink-muted">{t.clarification.noDependents}</p>
                    )}
                  </div>
                </div>

                {/* Suggested options quick-fill */}
                {q.suggestedOptions && q.suggestedOptions.length > 0 ? (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[12px] text-ink-muted">Quick options:</span>
                    {q.suggestedOptions.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => updateQuestionAnswer(q.id, opt)}
                        className="rounded-[6px] border border-border-strong bg-cream/60 px-2.5 py-1 text-[12px] font-medium text-ink hover:bg-sage-soft"
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                ) : null}

                {/* Answer input */}
                <div className="mt-4">
                  <label
                    htmlFor={`answer-${q.id}`}
                    className="block text-[12.5px] font-medium text-ink"
                  >
                    {t.clarification.answerLabel}
                  </label>
                  <textarea
                    id={`answer-${q.id}`}
                    rows={3}
                    value={currentAnswer}
                    onChange={(e) => updateQuestionAnswer(q.id, e.target.value)}
                    placeholder={t.clarification.answerPlaceholder}
                    className="mt-1.5 w-full rounded-[8px] border border-border-strong bg-surface p-3 text-[13.5px] leading-relaxed text-ink placeholder:text-ink-muted/75 focus:border-olive focus:outline-none focus:ring-2 focus:ring-olive/20"
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-3">
                  {!isSample ? (
                    <div className="min-w-0">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-ink">
                        <input
                          type="checkbox"
                          checked={Boolean(confirmChecks[checkKey(q.requirementId)])}
                          onChange={(e) =>
                            setConfirmChecks((prev) => ({
                              ...prev,
                              [checkKey(q.requirementId)]: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 accent-[#3D4B2D]"
                        />
                        <span>{t.clarification.confirmCheck}</span>
                      </label>
                      <p className="mt-0.5 pl-6 text-[11px] text-ink-muted">
                        {t.clarification.nonAuthDisclaimer}
                      </p>
                    </div>
                  ) : (
                    <span className="text-[12px] text-ink-muted">
                      {draft?.updatedAt
                        ? `Updated ${new Date(draft.updatedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : 'Not yet answered'}
                    </span>
                  )}

                  {isSample ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {currentStatus === 'accepted_sample' ? (
                        <button
                          type="button"
                          onClick={() =>
                            setQuestionResolutionStatus(
                              q.id,
                              currentAnswer.trim().length > 0 ? 'answered' : 'unanswered',
                            )
                          }
                          className="h-8 rounded-[7px] border border-border-strong bg-surface px-3 text-[12px] font-medium text-ink hover:bg-sage-soft"
                        >
                          Reopen question
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setQuestionResolutionStatus(q.id, 'accepted_sample')}
                          className="h-8 rounded-[7px] border border-confirmed-border bg-confirmed-bg px-3 text-[12px] font-medium text-confirmed-ink transition-colors hover:bg-sage"
                        >
                          Mark resolved (sample)
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      )}
      </div>
    </div>
  )
}

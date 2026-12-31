import { useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Loader2,
  RotateCcw,
  PlusCircle,
  Undo2,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { WorkspaceEmptyState } from '../components/WorkspaceEmptyState'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useWorkspace } from '../hooks/useWorkspace'
import { useI18n } from '../i18n/useI18n'
import type { RecommendationItem } from '../types/recommendations'

function RecommendationCard({
  item,
  onDecision,
  onUndo,
  onWithdraw,
  isUpdating,
}: {
  item: RecommendationItem
  onDecision: (id: string, state: 'accepted' | 'deferred' | 'rejected') => void
  onUndo: (id: string) => void
  onWithdraw: (reqId: string) => void
  isUpdating: boolean
}) {
  const { t } = useI18n()
  const [expanded, setExpanded] = useState(false)

  const stateBadge: Record<RecommendationItem['decisionState'], { label: string; cls: string }> = {
    pending: { label: 'Pending', cls: 'border-border bg-cream text-ink-secondary' },
    accepted: { label: 'Accepted (unapproved)', cls: 'border-unclear-border bg-unclear-bg text-unclear-ink' },
    deferred: { label: 'Deferred', cls: 'border-border-strong bg-sage-soft text-ink-secondary' },
    rejected: { label: 'Rejected', cls: 'border-missing-border bg-missing-bg text-missing-ink' },
    approved_for_scope: { label: t.recommend.approvedBadge, cls: 'border-confirmed-border bg-confirmed-bg text-confirmed-ink' },
    withdrawn: { label: 'Withdrawn', cls: 'border-border bg-cream text-ink-muted' },
  }

  const badge = stateBadge[item.decisionState]

  return (
    <article className="rounded-[12px] border border-border-strong bg-surface p-5 shadow-[var(--shadow-sheet)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-ink-muted">
            <span className="tabular-nums font-semibold text-olive">{item.id}</span>
            <span className={`rounded-[5px] border px-2 py-0.5 font-medium ${badge.cls}`}>
              {badge.label}
            </span>
            <span aria-hidden="true">·</span>
            <span>{item.origin === 'ai_recommendation' ? 'AI suggestion' : 'Rule-based fallback'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">w = {item.proposedWeight}/5</span>
          </div>
          <h2 className="mt-2 text-[16px] font-semibold leading-snug text-ink">{item.title}</h2>
        </div>

        <div className="shrink-0 rounded-[9px] border border-forest-line bg-forest px-3.5 py-2 text-right text-forest-ink">
          <span className="block font-mono-data text-[10.5px] text-brass-bright">ReRPA</span>
          <span className="editorial-title tabular-nums text-[22px] font-medium leading-tight text-forest-ink">
            {item.rerpa.displayScore.toFixed(1)}
          </span>
        </div>
      </div>

      <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-secondary">{item.description}</p>

      {/* Inline visible 5-factor ReRPA mini-bars so prioritization is instantly readable */}
      <div
        aria-label="ReRPA factor visual summary"
        className="mt-3.5 grid grid-cols-5 gap-3 rounded-[8px] border border-border bg-sage-tint/70 px-3.5 py-2.5"
      >
        {[
          { code: 'V', label: 'Value', val: item.rerpa.factors.value },
          { code: 'F', label: 'Fit', val: item.rerpa.factors.scopeRelevance },
          { code: 'R', label: 'Risk', val: item.rerpa.factors.riskReduction },
          { code: 'D', label: 'Deps', val: item.rerpa.factors.dependencyCompatibility },
          { code: '1−E', label: 'Ease', val: Math.max(0, 1 - item.rerpa.factors.effort) },
        ].map((f) => (
          <div key={f.code} className="min-w-0">
            <div className="flex items-baseline justify-between gap-2 text-[10.5px]">
              <span className="font-mono-data shrink-0 font-medium text-ink">{f.code}</span>
              <span className="font-mono-data hidden shrink-0 text-ink-muted sm:inline">
                {f.val.toFixed(2)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-border/80">
              <div
                className="bar-grow h-full rounded-full bg-olive"
                style={{ width: `${Math.round(Math.max(0, Math.min(1, f.val)) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3.5 grid gap-x-6 gap-y-2 border-l-2 border-border-strong pl-3.5 text-[12.5px] sm:grid-cols-2">
        <div>
          <span className="font-semibold text-ink">Why relevant: </span>
          <span className="text-ink-secondary">{item.rationale}</span>
        </div>
        <div>
          <span className="font-semibold text-ink">Benefit: </span>
          <span className="text-ink-secondary">{item.expectedBenefit}</span>
        </div>
        <div>
          <span className="font-semibold text-ink">Trade-offs: </span>
          <span className="text-ink-secondary">{item.potentialDisadvantages}</span>
        </div>
        <div className="flex flex-wrap gap-x-2 text-ink-secondary">
          <span>
            <strong className="text-ink">Complexity:</strong> {item.relativeComplexity}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-ink">Budget:</strong> {item.budgetImpact}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-ink">Timeline:</strong> {item.timelineImpact}
          </span>
        </div>
      </div>

      {item.relatedRequirementIds.length > 0 ? (
        <p className="mt-2 text-[11.5px] text-ink-muted">
          <strong className="text-ink-secondary">Context refs:</strong>{' '}
          {item.relatedRequirementIds.join(', ')} — {t.recommend.contextOnlyNote}
        </p>
      ) : null}

      {/* Progressive disclosure: ReRPA formula breakdown */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-olive hover:underline"
      >
        {expanded ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
        <span>{expanded ? 'Hide ReRPA breakdown' : 'Show ReRPA breakdown'}</span>
      </button>

      {expanded ? (
        <div className="mt-2 rounded-[8px] border border-border bg-cream/60 p-3 text-[12px] tabular-nums text-ink-secondary">
          <p className="font-medium text-ink">{item.rerpa.explanation}</p>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div><strong className="text-ink">V={item.rerpa.factors.value.toFixed(2)}</strong><span className="block text-[11px]">{item.rerpa.weightedValue.toFixed(1)} pts</span></div>
            <div><strong className="text-ink">F={item.rerpa.factors.scopeRelevance.toFixed(2)}</strong><span className="block text-[11px]">{item.rerpa.weightedRelevance.toFixed(1)} pts</span></div>
            <div><strong className="text-ink">R={item.rerpa.factors.riskReduction.toFixed(2)}</strong><span className="block text-[11px]">{item.rerpa.weightedRisk.toFixed(1)} pts</span></div>
            <div><strong className="text-ink">D={item.rerpa.factors.dependencyCompatibility.toFixed(2)}</strong><span className="block text-[11px]">{item.rerpa.weightedCompatibility.toFixed(1)} pts</span></div>
            <div><strong className="text-ink">E={item.rerpa.factors.effort.toFixed(2)}</strong><span className="block text-[11px]">{item.rerpa.weightedEffortBenefit.toFixed(1)} pts</span></div>
          </div>
          {item.proposedDependencies.length > 0 ? (
            <p className="mt-2 text-[11.5px]">
              Proposed dependency: {item.proposedDependencies.map((d) => `${d.sourceId} → ${item.id} (${d.label})`).join('; ')}
            </p>
          ) : null}
          <p className="mt-1 text-[11px] text-ink-muted">{item.uncertaintyNote}</p>
        </div>
      ) : null}

      {/* Decision controls */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/80 pt-3">
        {item.decisionState === 'approved_for_scope' ? (
          item.appliedRequirementId ? (
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => onWithdraw(item.appliedRequirementId!)}
              className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-missing-border bg-surface px-3 text-[12px] font-medium text-missing-ink hover:bg-missing-bg disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.recommend.withdrawBtn}</span>
            </button>
          ) : null
        ) : (
          <>
            <button
              type="button"
              onClick={() => onDecision(item.id, 'accepted')}
              aria-pressed={item.decisionState === 'accepted'}
              className={`inline-flex h-8 items-center gap-1 rounded-[7px] border px-3 text-[12px] font-medium transition-colors ${
                item.decisionState === 'accepted'
                  ? 'border-olive bg-olive text-surface'
                  : 'border-confirmed-border bg-confirmed-bg/60 text-confirmed-ink hover:bg-confirmed-bg'
              }`}
            >
              <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>{t.recommend.acceptBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => onDecision(item.id, 'deferred')}
              aria-pressed={item.decisionState === 'deferred'}
              className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-border-strong bg-surface px-3 text-[12px] font-medium text-ink-secondary hover:bg-sage-soft"
            >
              <Clock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.recommend.deferBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => onDecision(item.id, 'rejected')}
              aria-pressed={item.decisionState === 'rejected'}
              className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-missing-border bg-surface px-3 text-[12px] font-medium text-missing-ink hover:bg-missing-bg"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.recommend.rejectBtn}</span>
            </button>
            {item.decisionState !== 'pending' ? (
              <button
                type="button"
                onClick={() => onUndo(item.id)}
                className="inline-flex h-8 items-center gap-1 rounded-[7px] px-2.5 text-[12px] font-medium text-ink-muted hover:text-ink"
              >
                <Undo2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{t.recommend.undoBtn}</span>
              </button>
            ) : null}
          </>
        )}
      </div>
    </article>
  )
}

export function RecommendationsPage() {
  useDocumentTitle('Requirement recommendations')
  const { t } = useI18n()
  const {
    analysis,
    recommendations,
    recommendMeta,
    isGeneratingRecommendations,
    recommendError,
    scopePreview,
    isUpdatingScope,
    scopeError,
    runGenerateRecommendations,
    setRecommendationDecision,
    undoRecommendationDecision,
    runPreviewScope,
    runApplyScope,
    runWithdrawAddition,
  } = useWorkspace()

  const [explicitApproved, setExplicitApproved] = useState(false)
  const [clientAuthAsserted, setClientAuthAsserted] = useState(false)
  const [markConfirmedIds, setMarkConfirmedIds] = useState<string[]>([])

  if (!analysis) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
        <WorkspaceEmptyState
          title={t.recommend.emptyTitle}
          description={t.recommend.emptyBody}
          targetRouteAfterSample="/recommendations"
        />
      </div>
    )
  }

  const acceptedItems = recommendations.filter((r) => r.decisionState === 'accepted')

  const toggleMarkConfirmed = (id: string) => {
    setMarkConfirmedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  const handleApply = async () => {
    const ok = await runApplyScope({
      explicitApprovalConfirmed: explicitApproved,
      clientAuthorizationAsserted: clientAuthAsserted,
      markConfirmedIds,
    })
    if (ok) {
      setExplicitApproved(false)
      setClientAuthAsserted(false)
      setMarkConfirmedIds([])
    }
  }

  return (
    <div className="bg-cream">
      <div className="workspace-header-band">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-6 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div>
            <h1 className="editorial-title text-[clamp(1.75rem,2.6vw,2.25rem)] font-medium leading-[1.16] tracking-[-0.02em] text-ink">
              {t.recommend.title}
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14px] text-ink-secondary">{t.recommend.subtitle}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isGeneratingRecommendations}
              onClick={() => void runGenerateRecommendations()}
              className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-olive px-4 text-[13.5px] font-medium text-surface hover:bg-olive-hover disabled:opacity-60"
            >
              {isGeneratingRecommendations ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <PlusCircle className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
              )}
              <span>{isGeneratingRecommendations ? t.recommend.generatingBtn : t.recommend.generateBtn}</span>
            </button>
            <Link
              to="/brief"
              className="inline-flex h-10 items-center gap-1.5 rounded-[8px] border border-border-strong bg-surface px-3.5 text-[13px] font-medium text-ink hover:bg-sage-soft"
            >
              <span>{t.nav.brief}</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">

      {/* Status & PRS invariance bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-surface px-4 py-3 text-[13px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            <strong className="text-ink">{analysis.projectRequest.projectName}</strong>
            <span className="ml-2 text-ink-muted">({analysis.projectRequest.projectDomain.replaceAll('_', ' ')})</span>
          </span>
          <span className="tabular-nums font-medium text-olive">
            Current PRS: {analysis.readiness.score !== null ? `${analysis.readiness.score}%` : 'Unavailable'}
          </span>
        </div>
        <span className="text-[12px] text-ink-muted">{t.recommend.unchangedPrsNote}</span>
      </div>

      {recommendMeta ? (
        <div
          role="note"
          className={`mb-5 rounded-[8px] border px-4 py-2.5 text-[12.5px] ${
            recommendMeta.isFallback
              ? 'border-unclear-border bg-unclear-bg text-unclear-ink'
              : 'border-confirmed-border bg-confirmed-bg text-confirmed-ink'
          }`}
        >
          <strong>
            {recommendMeta.isFallback ? 'Limited rule-based fallback' : `${recommendMeta.provider} (${recommendMeta.modelUsed ?? ''})`}
          </strong>{' '}
          · {recommendMeta.validatedCount ?? recommendations.length} validated · {recommendMeta.filteredOutCount ?? 0} filtered out · {recommendMeta.processingDurationMs} ms
          {recommendMeta.notice ? ` — ${recommendMeta.notice}` : ''}
        </div>
      ) : null}

      {recommendError ? (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-[8px] border border-missing-border bg-missing-bg px-4 py-3 text-[13px] text-missing-ink"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{recommendError}</span>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Ranked recommendation cards */}
        <section className="min-w-0 space-y-4 lg:col-span-8" aria-label="Ranked recommendations">
          {recommendations.length === 0 ? (
            <div className="rounded-[12px] border border-border bg-surface p-8 text-center">
              <p className="text-[14.5px] font-medium text-ink">
                {recommendMeta
                  ? t.recommend.noResults
                  : 'Click “Generate recommendations” to inspect context-aware optional additions.'}
              </p>
              <p className="mt-1.5 text-[12.5px] text-ink-muted">
                Generation runs only when you request it so provider quotas are preserved.
              </p>
            </div>
          ) : (
            recommendations.map((item) => (
              <RecommendationCard
                key={item.id}
                item={item}
                onDecision={setRecommendationDecision}
                onUndo={undoRecommendationDecision}
                onWithdraw={(rid) => void runWithdrawAddition(rid)}
                isUpdating={isUpdatingScope}
              />
            ))
          )}
        </section>

        {/* Proposed Scope Additions & Explicit Approval Rail */}
        <aside className="space-y-4 lg:col-span-4">
          <section className="overflow-hidden rounded-[12px] border border-border-strong bg-surface shadow-[var(--shadow-folio)]">
            <div className="forest-band bg-forest px-5 py-4 text-forest-ink">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-semibold text-forest-ink">
                  {t.recommend.proposedHeading} ({acceptedItems.length})
                </h2>
                <span className="font-mono-data rounded-[5px] border border-forest-line bg-forest-elevated px-2 py-0.5 text-[11px] text-brass-bright">
                  Approval rail
                </span>
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-forest-muted">
                {t.recommend.unchangedPrsNote}
              </p>
            </div>
            <div className="p-5">

            {acceptedItems.length === 0 ? (
              <p className="mt-4 rounded-[8px] border border-dashed border-border bg-cream/50 p-3 text-[12.5px] text-ink-muted">
                Accept one or more recommendations to preview scope and PRS impact before approving.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                <ul className="space-y-2">
                  {acceptedItems.map((it) => (
                    <li key={it.id} className="rounded-[8px] border border-border bg-cream/45 p-2.5 text-[12.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-ink">{it.title}</span>
                        <span className="tabular-nums text-[11px] text-ink-muted">w={it.proposedWeight}</span>
                      </div>
                      <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[11.5px] text-ink-secondary">
                        <input
                          type="checkbox"
                          checked={markConfirmedIds.includes(it.id)}
                          onChange={() => toggleMarkConfirmed(it.id)}
                          className="h-3.5 w-3.5 accent-[#3D4B2D]"
                        />
                        <span>Mark details sufficiently confirmed</span>
                      </label>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  disabled={isUpdatingScope}
                  onClick={() => void runPreviewScope(markConfirmedIds)}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] border border-border-strong bg-surface px-3 text-[13px] font-medium text-ink hover:bg-sage-soft disabled:opacity-55"
                >
                  <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t.recommend.previewBtn}</span>
                </button>

                {scopePreview ? (
                  <div className="rounded-[8px] border border-border bg-sage-soft/55 p-3 text-[12.5px]">
                    <p className="font-semibold text-ink tabular-nums">
                      PRS: {scopePreview.currentPrs ?? 'N/A'}% → {scopePreview.projectedPrs ?? 'N/A'}%
                      {scopePreview.prsDelta !== null
                        ? ` (${scopePreview.prsDelta >= 0 ? '+' : ''}${scopePreview.prsDelta.toFixed(1)} pts)`
                        : ''}
                    </p>
                    <p className="mt-1 tabular-nums text-ink-secondary">
                      Total weight: {scopePreview.currentTotalWeight} → {scopePreview.projectedTotalWeight} · Confirmed: {scopePreview.currentConfirmedWeight} → {scopePreview.projectedConfirmedWeight}
                    </p>
                    <p className="mt-1 text-[11.5px] text-ink-muted">
                      Budget: {scopePreview.budgetImpactSummary} · Timeline: {scopePreview.timelineImpactSummary} · +{scopePreview.addedDependenciesCount} dep(s) · +{scopePreview.additionalQuestionCount} question(s)
                    </p>
                    <p className="mt-1.5 text-[11.5px] text-ink-secondary">{scopePreview.explanation}</p>
                  </div>
                ) : null}

                {scopeError ? (
                  <p role="alert" className="text-[12px] text-missing-ink">
                    {scopeError}
                  </p>
                ) : null}

                <div className="space-y-2 border-t border-border pt-3">
                  <label className="flex cursor-pointer items-start gap-2 text-[12.5px] text-ink">
                    <input
                      type="checkbox"
                      id="recommend-explicit-approve"
                      checked={explicitApproved}
                      onChange={(e) => setExplicitApproved(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#3D4B2D]"
                    />
                    <span>{t.recommend.approvalCheckbox}</span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2 text-[12px] text-ink-secondary">
                    <input
                      type="checkbox"
                      checked={clientAuthAsserted}
                      onChange={(e) => setClientAuthAsserted(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#3D4B2D]"
                    />
                    <span>{t.recommend.clientAuthCheckbox}</span>
                  </label>
                  <p className="text-[11px] text-ink-muted">{t.recommend.approvalDisclaimer}</p>

                  <button
                    type="button"
                    disabled={!explicitApproved || isUpdatingScope}
                    onClick={() => void handleApply()}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] bg-olive px-4 text-[13.5px] font-medium text-surface hover:bg-olive-hover disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {isUpdatingScope ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                    <span>{t.recommend.applyBtn}</span>
                  </button>
                </div>
              </div>
            )}
            </div>
          </section>
        </aside>
      </div>
      </div>
    </div>
  )
}

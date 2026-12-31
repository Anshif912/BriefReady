import { useMemo, useRef, useState } from 'react'
import { CheckCircle2, Edit3, Languages, Loader2, Printer, RotateCcw } from 'lucide-react'
import { CopyButton } from '../components/CopyButton'
import { ModeBanner } from '../components/ModeBanner'
import { StatusBadge } from '../components/StatusBadge'
import { WorkspaceEmptyState } from '../components/WorkspaceEmptyState'
import { useWorkspace } from '../hooks/useWorkspace'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useI18n } from '../i18n/useI18n'
import { OUTPUT_LANGUAGE_OPTIONS, type OutputLanguage } from '../i18n/types'
import { getAnalysisService } from '../services/analysisService'
import type { BriefListItem, TranslateResponsePayload } from '../types/briefready'
import { formatProjectBriefForCopy } from '../utils/briefFormatters'
import { formatSecondsDecimal } from '../types/voicetrace'

const NON_LATIN_SCRIPT_RE = /[\u0900-\u097F\u0B80-\u0BFF]/

function ProvenanceTag({
  isConfirmed,
  isClarified,
  isUserEdited,
  isApprovedAddition,
  derivedNote,
}: {
  isConfirmed: boolean
  isClarified?: boolean
  isUserEdited: boolean
  isApprovedAddition?: boolean
  derivedNote?: string | null
}) {
  const { t } = useI18n()
  if (isApprovedAddition) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[5px] border border-olive/35 bg-sage-soft px-2 py-0.5 text-[11px] font-medium text-olive whitespace-nowrap">
        <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        {t.recommend.approvedBadge}
      </span>
    )
  }
  if (isUserEdited) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[5px] border border-border-strong bg-sage-soft px-2 py-0.5 text-[11px] font-medium text-olive whitespace-nowrap">
        <Edit3 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        {t.brief.userEdited}
      </span>
    )
  }

  if (derivedNote) {
    return (
      <span className="inline-flex items-center rounded-[5px] border border-unclear-border bg-unclear-bg px-2 py-0.5 text-[11px] font-medium text-unclear-ink whitespace-nowrap">
        {t.brief.calculatedInferred}
      </span>
    )
  }

  if (isClarified) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[5px] border border-confirmed-border bg-sage-soft px-2 py-0.5 text-[11px] font-medium text-confirmed-ink whitespace-nowrap">
        <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        {t.brief.clientClarified}
      </span>
    )
  }

  if (isConfirmed) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[5px] border border-confirmed-border bg-confirmed-bg px-2 py-0.5 text-[11px] font-medium text-confirmed-ink whitespace-nowrap">
        <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        {t.brief.confirmedSource}
      </span>
    )
  }

  return (
    <span className="inline-flex items-center rounded-[5px] border border-unclear-border bg-unclear-bg px-2 py-0.5 text-[11px] font-medium text-unclear-ink whitespace-nowrap">
      {t.brief.toBeConfirmed}
    </span>
  )
}

function BriefSectionList({
  title,
  items,
  emptyLabel,
}: {
  title: string
  items: BriefListItem[]
  emptyLabel: string
}) {
  return (
    <section className="border-t border-border py-6">
      <h2 className="editorial-title break-after-avoid text-[21px] font-medium text-ink">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-2.5 text-[14px] text-unclear-ink">{emptyLabel}</p>
      ) : (
        <ul className="mt-2 divide-y divide-border/75">
          {items.map((item) => (
            <li
              key={item.id}
              className="print-avoid-break py-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-[14px] font-semibold text-ink">{item.label}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {item.sourceRequirementIds.length > 0 ? (
                    <span className="tabular-nums text-[11.5px] text-ink-muted">
                      {item.sourceRequirementIds.join(', ')}
                    </span>
                  ) : null}
                  <ProvenanceTag
                    isConfirmed={item.isConfirmed}
                    isClarified={item.isClarified}
                    isUserEdited={item.isUserEdited}
                    isApprovedAddition={item.sourceRequirementIds.some((id) => id.startsWith('R-ADD-'))}
                  />
                </div>
              </div>
              <p className="mt-1 text-[13.5px] leading-relaxed text-ink-secondary">
                {item.detail}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function BriefPage() {
  useDocumentTitle('Final project brief')
  const { t, outputLang, setOutputLang } = useI18n()
  const {
    analysis,
    answers,
    briefEdits,
    checklistState,
    recommendations,
    updateBriefEdit,
    resetBriefField,
    toggleChecklistItem,
  } = useWorkspace()

  const translationCacheRef = useRef<Map<string, TranslateResponsePayload>>(new Map())
  const [activeTranslation, setActiveTranslation] = useState<TranslateResponsePayload | null>(null)
  const [isTranslating, setIsTranslating] = useState(false)
  const [includeAppendixOverride, setIncludeAppendixOverride] = useState<boolean | null>(null)

  const hasNonLatinInput = useMemo(
    () => Boolean(analysis && NON_LATIN_SCRIPT_RE.test(analysis.projectRequest.rawText)),
    [analysis],
  )
  const includeOriginalAppendix = includeAppendixOverride ?? hasNonLatinInput

  if (!analysis) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
        <WorkspaceEmptyState
          title={t.brief.emptyTitle}
          description={t.brief.emptyBody}
          targetRouteAfterSample="/brief"
        />
      </div>
    )
  }

  const { brief, questions } = analysis

  const reqTranslationMap = new Map(
    (activeTranslation?.requirements ?? []).map((r) => [r.id, r]),
  )
  const qTranslationMap = new Map(
    (activeTranslation?.questions ?? []).map((q) => [q.id, q]),
  )
  const exclTranslationMap = new Map(
    (activeTranslation?.excludedItems ?? []).map((e) => [e.id, e]),
  )

  const mapTranslatedItems = (items: BriefListItem[]): BriefListItem[] => {
    if (!activeTranslation) return items
    return items.map((item) => {
      const tr = item.sourceRequirementIds
        .map((id) => reqTranslationMap.get(id))
        .find(Boolean)
      if (!tr) return item
      if (!item.isConfirmed && !item.isClarified) {
        // Keep localized uncertainty prefix deterministically so translation never implies commitment
        return {
          ...item,
          label: tr.title,
          detail: `${t.brief.toBeConfirmed} (${tr.description})`,
        }
      }
      return {
        ...item,
        label: tr.title,
        detail: item.isConfirmed && !item.isClarified ? tr.description : item.detail,
      }
    })
  }

  const handleTranslateBrief = async () => {
    const cacheKey = `${analysis.analysisId}:${outputLang}:${analysis.readiness.score ?? 'na'}:${brief.projectTitle}`
    const cached = translationCacheRef.current.get(cacheKey)
    if (cached) {
      setActiveTranslation(cached)
      return
    }
    setIsTranslating(true)
    try {
      const payload = {
        targetLanguage: outputLang,
        projectTitle: briefEdits.projectTitle ?? brief.projectTitle,
        overview: briefEdits.overview ?? brief.overview.value,
        timeline: briefEdits.timeline ?? brief.timeline.value,
        requirements: analysis.requirements.slice(0, 45).map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          explanation: r.explanation,
        })),
        questions: analysis.questions.slice(0, 35).map((q) => ({
          id: q.id,
          question: q.question,
          whyItMatters: q.whyItMatters,
        })),
        excludedItems: (brief.excludedScope ?? []).slice(0, 20).map((e) => ({
          id: e.id,
          label: e.label,
          detail: e.detail,
        })),
      }
      const res = await getAnalysisService().translateBrief(payload)
      if (!res.isFallback) {
        translationCacheRef.current.set(cacheKey, res)
      }
      setActiveTranslation(res)
    } finally {
      setIsTranslating(false)
    }
  }

  const currentTitle = briefEdits.projectTitle ?? activeTranslation?.projectTitle ?? brief.projectTitle
  const currentOverview = briefEdits.overview ?? activeTranslation?.overview ?? brief.overview.value
  const currentTimeline = briefEdits.timeline ?? activeTranslation?.timeline ?? brief.timeline.value

  const titleEdited = briefEdits.projectTitle !== undefined && briefEdits.projectTitle !== brief.projectTitle
  const overviewEdited = briefEdits.overview !== undefined && briefEdits.overview !== brief.overview.defaultValue
  const timelineEdited = briefEdits.timeline !== undefined && briefEdits.timeline !== brief.timeline.defaultValue

  const remainingQuestions = questions.filter((q) => {
    const draftText = answers[q.id]?.text ?? q.clientAnswer
    const status = answers[q.id]?.status ?? q.resolutionStatus
    return status !== 'accepted_sample' && draftText.trim().length === 0
  })

  const fullBriefText = formatProjectBriefForCopy(analysis, {
    projectTitle: currentTitle,
    overview: currentOverview,
    timeline: currentTimeline,
    checklistState,
    answers,
  })

  const completedChecklistCount = brief.deliverablesChecklist.filter(
    (item) => checklistState[item.id] ?? item.completed,
  ).length

  const unapprovedSuggestions = recommendations.filter(
    (r) => r.decisionState === 'pending' || r.decisionState === 'accepted' || r.decisionState === 'deferred',
  )

  return (
    <div className="bg-desk print:bg-white">
      <div className="no-print workspace-header-band">
        <div className="mx-auto flex max-w-[1040px] flex-col gap-4 px-4 py-6 sm:flex-row sm:items-end sm:justify-between sm:px-6 lg:px-8">
          <div>
            <h1 className="editorial-title text-[clamp(1.75rem,2.6vw,2.25rem)] font-medium leading-[1.16] tracking-[-0.02em] text-ink">
              {t.brief.title}
            </h1>
            <p className="mt-1.5 text-[14px] text-ink-secondary">
              {t.brief.subtitle}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <CopyButton text={fullBriefText} label={t.brief.copyBrief} size="md" />
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-olive px-4 text-[13px] font-medium text-surface transition-[background-color,transform] duration-150 hover:bg-olive-hover active:scale-[0.98]"
            >
              <Printer className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.brief.printPdf}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1040px] px-4 py-7 print:max-w-none print:p-0 sm:px-6 lg:px-8 lg:py-9">

      {/* Brief Output Language & Original Appendix Controls */}
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-surface px-4 py-3 text-[13px]">
        <div className="flex flex-wrap items-center gap-2.5">
          <Languages className="h-4 w-4 text-olive" strokeWidth={1.75} aria-hidden="true" />
          <label htmlFor="brief-output-lang" className="font-medium text-ink">
            {t.brief.outputLangLabel}
          </label>
          <select
            id="brief-output-lang"
            value={outputLang}
            onChange={(e) => {
              setOutputLang(e.target.value as OutputLanguage)
              setActiveTranslation(null)
            }}
            className="h-8 rounded-[7px] border border-border-strong bg-cream px-2.5 text-[12.5px] font-medium text-ink focus:border-olive"
          >
            {OUTPUT_LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleTranslateBrief}
            disabled={isTranslating}
            className="inline-flex h-8 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3 text-[12.5px] font-medium text-ink hover:bg-sage-soft disabled:opacity-60"
          >
            {isTranslating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            ) : null}
            <span>{isTranslating ? t.brief.translatingBtn : t.brief.translateBtn}</span>
          </button>
          {activeTranslation ? (
            <button
              type="button"
              onClick={() => setActiveTranslation(null)}
              className="h-8 rounded-[7px] px-2.5 text-[12.5px] font-medium text-olive hover:underline"
            >
              {t.brief.originalEnglishBtn}
            </button>
          ) : null}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-ink-secondary">
          <input
            type="checkbox"
            checked={includeOriginalAppendix}
            onChange={(e) => setIncludeAppendixOverride(e.target.checked)}
            className="h-3.5 w-3.5 accent-[#3D4B2D]"
          />
          <span>{t.brief.includeAppendixLabel}</span>
        </label>
      </div>

      {activeTranslation?.notice ? (
        <div
          role="status"
          className={`no-print mb-4 rounded-[8px] border px-4 py-2.5 text-[12.5px] ${
            activeTranslation.isFallback
              ? 'border-unclear-border bg-unclear-bg text-unclear-ink'
              : 'border-confirmed-border bg-confirmed-bg text-confirmed-ink'
          }`}
        >
          <strong>{t.brief.translationNoticePrefix}</strong> {activeTranslation.notice}
        </div>
      ) : null}

      <div className="no-print mb-5">
        <ModeBanner
          mode={analysis.mode}
          provider={analysis.provider}
          metadata={analysis.metadata}
          degradedMessage={analysis.degradedReason}
          compact
        />
      </div>

      {/* Document folio floating on darker linen desk with top olive binding rule */}
      <article className="print-sheet overflow-hidden rounded-[12px] border border-border-strong bg-paper shadow-[var(--shadow-folio)]">
        <div className="print-sheet-binding h-[3px] w-full bg-olive" aria-hidden="true" />
        <div className="p-6 print:p-0 sm:p-10">
        {/* Document header */}
        <header className="border-b border-border pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-muted">
            <span>{t.brief.folioHeader}</span>
            <span>
              {analysis.mode === 'sample'
                ? t.status.modeSample
                : analysis.mode === 'rule_based'
                  ? t.status.modeRule
                  : t.status.modeAi}
            </span>
          </div>

          <div className="mt-4">
            <label htmlFor="brief-title-input" className="no-print mb-1 block text-[12px] font-medium text-ink-muted">
              {t.brief.docTitleLabel}
            </label>
            <textarea
              id="brief-title-input"
              rows={2}
              value={currentTitle}
              onChange={(e) => updateBriefEdit('projectTitle', e.target.value)}
              className="editorial-title print:hidden w-full resize-none rounded-[6px] border border-transparent bg-transparent py-1.5 text-[clamp(1.5rem,2.6vw,2.15rem)] font-medium leading-[1.32] text-ink [field-sizing:content] hover:border-border focus:border-olive focus:bg-cream/40 focus:px-2 focus:outline-none"
            />
            <h1 className="editorial-title hidden print:block text-[26px] font-medium leading-[1.42] text-ink">
              {currentTitle}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <ProvenanceTag isConfirmed={!titleEdited} isUserEdited={titleEdited} />
              {titleEdited ? (
                <button
                  type="button"
                  onClick={() => resetBriefField('projectTitle')}
                  className="no-print inline-flex items-center gap-1 text-[12px] text-ink-muted hover:text-ink"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  Revert to source title
                </button>
              ) : null}
            </div>
          </div>
        </header>

        {/* Editable Project Overview */}
        <section className="print-avoid-break py-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="editorial-title text-[21px] font-medium text-ink">{t.brief.overviewHeading}</h2>
            <div className="flex items-center gap-2">
              <span className="tabular-nums text-[11.5px] text-ink-muted">
                {brief.overview.sourceRequirementIds.join(', ')}
              </span>
              <ProvenanceTag
                isConfirmed={brief.overview.isConfirmed}
                isUserEdited={overviewEdited}
                derivedNote={brief.overview.provenanceNote}
              />
            </div>
          </div>
          <label htmlFor="brief-overview-input" className="sr-only">
            Project overview
          </label>
          <textarea
            id="brief-overview-input"
            rows={4}
            value={currentOverview}
            onChange={(e) => updateBriefEdit('overview', e.target.value)}
            className="mt-3 w-full rounded-[8px] border border-border bg-cream/35 p-3.5 text-[14.5px] leading-[1.65] text-ink focus:border-olive focus:bg-surface focus:outline-none focus:ring-2 focus:ring-olive/20"
          />
          {!overviewEdited && brief.overview.provenanceNote ? (
            <p className="mt-1.5 text-[12px] text-unclear-ink">
              {brief.overview.provenanceNote}
            </p>
          ) : null}
          {overviewEdited ? (
            <div className="no-print mt-1.5 flex items-center justify-between text-[12px] text-ink-muted">
              <span>Edited manually — distinct from original extracted summary.</span>
              <button
                type="button"
                onClick={() => resetBriefField('overview')}
                className="inline-flex items-center gap-1 font-medium text-olive hover:underline"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                {t.brief.resetToSource}
              </button>
            </div>
          ) : null}
        </section>

        {/* Concise objectives summary — avoids duplicating full Confirmed Scope cards */}
        {brief.objectives && brief.objectives.length > 0 ? (
          <section className="print-avoid-break border-t border-border py-5">
            <h2 className="editorial-title text-[21px] font-medium text-ink">
              {t.brief.objectivesHeading}
            </h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-ink-secondary">
              {brief.objectives.map((obj) => {
                const trObj = obj.sourceRequirementIds
                  .map((id) => reqTranslationMap.get(id))
                  .find(Boolean)
                return (
                <li key={obj.id}>
                  <span className="font-medium text-ink">{trObj?.title ?? obj.label}</span>
                  {obj.sourceRequirementIds.length > 0 ? (
                    <span className="ml-2 tabular-nums text-[11.5px] text-ink-muted">
                      ({obj.sourceRequirementIds.join(', ')})
                    </span>
                  ) : null}
                </li>
                )
              })}
            </ul>
          </section>
        ) : null}
        <BriefSectionList title={t.brief.confirmedScope} items={mapTranslatedItems(brief.confirmedScope)} emptyLabel={t.brief.toBeConfirmed} />
        <BriefSectionList title={t.brief.deliverables} items={mapTranslatedItems(brief.deliverables)} emptyLabel={t.brief.toBeConfirmed} />
        <BriefSectionList title={t.brief.functionalReqs} items={mapTranslatedItems(brief.functionalRequirements)} emptyLabel={t.brief.toBeConfirmed} />
        <BriefSectionList title={t.brief.constraints} items={mapTranslatedItems(brief.constraints)} emptyLabel={t.brief.toBeConfirmed} />

        {/* Editable Timeline */}
        <section className="print-avoid-break border-t border-border py-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="editorial-title text-[21px] font-medium text-ink">{t.brief.timeline}</h2>
            <div className="flex items-center gap-2">
              <span className="tabular-nums text-[11.5px] text-ink-muted">
                {brief.timeline.sourceRequirementIds.join(', ')}
              </span>
              <ProvenanceTag
                isConfirmed={brief.timeline.isConfirmed}
                isUserEdited={timelineEdited}
              />
            </div>
          </div>
          <label htmlFor="brief-timeline-input" className="sr-only">
            Timeline
          </label>
          <input
            id="brief-timeline-input"
            type="text"
            value={currentTimeline}
            onChange={(e) => updateBriefEdit('timeline', e.target.value)}
            className="mt-3 h-10 w-full rounded-[8px] border border-border bg-cream/35 px-3.5 text-[14.5px] text-ink focus:border-olive focus:bg-surface focus:outline-none focus:ring-2 focus:ring-olive/20"
          />
          {timelineEdited ? (
            <div className="no-print mt-1.5 flex items-center justify-between text-[12px] text-ink-muted">
              <span>Edited manually — confirm date in writing with client before committing.</span>
              <button
                type="button"
                onClick={() => resetBriefField('timeline')}
                className="inline-flex items-center gap-1 font-medium text-olive hover:underline"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                Reset
              </button>
            </div>
          ) : !brief.timeline.isConfirmed ? (
            <p className="mt-1.5 text-[12.5px] text-ink-muted">
              {analysis.mode === 'sample'
                ? 'Source request cited “ASAP” and “in a few weeks” without a fixed calendar date.'
                : 'No confirmed calendar date was verified in the source request. Confirm in writing before committing.'}
            </p>
          ) : null}
        </section>

        <BriefSectionList title={t.brief.responsibilities} items={mapTranslatedItems(brief.responsibilities)} emptyLabel={t.brief.toBeConfirmed} />
        <BriefSectionList title={t.brief.unresolvedDetails} items={mapTranslatedItems(brief.unresolvedDetails)} emptyLabel={t.brief.toBeConfirmed} />

        {/* Explicitly excluded & future-phase items (preserved across recalculations, outside PRS) */}
        {brief.excludedScope && brief.excludedScope.length > 0 ? (
          <section className="border-t border-border py-6">
            <h2 className="editorial-title break-after-avoid text-[21px] font-medium text-ink">
              {t.brief.excludedHeading}
            </h2>
            <p className="mt-1 text-[12.5px] text-ink-muted">
              {t.brief.excludedNote}
            </p>
            <ul className="mt-2 divide-y divide-border/75 border-l-2 border-dashed border-border-strong pl-4">
              {brief.excludedScope.map((item) => {
                const trExcl = exclTranslationMap.get(item.id)
                return (
                <li
                  key={item.id}
                  className="print-avoid-break py-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-[14px] font-semibold text-ink">{trExcl?.label ?? item.label}</p>
                    <div className="flex items-center gap-1.5">
                      {item.sourceRequirementIds.length > 0 ? (
                        <span className="tabular-nums text-[11.5px] text-ink-muted">
                          {item.sourceRequirementIds.join(', ')}
                        </span>
                      ) : null}
                      <span className="rounded-[5px] border border-border-strong bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-secondary whitespace-nowrap">
                        {t.brief.excludedBadge}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-ink-secondary">
                    {trExcl?.detail ?? item.detail}
                  </p>
                </li>
                )
              })}
            </ul>
          </section>
        ) : null}

        {/* Deliverables Checklist */}
        <section className="border-t border-border py-6 print:py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="editorial-title break-after-avoid text-[21px] font-medium text-ink">
              {t.brief.checklistHeading}
            </h2>
            <span className="tabular-nums text-[12.5px] text-ink-muted">
              {completedChecklistCount} of {brief.deliverablesChecklist.length} checked
            </span>
          </div>

          <ul className="mt-4 divide-y divide-border rounded-[10px] border border-border bg-surface">
            {brief.deliverablesChecklist.map((item) => {
              const checked = checklistState[item.id] ?? item.completed
              const trItem = reqTranslationMap.get(item.requirementId)
              return (
                <li key={item.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <label className="flex min-w-0 cursor-pointer items-start gap-3 text-[13.5px] text-ink">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleChecklistItem(item.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#3D4B2D]"
                    />
                    <span className={checked ? 'line-through text-ink-muted' : 'text-ink'}>
                      {trItem?.title ?? item.label}
                      <span className="ml-2 tabular-nums text-[11.5px] text-ink-muted">
                        ({item.requirementId})
                      </span>
                    </span>
                  </label>
                  <StatusBadge status={item.status} compact />
                </li>
              )
            })}
          </ul>
        </section>

        {/* Remaining clarification questions */}
        <section className="border-t border-border pt-6 print:pt-4">
          <h2 className="editorial-title break-after-avoid text-[21px] font-medium text-ink">
            {t.brief.remainingQuestionsHeading}
          </h2>
          {remainingQuestions.length === 0 ? (
            <p className="mt-2.5 text-[14px] text-confirmed-ink">
              {t.clarification.noRemaining}
            </p>
          ) : (
            <ol className="mt-2 divide-y divide-border/75">
              {remainingQuestions.map((q) => (
                <li
                  key={q.id}
                  className="print-avoid-break py-3 text-[13.5px]"
                >
                  <span className="tabular-nums font-semibold text-olive">{q.id}</span>
                  <span className="mx-2 text-ink-muted">·</span>
                  <span className="text-ink">{qTranslationMap.get(q.id)?.question ?? q.question}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Optional Suggested Additions — strictly outside approved scope */}
        {unapprovedSuggestions.length > 0 ? (
          <section className="border-t border-border py-6">
            <h2 className="editorial-title break-after-avoid text-[21px] font-medium text-ink">
              {t.recommend.pdfSuggestedHeading}
            </h2>
            <p className="mt-1 text-[12.5px] text-ink-muted">
              {t.recommend.unchangedPrsNote}
            </p>
            <ul className="mt-2 divide-y divide-border/75 border-l-2 border-dashed border-border-strong pl-4">
              {unapprovedSuggestions.map((rec) => (
                <li
                  key={rec.id}
                  className="print-avoid-break py-3 text-[13px]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{rec.title}</span>
                    <span className="rounded-[5px] border border-border bg-surface px-2 py-0.5 text-[11px] text-ink-muted">
                      {rec.decisionState === 'accepted' ? 'Accepted (unapproved)' : rec.decisionState} · ReRPA {rec.rerpa.displayScore.toFixed(1)}
                    </span>
                  </div>
                  <p className="mt-1 text-ink-secondary">{rec.description}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* VoiceTrace source provenance (never embeds raw audio inside PDF) */}
        {analysis.voiceSource ? (
          <section className="print-avoid-break border-t border-border py-6">
            <h2 className="editorial-title text-[21px] font-medium text-ink">
              {t.voice.pdfProvenanceHeading}
            </h2>
            <div className="mt-2.5 space-y-1.5 rounded-[8px] border border-border bg-cream/40 p-4 text-[13px] text-ink-secondary">
              <p>
                <strong className="text-ink">Input source:</strong> Reviewed English voice transcript
                ({analysis.voiceSource.provider} · {analysis.voiceSource.model}
                {analysis.voiceSource.audioDurationSeconds
                  ? ` · ${formatSecondsDecimal(analysis.voiceSource.audioDurationSeconds)}`
                  : ''}
                )
              </p>
              <p>
                <strong className="text-ink">Transcript status:</strong>{' '}
                {analysis.voiceSource.wasEditedByReviewer
                  ? 'Reviewer-edited revision (substantively edited quotes are flagged rather than auto-aligned)'
                  : 'Exact unedited machine transcript (locally approved — not authenticated client sign-off)'}
              </p>
              <p className="text-[12px] text-ink-muted">{t.voice.pdfNoAudioEmbedded}</p>
              {analysis.requirements.some((r) => (r.audioEvidence ?? []).length > 0) ? (
                <ul className="mt-2 space-y-1 border-t border-border pt-2 text-[12px]">
                  {analysis.requirements
                    .flatMap((r) => (r.audioEvidence ?? []).map((ae) => ({ r, ae })))
                    .map(({ r, ae }) => (
                      <li key={`${ae.requirementId}-${ae.evidenceId}`} className="tabular-nums">
                        <strong className="text-ink">{r.id}</strong>:{' '}
                        {ae.ranges.length > 0
                          ? ae.ranges
                              .map(
                                (rng) =>
                                  `${formatSecondsDecimal(rng.startSeconds)}–${formatSecondsDecimal(rng.endSeconds)}`,
                              )
                              .join(', ')
                          : ae.alignmentStatus.replaceAll('_', ' ')}
                      </li>
                    ))}
                </ul>
              ) : null}
            </div>
          </section>
        ) : null}

        {/* Verbatim original client request appendix (default ON for Hindi/Tamil/mixed requests) */}
        {includeOriginalAppendix ? (
          <section className="border-t border-border pt-6 print:pt-4">
            <h2 className="editorial-title break-after-avoid text-[21px] font-medium text-ink">
              {t.brief.originalAppendixHeading}
            </h2>
            <p className="mt-2 whitespace-pre-wrap break-words rounded-[8px] border border-border bg-cream/40 p-4 text-[13.5px] leading-[1.78] text-ink">
              {analysis.projectRequest.rawText}
            </p>
          </section>
        ) : null}
        </div>
      </article>
      </div>
    </div>
  )
}

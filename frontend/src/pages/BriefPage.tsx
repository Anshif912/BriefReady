import { CheckCircle2, Edit3, Printer, RotateCcw } from 'lucide-react'
import { CopyButton } from '../components/CopyButton'
import { ModeBanner } from '../components/ModeBanner'
import { StatusBadge } from '../components/StatusBadge'
import { WorkspaceEmptyState } from '../components/WorkspaceEmptyState'
import { useWorkspace } from '../hooks/useWorkspace'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import type { BriefListItem } from '../types/briefready'
import { formatProjectBriefForCopy } from '../utils/briefFormatters'

function ProvenanceTag({
  isConfirmed,
  isClarified,
  isUserEdited,
  derivedNote,
}: {
  isConfirmed: boolean
  isClarified?: boolean
  isUserEdited: boolean
  derivedNote?: string | null
}) {
  if (isUserEdited) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[5px] border border-border-strong bg-sage-soft px-2 py-0.5 text-[11px] font-medium text-olive whitespace-nowrap">
        <Edit3 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        User edited
      </span>
    )
  }

  if (derivedNote) {
    return (
      <span className="inline-flex items-center rounded-[5px] border border-unclear-border bg-unclear-bg px-2 py-0.5 text-[11px] font-medium text-unclear-ink whitespace-nowrap">
        Calculated / inferred
      </span>
    )
  }

  if (isClarified) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[5px] border border-confirmed-border bg-sage-soft px-2 py-0.5 text-[11px] font-medium text-confirmed-ink whitespace-nowrap">
        <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        Client clarified
      </span>
    )
  }

  if (isConfirmed) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[5px] border border-confirmed-border bg-confirmed-bg px-2 py-0.5 text-[11px] font-medium text-confirmed-ink whitespace-nowrap">
        <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        Confirmed source
      </span>
    )
  }

  return (
    <span className="inline-flex items-center rounded-[5px] border border-unclear-border bg-unclear-bg px-2 py-0.5 text-[11px] font-medium text-unclear-ink whitespace-nowrap">
      To be confirmed
    </span>
  )
}

function BriefSectionList({
  title,
  items,
}: {
  title: string
  items: BriefListItem[]
}) {
  return (
    <section className="border-t border-border py-6">
      <h2 className="editorial-title break-after-avoid text-[21px] font-medium text-ink">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-2.5 text-[14px] text-unclear-ink">To be confirmed</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="print-avoid-break rounded-[8px] border border-border bg-cream/40 px-4 py-3"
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
                  />
                </div>
              </div>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-secondary">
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
  const {
    analysis,
    answers,
    briefEdits,
    checklistState,
    updateBriefEdit,
    resetBriefField,
    toggleChecklistItem,
  } = useWorkspace()

  if (!analysis) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
        <WorkspaceEmptyState
          title="No project brief generated yet"
          description="Load the Briar & Crumb Bakery demonstration request to inspect an editable, source-grounded project brief and print-to-PDF layout."
          targetRouteAfterSample="/brief"
        />
      </div>
    )
  }

  const { brief, questions } = analysis

  const currentTitle = briefEdits.projectTitle ?? brief.projectTitle
  const currentOverview = briefEdits.overview ?? brief.overview.value
  const currentTimeline = briefEdits.timeline ?? brief.timeline.value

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

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-6 print:p-0 sm:px-6 lg:px-8 lg:py-8">
      <div className="no-print mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="editorial-title text-[clamp(1.75rem,2.6vw,2.15rem)] font-medium leading-[1.15] tracking-[-0.015em] text-ink">
            Final project brief
          </h1>
          <p className="mt-1.5 text-[14px] text-ink-secondary">
            Only confirmed requirements enter scope. Unresolved fields stay marked &ldquo;To be
            confirmed&rdquo;, and your manual edits are visually separated from verified sources.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <CopyButton text={fullBriefText} label="Copy brief" size="md" />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-olive px-4 text-[13px] font-medium text-surface transition-[background-color,transform] duration-150 hover:bg-olive-hover active:scale-[0.98]"
          >
            <Printer className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      <div className="no-print mb-5">
        <ModeBanner
          mode={analysis.mode}
          provider={analysis.provider}
          metadata={analysis.metadata}
          degradedMessage={analysis.degradedReason}
          compact
        />
      </div>

      {/* Document folio */}
      <article className="print-sheet rounded-[12px] border border-border-strong bg-surface p-6 shadow-[var(--shadow-sheet)] sm:p-10">
        {/* Document header */}
        <header className="border-b border-border pb-6">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-muted">
            <span>BriefReady Project Specification Folio</span>
            <span>
              {analysis.mode === 'sample'
                ? 'Sample demonstration'
                : analysis.mode === 'rule_based'
                  ? 'Limited rule-based analysis'
                  : 'AI-assisted analysis'}
            </span>
          </div>

          <div className="mt-4">
            <label htmlFor="brief-title-input" className="no-print mb-1 block text-[12px] font-medium text-ink-muted">
              Document title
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
            <h2 className="editorial-title text-[21px] font-medium text-ink">Project overview</h2>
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
                Reset to source
              </button>
            </div>
          ) : null}
        </section>

        {/* Concise objectives summary — avoids duplicating full Confirmed Scope cards */}
        {brief.objectives && brief.objectives.length > 0 ? (
          <section className="print-avoid-break border-t border-border py-5">
            <h2 className="editorial-title text-[21px] font-medium text-ink">
              Project objectives
            </h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-ink-secondary">
              {brief.objectives.map((obj) => (
                <li key={obj.id}>
                  <span className="font-medium text-ink">{obj.label}</span>
                  {obj.sourceRequirementIds.length > 0 ? (
                    <span className="ml-2 tabular-nums text-[11.5px] text-ink-muted">
                      ({obj.sourceRequirementIds.join(', ')})
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <BriefSectionList title="Confirmed scope" items={brief.confirmedScope} />
        <BriefSectionList title="Deliverables" items={brief.deliverables} />
        <BriefSectionList title="Functional requirements" items={brief.functionalRequirements} />
        <BriefSectionList title="Constraints" items={brief.constraints} />

        {/* Editable Timeline */}
        <section className="print-avoid-break border-t border-border py-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="editorial-title text-[21px] font-medium text-ink">Timeline</h2>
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

        <BriefSectionList title="Responsibilities" items={brief.responsibilities} />
        <BriefSectionList title="Unresolved details" items={brief.unresolvedDetails} />

        {/* Explicitly excluded & future-phase items (preserved across recalculations, outside PRS) */}
        {brief.excludedScope && brief.excludedScope.length > 0 ? (
          <section className="border-t border-border py-6">
            <h2 className="editorial-title break-after-avoid text-[21px] font-medium text-ink">
              Out of scope &amp; excluded items
            </h2>
            <p className="mt-1 text-[12.5px] text-ink-muted">
              Preserved strictly for clarity. These items are excluded from confirmed deliverables and the Project Readiness Score.
            </p>
            <ul className="mt-3 flex flex-col gap-2.5">
              {brief.excludedScope.map((item) => (
                <li
                  key={item.id}
                  className="print-avoid-break rounded-[8px] border border-dashed border-border-strong bg-cream/35 px-4 py-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-[14px] font-semibold text-ink">{item.label}</p>
                    <div className="flex items-center gap-1.5">
                      {item.sourceRequirementIds.length > 0 ? (
                        <span className="tabular-nums text-[11.5px] text-ink-muted">
                          {item.sourceRequirementIds.join(', ')}
                        </span>
                      ) : null}
                      <span className="rounded-[5px] border border-border-strong bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-secondary whitespace-nowrap">
                        Excluded / Optional
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-ink-secondary">
                    {item.detail}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Deliverables Checklist */}
        <section className="border-t border-border py-6 print:py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="editorial-title break-after-avoid text-[21px] font-medium text-ink">
              Deliverables checklist
            </h2>
            <span className="tabular-nums text-[12.5px] text-ink-muted">
              {completedChecklistCount} of {brief.deliverablesChecklist.length} checked
            </span>
          </div>

          <ul className="mt-4 divide-y divide-border rounded-[10px] border border-border bg-surface">
            {brief.deliverablesChecklist.map((item) => {
              const checked = checklistState[item.id] ?? item.completed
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
                      {item.label}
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
            Remaining client clarification questions
          </h2>
          {remainingQuestions.length === 0 ? (
            <p className="mt-2.5 text-[14px] text-confirmed-ink">
              All sample clarification questions currently have draft answers or resolved markers.
            </p>
          ) : (
            <ol className="mt-3 flex flex-col gap-2.5">
              {remainingQuestions.map((q) => (
                <li
                  key={q.id}
                  className="print-avoid-break rounded-[8px] border border-border bg-cream/40 px-4 py-3 text-[13.5px]"
                >
                  <span className="tabular-nums font-semibold text-olive">{q.id}</span>
                  <span className="mx-2 text-ink-muted">·</span>
                  <span className="text-ink">{q.question}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </article>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { ArrowRight, Filter, Mic, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ModeBanner } from '../components/ModeBanner'
import { WorkspaceEmptyState } from '../components/WorkspaceEmptyState'
import { OriginalRequestPane } from '../features/review/OriginalRequestPane'
import { RequirementCard } from '../features/review/RequirementCard'
import { useWorkspace } from '../hooks/useWorkspace'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useI18n } from '../i18n/useI18n'
import {
  CATEGORY_LABELS,
  type RequirementCategory,
  type RequirementStatus,
} from '../types/briefready'

type StatusFilter = 'all' | RequirementStatus
type CategoryFilter = 'all' | RequirementCategory

export function ReviewPage() {
  useDocumentTitle('Requirement review')
  const {
    analysis,
    activeRequirementId,
    setActiveRequirementId,
    voiceSession,
    deleteVoiceAudio,
  } = useWorkspace()
  const { t } = useI18n()
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all')
  const [mobilePane, setMobilePane] = useState<'requirements' | 'source'>('requirements')
  const [showOriginalMachineTranscript, setShowOriginalMachineTranscript] = useState(false)

  const categories = useMemo(() => {
    if (!analysis) return []
    return Array.from(new Set(analysis.requirements.map((r) => r.category)))
  }, [analysis])

  const filteredRequirements = useMemo(() => {
    if (!analysis) return []
    return analysis.requirements.filter((req) => {
      if (statusFilter !== 'all' && req.status !== statusFilter) return false
      if (categoryFilter !== 'all' && req.category !== categoryFilter) return false
      return true
    })
  }, [analysis, statusFilter, categoryFilter])

  if (!analysis) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
        <WorkspaceEmptyState
          title={t.review.emptyTitle}
          description={t.review.emptyBody}
        />
      </div>
    )
  }

  const { counts } = analysis.readiness

  const handleSelectRequirement = (id: string) => {
    setActiveRequirementId(id)
  }

  return (
    <div className="bg-cream">
      <div className="workspace-header-band">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-6 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div>
            <h1 className="editorial-title text-[clamp(1.75rem,2.6vw,2.25rem)] font-medium leading-[1.16] tracking-[-0.02em] text-ink">
              {t.review.title}
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14px] text-ink-secondary">
              {t.review.subtitle}
            </p>
          </div>

          <Link
            to="/intelligence"
            className="inline-flex h-10 items-center gap-2 self-start rounded-[8px] bg-olive px-4 text-[13.5px] font-medium text-surface transition-[background-color,transform] duration-150 hover:bg-olive-hover active:scale-[0.98] lg:self-auto"
          >
            <span>{t.review.openResolve}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">

      <div className="mb-5 flex flex-col gap-2.5">
        <ModeBanner
          mode={analysis.mode}
          provider={analysis.provider}
          metadata={analysis.metadata}
          degradedMessage={analysis.degradedReason}
          compact
        />
        {analysis.voiceSource ? (
          <div
            role="note"
            className="rounded-[8px] border border-border-strong bg-sage-soft/55 px-4 py-3 text-[12.5px] text-ink"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Mic className="h-4 w-4 shrink-0 text-olive" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-semibold">Voice-derived reviewed transcript (English)</span>
                <span className="text-ink-muted">
                  · {analysis.voiceSource.provider} ({analysis.voiceSource.model})
                  {analysis.voiceSource.wasEditedByReviewer ? ' · Reviewer edited' : ' · Exact machine transcript'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {voiceSession?.transcription ? (
                  <button
                    type="button"
                    onClick={() => setShowOriginalMachineTranscript((prev) => !prev)}
                    className="h-7 rounded-[6px] border border-border-strong bg-surface px-2.5 text-[11.5px] font-medium text-ink hover:bg-cream"
                  >
                    {showOriginalMachineTranscript ? 'Hide original transcript' : 'View original transcript'}
                  </button>
                ) : null}
                {voiceSession && !voiceSession.audioDeleted && voiceSession.audioUrl ? (
                  <button
                    type="button"
                    onClick={deleteVoiceAudio}
                    className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-missing-border bg-surface px-2.5 text-[11.5px] font-medium text-missing-ink hover:bg-missing-bg"
                  >
                    <Trash2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                    {t.voice.deleteAudio}
                  </button>
                ) : null}
              </div>
            </div>
            {showOriginalMachineTranscript && voiceSession?.transcription ? (
              <p className="mt-2.5 whitespace-pre-wrap rounded-[6px] border border-border bg-surface p-3 text-[12.5px] leading-relaxed text-ink-secondary">
                {voiceSession.transcription.transcript}
              </p>
            ) : null}
          </div>
        ) : null}
        {analysis.warnings.length > 0 && analysis.mode !== 'sample' ? (
          <div
            role="note"
            className="rounded-[8px] border border-border bg-surface px-4 py-2.5 text-[12.5px] text-ink-secondary"
          >
            <span className="font-semibold text-ink">{t.review.extractionNotes} </span>
            {analysis.warnings.join(' · ')}
          </div>
        ) : null}
      </div>

      {/* Mobile pane toggle */}
      <div
        role="tablist"
        aria-label="Review workspace view"
        className="mb-4 grid grid-cols-2 gap-1 rounded-[10px] border border-border bg-sage-soft/70 p-1 lg:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'requirements'}
          onClick={() => setMobilePane('requirements')}
          className={`h-9 rounded-[7px] text-[13px] font-medium transition-colors ${
            mobilePane === 'requirements'
              ? 'bg-surface text-ink shadow-[var(--shadow-sheet)]'
              : 'text-ink-secondary'
          }`}
        >
          Requirements ({filteredRequirements.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'source'}
          onClick={() => setMobilePane('source')}
          className={`h-9 rounded-[7px] text-[13px] font-medium transition-colors ${
            mobilePane === 'source'
              ? 'bg-surface text-ink shadow-[var(--shadow-sheet)]'
              : 'text-ink-secondary'
          }`}
        >
          {t.review.originalHeading}
        </button>
      </div>

      {/* Split-view workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: original client request */}
        <div
          className={`min-w-0 lg:col-span-5 ${
            mobilePane === 'source' ? 'block' : 'hidden lg:block'
          }`}
        >
          <OriginalRequestPane
            rawText={analysis.projectRequest.rawText}
            projectName={analysis.projectRequest.projectName}
            requirements={analysis.requirements}
            activeRequirementId={activeRequirementId}
            onSelectRequirement={(id) => {
              handleSelectRequirement(id)
              setMobilePane('requirements')
            }}
          />
        </div>

        {/* Right: extracted requirement list + filters */}
        <section
          aria-label="Extracted requirements"
          className={`min-w-0 lg:col-span-7 ${
            mobilePane === 'requirements' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Filter bar */}
          <div className="mb-4 rounded-[10px] border border-border bg-surface p-3.5 shadow-[var(--shadow-sheet)]">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
                {(
                  [
                    { key: 'all', label: `${t.review.filterAll} (${counts.total})` },
                    { key: 'confirmed', label: `${t.status.confirmed} (${counts.confirmed})` },
                    { key: 'unclear', label: `${t.status.unclear} (${counts.unclear})` },
                    { key: 'missing', label: `${t.status.missing} (${counts.missing})` },
                  ] as const
                ).map((tab) => {
                  const active = statusFilter === tab.key
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setStatusFilter(tab.key)}
                      aria-pressed={active}
                      className={`h-8 rounded-[7px] border px-3 text-[12.5px] font-medium tabular-nums transition-colors duration-150 ${
                        active
                          ? 'border-olive bg-olive text-surface'
                          : 'border-border bg-cream/60 text-ink-secondary hover:border-border-strong hover:text-ink'
                      }`}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>

              <div className="flex items-center gap-2">
                <Filter className="h-3.5 w-3.5 shrink-0 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
                <label htmlFor="category-filter-select" className="sr-only">
                  Filter by category
                </label>
                <select
                  id="category-filter-select"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
                  className="h-8 rounded-[7px] border border-border-strong bg-surface pl-2.5 pr-7 text-[12.5px] font-medium text-ink focus:border-olive focus:outline-none"
                >
                  <option value="all">{t.review.filterAllCategories}</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {filteredRequirements.length === 0 ? (
            <div className="rounded-[10px] border border-border bg-surface p-8 text-center">
              <p className="text-[14px] font-medium text-ink">
                No requirements match the selected filters
              </p>
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all')
                  setCategoryFilter('all')
                }}
                className="mt-3 inline-flex h-8 items-center rounded-[7px] border border-border-strong bg-surface px-3 text-[12.5px] font-medium text-ink hover:bg-sage-soft"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {filteredRequirements.map((req) => (
                <RequirementCard
                  key={req.id}
                  requirement={req}
                  isActive={req.id === activeRequirementId}
                  onSelect={(id) => {
                    handleSelectRequirement(id)
                  }}
                  audioUrl={voiceSession?.audioUrl ?? null}
                  audioDeleted={Boolean(voiceSession?.audioDeleted || analysis.voiceSource?.audioDeleted)}
                />
              ))}
            </div>
          )}
        </section>
      </div>
      </div>
    </div>
  )
}

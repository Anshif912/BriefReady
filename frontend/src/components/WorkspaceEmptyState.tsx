import { FileText, ArrowRight, FlaskConical } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useWorkspace } from '../hooks/useWorkspace'
import { useI18n } from '../i18n/useI18n'

interface WorkspaceEmptyStateProps {
  title: string
  description: string
  targetRouteAfterSample?: string
}

export function WorkspaceEmptyState({
  title,
  description,
  targetRouteAfterSample = '/review',
}: WorkspaceEmptyStateProps) {
  const navigate = useNavigate()
  const { openSampleWorkspace, isAnalyzing } = useWorkspace()
  const { t } = useI18n()

  const handleLoadSample = async () => {
    await openSampleWorkspace()
    navigate(targetRouteAfterSample)
  }

  return (
    <section className="mx-auto max-w-xl rounded-[12px] border border-border bg-surface p-8 text-center shadow-[var(--shadow-sheet)]">
      <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-[8px] border border-border bg-sage-soft text-olive">
        <FileText className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h1 className="editorial-title text-[26px] font-medium leading-tight text-ink">{title}</h1>
      <p className="mt-3 text-[14px] leading-relaxed text-ink-secondary">{description}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/request')}
          className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-olive px-4 text-[14px] font-medium text-surface transition-[background-color,transform] duration-150 hover:bg-olive-hover active:scale-[0.98]"
        >
          <span>{t.landing.primaryCta}</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={handleLoadSample}
          disabled={isAnalyzing}
          className="inline-flex h-10 items-center gap-2 rounded-[8px] border border-border-strong bg-surface px-4 text-[14px] font-medium text-ink transition-[background-color,transform] duration-150 hover:bg-sage-soft active:scale-[0.98] disabled:opacity-60"
        >
          <FlaskConical className="h-4 w-4 text-ink-secondary" strokeWidth={1.75} aria-hidden="true" />
          <span>{isAnalyzing ? '...' : t.landing.secondaryCta}</span>
        </button>
      </div>
    </section>
  )
}

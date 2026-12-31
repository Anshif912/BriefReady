import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileSearch,
  FlaskConical,
  GitCompare,
  Mic,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { ProductPreview } from '../features/landing/ProductPreview'
import { useWorkspace } from '../hooks/useWorkspace'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useI18n } from '../i18n/useI18n'

export function LandingPage() {
  useDocumentTitle('From vague requests to clear project briefs')
  const navigate = useNavigate()
  const { openSampleWorkspace, isAnalyzing } = useWorkspace()
  const { t } = useI18n()

  const intelligenceModules = [
    {
      index: '01',
      to: '/intelligence',
      icon: FileSearch,
      title: t.landing.modResolveTitle,
      description: t.landing.modResolveBody,
      note: 'Deterministic core',
    },
    {
      index: '02',
      to: '/request',
      icon: Mic,
      title: t.landing.modVoiceTitle,
      description: t.landing.modVoiceBody,
      note: 'English only · human eval pending',
    },
    {
      index: '03',
      to: '/recommendations',
      icon: ClipboardCheck,
      title: t.landing.modRecommendTitle,
      description: t.landing.modRecommendBody,
      note: 'Human-approved additions',
    },
    {
      index: '04',
      to: '/what-if',
      icon: FlaskConical,
      title: t.landing.modWhatIfTitle,
      description: t.landing.modWhatIfBody,
      note: 'Zero external AI calls',
    },
    {
      index: '05',
      to: '/scopeguard',
      icon: GitCompare,
      title: t.landing.modScopeGuardTitle,
      description: t.landing.modScopeGuardBody,
      note: 'Session snapshots (max 10)',
    },
  ]

  const stages = [
    { step: '1', label: t.stages.s1 },
    { step: '2', label: t.stages.s2 },
    { step: '3', label: t.stages.s3 },
    { step: '4', label: t.stages.s4 },
    { step: '5', label: t.stages.s5 },
    { step: '6', label: t.stages.s6 },
  ]

  const handleExploreSample = async () => {
    await openSampleWorkspace()
    navigate('/review')
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
      {/* Asymmetric hero split — balanced to settle comfortably above the fold */}
      <section className="grid items-center gap-10 py-10 md:py-14 lg:grid-cols-12 lg:gap-12 lg:py-16">
        <div className="min-w-0 lg:col-span-5">
          <h1 className="editorial-title hero-headline hero-enter break-words font-medium text-ink">
            {t.landing.heroTitle}
          </h1>
          <p className="hero-enter hero-delay-1 mt-5 max-w-[33rem] text-[15.5px] leading-[1.68] text-ink-secondary">
            {t.landing.heroBody}
          </p>

          <div className="hero-enter hero-delay-2 mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/request')}
              className="inline-flex h-11 items-center gap-2 rounded-[8px] bg-olive px-5 text-[14px] font-medium text-surface transition-[background-color,transform] duration-150 hover:bg-olive-hover active:scale-[0.98]"
            >
              <span>{t.landing.primaryCta}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleExploreSample}
              disabled={isAnalyzing}
              className="inline-flex h-11 items-center gap-2 rounded-[8px] border border-border-strong bg-surface px-5 text-[14px] font-medium text-ink transition-[background-color,border-color,transform] duration-150 hover:bg-sage-soft active:scale-[0.98] disabled:opacity-60"
            >
              <BookOpen
                className="h-4 w-4 text-ink-secondary"
                strokeWidth={1.65}
                aria-hidden="true"
              />
              <span>{isAnalyzing ? '...' : t.landing.secondaryCta}</span>
            </button>
          </div>

          <ul className="hero-enter hero-delay-3 mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-4 text-[12.5px] text-ink-muted">
            <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-olive" strokeWidth={1.65} aria-hidden="true" />
              <span>{t.landing.trustNoAccount}</span>
            </li>
            <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-olive" strokeWidth={1.65} aria-hidden="true" />
              <span>{t.landing.trustUnchanged}</span>
            </li>
            <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-olive" strokeWidth={1.65} aria-hidden="true" />
              <span>{t.landing.trustFallback}</span>
            </li>
          </ul>
        </div>

        <div className="hero-preview-enter min-w-0 lg:col-span-7">
          <ProductPreview />
        </div>
      </section>

      {/* Editorial intelligence ledger — five actual modules, zero repetitive box soup */}
      <section className="border-t border-border py-14 lg:py-16" aria-labelledby="modules-heading">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2
              id="modules-heading"
              className="editorial-title text-[clamp(1.6rem,2.4vw,2rem)] font-medium leading-[1.2] tracking-[-0.015em] text-ink"
            >
              {t.landing.modulesTitle}
            </h2>
            <p className="mt-3 max-w-sm text-[14.5px] leading-[1.65] text-ink-secondary">
              {t.landing.modulesBody}
            </p>
            <p className="mt-5 max-w-sm text-[13px] leading-relaxed text-ink-muted">
              {t.landing.sectionBody}
            </p>
          </div>

          <ul className="divide-y divide-border border-t border-border lg:col-span-8 lg:border-t-0">
            {intelligenceModules.map(({ index, to, icon: Icon, title, description, note }) => (
              <li key={index} className="group">
                <Link
                  to={to}
                  className="grid items-baseline gap-x-4 gap-y-1.5 rounded-[8px] py-4 transition-colors duration-150 hover:bg-sage-soft/45 sm:grid-cols-12 sm:px-3"
                >
                  <div className="flex items-center gap-3 sm:col-span-4">
                    <span className="tabular-nums text-[12px] font-medium text-ink-muted">
                      {index}
                    </span>
                    <Icon
                      className="h-4 w-4 shrink-0 text-olive"
                      strokeWidth={1.65}
                      aria-hidden="true"
                    />
                    <span className="text-[15px] font-semibold text-ink">{title}</span>
                  </div>
                  <p className="text-[13.5px] leading-relaxed text-ink-secondary sm:col-span-5">
                    {description}
                  </p>
                  <span className="flex items-center justify-between gap-2 text-[12px] text-ink-muted sm:col-span-3 sm:justify-end">
                    <span className="truncate">{note}</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-olive transition-transform duration-150 group-hover:translate-x-0.5"
                      strokeWidth={1.65}
                      aria-hidden="true"
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Hairline six-stage editorial strip — replaces repetitive equal-box grid */}
      <section className="border-t border-border py-12 lg:py-16" aria-labelledby="workflow-heading">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="workflow-heading"
              className="editorial-title text-[clamp(1.5rem,2.2vw,1.8rem)] font-medium leading-[1.22] tracking-[-0.015em] text-ink"
            >
              {t.landing.workflowTitle}
            </h2>
            <p className="mt-1.5 text-[14px] text-ink-secondary">{t.landing.workflowBody}</p>
          </div>
          <button
            type="button"
            onClick={handleExploreSample}
            disabled={isAnalyzing}
            className="inline-flex h-9 items-center gap-1.5 self-start rounded-[8px] border border-border-strong bg-surface px-3.5 text-[13px] font-medium text-ink transition-colors duration-150 hover:bg-sage-soft sm:self-auto"
          >
            <span>{t.landing.workflowCta}</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
          </button>
        </div>

        <ol className="mt-8 grid divide-y divide-border border-y border-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-6">
          {stages.map((stage) => (
            <li
              key={stage.step}
              className="flex items-baseline gap-2.5 py-4 sm:border-r sm:border-border/70 sm:px-4 sm:first:pl-0 sm:last:border-r-0 lg:flex-col lg:gap-1"
            >
              <span className="tabular-nums text-[12px] font-semibold text-olive">
                0{stage.step}
              </span>
              <span className="text-[14px] font-medium leading-snug text-ink">{stage.label}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}

import { ArrowRight, BookOpen, CheckCircle2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { ModulesShowcase } from '../features/landing/ModulesShowcase'
import { ProductPreview } from '../features/landing/ProductPreview'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useScrollReveal } from '../hooks/useScrollReveal'
import { useWorkspace } from '../hooks/useWorkspace'
import { useI18n } from '../i18n/useI18n'

const FORMULA_LEDGER = [
  { name: 'PRS', expr: '100 · Σ(wᵢsᵢ) / Σwᵢ' },
  { name: 'RRPA', expr: '0.4C + 0.35D + 0.25R' },
  { name: 'ReRPA', expr: '5-factor human-gated' },
  { name: 'MRG / DUC', expr: 'Exact DP planner' },
  { name: 'SCE / DBR', expr: 'Version blast radius' },
]

export function LandingPage() {
  useDocumentTitle('From vague requests to clear project briefs')
  const navigate = useNavigate()
  const { openSampleWorkspace, isAnalyzing } = useWorkspace()
  const { t } = useI18n()
  const { ref: showcaseRef, revealed: showcaseRevealed } = useScrollReveal()
  const { ref: workflowRef, revealed: workflowRevealed } = useScrollReveal()
  const { ref: closingRef, revealed: closingRevealed } = useScrollReveal()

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
    <div className="bg-cream">
      {/* Full-bleed dark-forest editorial hero stage */}
      <section className="forest-band drafting-grid-dark relative overflow-x-clip border-b border-forest-line bg-forest text-forest-ink">
        <div className="mx-auto grid max-w-[1440px] items-center gap-10 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-20">
          <div className="min-w-0 lg:col-span-5">
            <h1 className="editorial-title hero-headline hero-mask-enter break-words font-medium text-forest-ink">
              {t.landing.heroTitle}
            </h1>
            <div className="mt-6 h-[2px] w-14 bg-brass-bright" aria-hidden="true" />
            <p className="hero-enter hero-delay-1 mt-5 max-w-[34rem] text-[15.5px] leading-[1.7] text-forest-muted">
              {t.landing.heroBody}
            </p>

            <div className="hero-enter hero-delay-2 mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/request')}
                className="inline-flex h-11 items-center gap-2 rounded-[8px] bg-sage px-5 text-[14px] font-semibold text-forest transition-[background-color,transform] duration-150 hover:bg-paper active:scale-[0.98]"
              >
                <span>{t.landing.primaryCta}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleExploreSample}
                disabled={isAnalyzing}
                className="inline-flex h-11 items-center gap-2 rounded-[8px] border border-forest-line bg-forest-elevated px-5 text-[14px] font-medium text-forest-ink transition-[background-color,border-color,transform] duration-150 hover:border-brass-bright/65 hover:bg-forest-line active:scale-[0.98] disabled:opacity-60"
              >
                <BookOpen
                  className="h-4 w-4 text-brass-bright"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{isAnalyzing ? '...' : t.landing.secondaryCta}</span>
              </button>
            </div>

            <ul className="hero-enter hero-delay-3 mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-forest-line pt-4 text-[12.5px] text-forest-muted">
              <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-brass-bright"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{t.landing.trustNoAccount}</span>
              </li>
              <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-brass-bright"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{t.landing.trustUnchanged}</span>
              </li>
              <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-brass-bright"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{t.landing.trustFallback}</span>
              </li>
            </ul>
          </div>

          <div className="hero-preview-enter min-w-0 lg:col-span-7">
            <ProductPreview />
          </div>
        </div>
      </section>

      {/* Architectural formula bar anchoring deterministic credibility */}
      <div
        aria-label="Core deterministic equations"
        className="forest-band border-b border-forest-line bg-forest-elevated text-forest-ink"
      >
        <div className="mx-auto grid max-w-[1440px] divide-y divide-forest-line px-4 sm:grid-cols-2 sm:divide-y-0 sm:px-6 lg:grid-cols-5 lg:divide-x lg:px-8">
          {FORMULA_LEDGER.map((item) => (
            <div key={item.name} className="flex flex-col gap-0.5 py-3.5 lg:px-5 lg:first:pl-0 lg:last:pr-0">
              <span className="font-mono-data text-[11.5px] font-medium text-brass-bright">
                {item.name}
              </span>
              <span className="font-mono-data text-[12px] text-forest-muted">{item.expr}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Scroll-revealed interactive 5-module showcase */}
      <section
        ref={showcaseRef}
        data-revealed={showcaseRevealed}
        className="reveal-section mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-8 lg:py-20"
        aria-labelledby="modules-heading"
      >
        <div className="mb-10 grid gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-6">
            <h2
              id="modules-heading"
              className="editorial-title text-[clamp(1.85rem,3vw,2.65rem)] font-medium leading-[1.12] tracking-[-0.02em] text-ink"
            >
              {t.landing.modulesTitle}
            </h2>
          </div>
          <div className="lg:col-span-6 lg:text-right">
            <p className="max-w-xl text-[15px] leading-[1.65] text-ink-secondary lg:ml-auto">
              {t.landing.modulesBody}
            </p>
          </div>
        </div>

        <ModulesShowcase />
      </section>

      {/* Hairline six-stage editorial strip on linen desk band */}
      <section
        ref={workflowRef}
        data-revealed={workflowRevealed}
        className="reveal-section drafting-grid-light border-t border-border bg-desk/70"
        aria-labelledby="workflow-heading"
      >
        <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8 lg:py-18">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="workflow-heading"
                className="editorial-title text-[clamp(1.65rem,2.5vw,2.2rem)] font-medium leading-[1.18] tracking-[-0.015em] text-ink"
              >
                {t.landing.workflowTitle}
              </h2>
              <p className="mt-2 max-w-xl text-[14.5px] leading-relaxed text-ink-secondary">
                {t.landing.workflowBody}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExploreSample}
              disabled={isAnalyzing}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 self-start rounded-[8px] border border-border-strong bg-surface px-4 text-[13.5px] font-medium text-ink transition-[background-color,transform] duration-150 hover:bg-sage-soft active:scale-[0.98] sm:self-auto"
            >
              <span>{t.landing.workflowCta}</span>
              <ArrowRight className="h-3.5 w-3.5 text-olive" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <ol className="mt-9 grid divide-y divide-border border-y border-border-strong/70 bg-paper/75 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-6">
            {stages.map((stage) => (
              <li
                key={stage.step}
                className="flex items-baseline gap-3 px-4 py-5 sm:border-r sm:border-border/75 sm:last:border-r-0 lg:flex-col lg:gap-1.5"
              >
                <span className="font-mono-data text-[12px] font-medium text-olive">
                  0{stage.step}
                </span>
                <span className="text-[14.5px] font-semibold leading-snug text-ink">
                  {stage.label}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Dark-forest closing band mirroring hero drama */}
      <section
        ref={closingRef}
        data-revealed={closingRevealed}
        className="reveal-section forest-band drafting-grid-dark border-t border-forest-line bg-forest text-forest-ink"
      >
        <div className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-6 px-4 py-14 sm:px-6 lg:flex-row lg:items-center lg:px-8 lg:py-16">
          <div className="max-w-2xl">
            <h2 className="editorial-title closing-headline font-medium text-forest-ink">
              {t.landing.sectionBody}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/request"
              className="inline-flex h-11 items-center gap-2 rounded-[8px] bg-sage px-5 text-[14px] font-semibold text-forest transition-[background-color,transform] duration-150 hover:bg-paper active:scale-[0.98]"
            >
              <span>{t.nav.reviewRequestCta}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}

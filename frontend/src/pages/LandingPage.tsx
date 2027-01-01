import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, BookOpen, CheckCircle2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { HeroWorkbench } from '../features/landing/HeroWorkbench'
import { ModulesBento } from '../features/landing/ModulesBento'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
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
  const { t, uiLang } = useI18n()
  const [compareMode, setCompareMode] = useState<'after' | 'before'>('after')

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

  // Split English headline strictly for typographic contrast (Instrument Serif focal ending)
  // while keeping the exact accessible H1 text string unchanged.
  const isEnglishHero =
    uiLang === 'en' && t.landing.heroTitle === 'From vague requests to clear project briefs'

  return (
    <div className="bg-cream">
      {/* 1. Centered Gallery Editorial Hero with photographed alabaster backdrop stage */}
      <section className="mx-auto max-w-[1440px] px-4 pb-14 pt-8 sm:px-6 md:pt-12 lg:px-8 lg:pb-20 lg:pt-14">
        <div className="mx-auto max-w-4xl text-center">
          <motion.h1
            initial={{ opacity: 1, y: 18, clipPath: 'inset(0 0 18% 0)' }}
            animate={{ opacity: 1, y: 0, clipPath: 'inset(-8% -4% -16% -4%)' }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="hero-headline break-words text-ink"
          >
            {isEnglishHero ? (
              <>
                From vague requests to{' '}
                <span className="editorial-serif text-[1.12em] font-normal text-olive">
                  clear project briefs
                </span>
              </>
            ) : (
              t.landing.heroTitle
            )}
          </motion.h1>

          <motion.p
            initial={{ opacity: 1, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto mt-5 max-w-[40rem] text-[15.5px] leading-[1.68] text-ink-secondary sm:text-[16.5px]"
          >
            {t.landing.heroBody}
          </motion.p>

          <motion.div
            initial={{ opacity: 1, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="mt-7 flex flex-wrap items-center justify-center gap-3"
          >
            <button
              type="button"
              onClick={() => navigate('/request')}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-forest px-6 text-[14px] font-medium text-white shadow-[var(--shadow-nav)] transition-[background-color,transform] duration-150 hover:bg-forest-elevated active:scale-[0.98]"
            >
              <span>{t.landing.primaryCta}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleExploreSample}
              disabled={isAnalyzing}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-border-strong bg-white px-6 text-[14px] font-medium text-ink shadow-[var(--shadow-sheet)] transition-[background-color,border-color,transform] duration-150 hover:bg-sage-soft active:scale-[0.98] disabled:opacity-60"
            >
              <BookOpen className="h-4 w-4 text-olive" strokeWidth={1.75} aria-hidden="true" />
              <span>{isAnalyzing ? '...' : t.landing.secondaryCta}</span>
            </button>
          </motion.div>

          <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[12.5px] text-ink-muted">
            <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-olive" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.landing.trustNoAccount}</span>
            </li>
            <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-olive" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.landing.trustUnchanged}</span>
            </li>
            <li className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-olive" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.landing.trustFallback}</span>
            </li>
          </ul>
        </div>

        <motion.div
          id="product"
          initial={{ opacity: 1, y: 24, scale: 0.982 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.72, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="mt-10 scroll-mt-[88px] lg:mt-12"
        >
          <HeroWorkbench />
        </motion.div>
      </section>

      {/* 2. Asymmetric Bento Grid of all 5 intelligence layers */}
      <section
        id="intelligence"
        className="mx-auto max-w-[1440px] scroll-mt-[76px] border-t border-border px-4 py-16 sm:px-6 lg:px-8 lg:py-22"
        aria-labelledby="modules-heading"
      >
        <motion.div
          initial={{ opacity: 0.92, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="mb-10 grid gap-4 lg:grid-cols-12 lg:items-end"
        >
          <div className="lg:col-span-6">
            <h2
              id="modules-heading"
              className="editorial-title text-[clamp(1.95rem,3.3vw,2.85rem)] font-semibold leading-[1.08] text-ink"
            >
              {t.landing.modulesTitle}
            </h2>
          </div>
          <div className="lg:col-span-6 lg:text-right">
            <p className="max-w-lg text-[15px] leading-[1.65] text-ink-secondary lg:ml-auto">
              {t.landing.modulesBody}
            </p>
          </div>
        </motion.div>

        <ModulesBento />
      </section>

      {/* 3. Interactive Before / After Transformation Proof Strip */}
      <section className="border-t border-border bg-desk/75">
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <motion.div
            initial={{ opacity: 0.92, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
          >
            <div className="max-w-2xl">
              <h2 className="closing-headline text-ink">
                {t.landing.sectionBody}
              </h2>
            </div>

            <div
              role="tablist"
              aria-label="Compare raw email against verified brief"
              className="inline-flex shrink-0 items-center gap-0.5 self-start rounded-full border border-border-strong bg-white p-1 md:self-auto"
            >
              {[
                { key: 'before' as const, label: 'Raw client request' },
                { key: 'after' as const, label: 'BriefReady verified' },
              ].map((opt) => {
                const selected = compareMode === opt.key
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setCompareMode(opt.key)}
                    className={`relative h-8 rounded-full px-3.5 text-[12.5px] font-medium transition-colors ${
                      selected ? 'text-white' : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="compare-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-olive"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                )
              })}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0.92, y: 20, scale: 0.99 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.16 }}
            transition={{ duration: 0.56, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden rounded-[20px] border border-border-strong bg-white shadow-[var(--shadow-folio)]"
          >
            <AnimatePresence mode="wait">
              {compareMode === 'before' ? (
                <motion.div
                  key="raw"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="p-6 sm:p-10"
                >
                  <p className="font-mono-data text-[11.5px] text-ink-muted">
                    Unstructured intake · Illustrative example
                  </p>
                  <p className="editorial-quote mt-4 max-w-3xl text-[22px] leading-[1.6] text-ink">
                    &ldquo;Hey team, we need a clean modern online store for around 300 furniture
                    pieces, Razorpay payments, and cash on delivery only in some postal codes
                    (we&rsquo;ll send the list later). Make it load fast, launch in six weeks, and
                    no mobile app for phase one.&rdquo;
                  </p>
                </motion.div>
              ) : (
                <motion.div
                  key="verified"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="divide-y divide-border p-4 sm:p-6"
                >
                  {[
                    { id: 'R-01', label: '300-product online catalog & Razorpay checkout', tag: 'Confirmed', cls: 'border-confirmed-border bg-confirmed-bg text-confirmed-ink' },
                    { id: 'R-04', label: 'Cash on delivery eligibility postal code list', tag: 'Unclear · Ask client', cls: 'border-unclear-border bg-unclear-bg text-unclear-ink' },
                    { id: 'R-05', label: 'Fixed target launch date (relative "six weeks" flagged)', tag: 'Unclear · Ambiguous', cls: 'border-unclear-border bg-unclear-bg text-unclear-ink' },
                    { id: 'R-09', label: 'Order notification, GST invoicing & budget ceiling', tag: 'Missing · Never invented', cls: 'border-missing-border bg-missing-bg text-missing-ink' },
                    { id: 'R-06', label: 'Native mobile app (phase one)', tag: 'Excluded from PRS', cls: 'border-border-strong bg-cream text-ink-secondary' },
                  ].map((row) => (
                    <div
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-2 py-3.5 text-[14px]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="font-mono-data text-[12px] text-ink-muted">{row.id}</span>
                        <span className="font-medium text-ink">{row.label}</span>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-3 py-0.5 text-[11.5px] font-medium ${row.cls}`}
                      >
                        {row.tag}
                      </span>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </section>

      {/* 4. Selective full-bleed Obsidian band — 6-stage workflow + deterministic equations */}
      <section
        id="how-it-works"
        className="forest-band drafting-grid-dark scroll-mt-[76px] bg-forest text-forest-ink"
        aria-labelledby="workflow-heading"
      >
        <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <motion.div
            initial={{ opacity: 0.92, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
          >
            <div>
              <h2
                id="workflow-heading"
                className="editorial-title text-[clamp(1.75rem,2.6vw,2.35rem)] font-semibold leading-[1.12] text-white"
              >
                {t.landing.workflowTitle}
              </h2>
              <p className="mt-2 max-w-xl text-[14.5px] leading-relaxed text-forest-muted">
                {t.landing.workflowBody}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExploreSample}
              disabled={isAnalyzing}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 self-start rounded-full border border-forest-line bg-forest-elevated px-4 text-[13px] font-medium text-white transition-colors hover:border-brass-bright/60 sm:self-auto"
            >
              <span>{t.landing.workflowCta}</span>
              <ArrowRight className="h-3.5 w-3.5 text-brass-bright" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </motion.div>

          <ol className="mt-10 grid gap-px overflow-hidden rounded-[16px] border border-forest-line bg-forest-line sm:grid-cols-2 lg:grid-cols-6">
            {stages.map((stage, idx) => (
              <motion.li
                key={stage.step}
                initial={{ opacity: 0.92, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{
                  duration: 0.48,
                  delay: idx * 0.055,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="flex items-baseline gap-3 bg-forest p-5 lg:flex-col lg:gap-1.5"
              >
                <span className="font-mono-data text-[12px] font-medium text-brass-bright">
                  0{stage.step}
                </span>
                <span className="text-[14.5px] font-semibold leading-snug text-white">
                  {stage.label}
                </span>
              </motion.li>
            ))}
          </ol>

          <div
            aria-label="Core deterministic equations"
            className="mt-8 grid gap-y-4 border-t border-forest-line pt-6 sm:grid-cols-2 lg:grid-cols-5"
          >
            {FORMULA_LEDGER.map((item, idx) => (
              <motion.div
                key={item.name}
                initial={{ opacity: 0.92, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.44,
                  delay: idx * 0.05,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="flex flex-col gap-0.5 lg:pr-4"
              >
                <span className="font-mono-data text-[11.5px] font-medium text-brass-bright">
                  {item.name}
                </span>
                <span className="font-mono-data text-[12px] text-forest-muted">{item.expr}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Calm Gallery Closing CTA */}
      <section className="border-t border-border bg-white">
        <motion.div
          initial={{ opacity: 0.92, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.54, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto flex max-w-[1440px] flex-col items-start justify-between gap-6 px-4 py-16 sm:px-6 lg:flex-row lg:items-center lg:px-8 lg:py-20"
        >
          <div className="max-w-2xl">
            <h2 className="closing-headline text-ink">{t.landing.sectionTitle}</h2>
            <p className="mt-2.5 text-[15px] leading-relaxed text-ink-secondary">
              {t.landing.heroBody}
            </p>
          </div>
          <Link
            to="/request"
            className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-forest px-6 text-[14px] font-medium text-white shadow-[var(--shadow-nav)] transition-[background-color,transform] duration-150 hover:bg-forest-elevated active:scale-[0.98]"
          >
            <span>{t.nav.reviewRequestCta}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </motion.div>
      </section>
    </div>
  )
}

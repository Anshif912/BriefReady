import { useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleSlash,
  FileCheck2,
  Gauge,
  Link2,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ReadinessGauge } from '../../components/ReadinessGauge'
import { SAMPLE_BAKERY_RAW_TEXT } from '../../data/sampleBakeryProject'
import { locateExactOffset } from '../../utils/evidence'

type StageTab = 'evidence' | 'resolve' | 'brief'

interface PreviewItem {
  id: string
  quote: string
  title: string
  status: 'confirmed' | 'unclear' | 'missing'
  offsetLabel: string
  note: string
}

function getOffsetLabel(quote: string): string {
  const match = locateExactOffset(SAMPLE_BAKERY_RAW_TEXT, quote)
  return match ? `${match.startOffset}–${match.endOffset}` : 'Unverified'
}

const PREVIEW_ITEMS: PreviewItem[] = [
  {
    id: 'R-01',
    quote: 'a menu catalogue with clear product photos, descriptions, and prices',
    title: 'Menu catalogue deliverable',
    status: 'confirmed',
    offsetLabel: getOffsetLabel('a menu catalogue with clear product photos, descriptions, and prices'),
    note: 'Direct quote verifies display fields.',
  },
  {
    id: 'R-07',
    quote: 'live ASAP, maybe before the autumn market rush in a few weeks',
    title: 'Target launch date',
    status: 'unclear',
    offsetLabel: getOffsetLabel('live ASAP, maybe before the autumn market rush in a few weeks'),
    note: 'Flagged vague timing: "ASAP", "maybe", "in a few weeks".',
  },
  {
    id: 'R-10',
    quote: '',
    title: 'Payment collection method',
    status: 'missing',
    offsetLabel: 'No evidence',
    note: 'Detected by bakery e-commerce rule. Never fabricated.',
  },
]

const TABS: Array<{ key: StageTab; label: string; icon: typeof Link2 }> = [
  { key: 'evidence', label: 'Evidence links', icon: Link2 },
  { key: 'resolve', label: 'Resolve PRS', icon: Gauge },
  { key: 'brief', label: 'Brief output', icon: FileCheck2 },
]

/**
 * Interactive multi-stage hero product workbench framed inside the bespoke
 * photographed alabaster studio paper backdrop. Zero AI calls — illustrative sample data.
 */
export function HeroWorkbench() {
  const [activeTab, setActiveTab] = useState<StageTab>('evidence')
  const [selectedId, setSelectedId] = useState<string>('R-07')
  const activeItem = PREVIEW_ITEMS.find((item) => item.id === selectedId) ?? PREVIEW_ITEMS[1]!

  const frameRef = useRef<HTMLDivElement | null>(null)
  const prefersReducedMotion = useReducedMotion()
  const { scrollYProgress } = useScroll({
    target: frameRef,
    offset: ['start end', 'end start'],
  })
  const backdropY = useTransform(scrollYProgress, [0, 1], prefersReducedMotion ? [0, 0] : [-18, 18])
  const sheetY = useTransform(scrollYProgress, [0, 1], prefersReducedMotion ? [0, 0] : [10, -10])

  return (
    <div
      ref={frameRef}
      className="relative overflow-hidden rounded-[24px] border border-black/[0.08] bg-desk p-3 shadow-[var(--shadow-hero-stage)] sm:p-6 md:p-10"
      aria-label="Interactive preview of BriefReady workspace"
    >
      {/* Bespoke studio daylight paper photography backdrop */}
      <motion.img
        src="/images/hero-studio-backdrop.webp"
        alt=""
        aria-hidden="true"
        style={{ y: backdropY }}
        className="pointer-events-none absolute -inset-y-8 left-0 right-0 h-[calc(100%+64px)] w-full select-none object-cover opacity-95"
      />
      {/* Ultra-light scrim preserving sunlit textures while ensuring window edge clarity */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/25 via-transparent to-white/40"
      />

      {/* Interactive product window floating over photographed paper */}
      <motion.div
        style={{ y: sheetY }}
        className="relative z-10 overflow-hidden rounded-[16px] border border-black/[0.09] bg-white shadow-[0_24px_60px_-22px_rgba(17,19,21,0.22),0_1px_3px_rgba(17,19,21,0.06)]"
      >
        {/* Top bar with interactive mode tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 text-[13px] font-semibold text-ink">
            <span className="inline-block h-2 w-2 rounded-full bg-olive" aria-hidden="true" />
            <span>Briar &amp; Crumb Bakery</span>
            <span className="hidden font-mono-data text-[11px] font-normal text-ink-muted sm:inline">
              · Illustrative sample
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Workbench preview stage"
            className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-[14px] border border-border bg-cream p-0.5 sm:rounded-full"
          >
            {TABS.map(({ key, label, icon: Icon }) => {
              const selected = activeTab === key
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(key)}
                  className={`relative inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium whitespace-nowrap transition-colors duration-150 sm:px-3 sm:text-[12px] ${
                    selected ? 'text-white' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {selected ? (
                    <motion.span
                      layoutId="hero-stage-tab"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-full bg-forest"
                      aria-hidden="true"
                    />
                  ) : null}
                  <Icon className="relative z-10 h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span className="relative z-10">{label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Animated live content stage */}
        <AnimatePresence mode="wait">
          {activeTab === 'evidence' ? (
            <motion.div
              key="evidence"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="grid divide-y divide-border md:grid-cols-12 md:divide-x md:divide-y-0"
            >
              {/* Left: unchanged raw client excerpt */}
              <div className="min-w-0 bg-white p-5 sm:p-7 md:col-span-6">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-ink-secondary">
                    Original client request
                  </span>
                  <span className="font-mono-data rounded-full bg-sage-soft px-2.5 py-0.5 text-[11px] text-ink-muted">
                    Unchanged · UTF-16
                  </span>
                </div>

                <p className="editorial-quote text-[19px] leading-[1.68] text-ink-secondary">
                  &ldquo;We definitely need{' '}
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedId('R-01')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedId('R-01')
                      }
                    }}
                    aria-pressed={activeItem.id === 'R-01'}
                    className={`evidence-span evidence-span-confirmed cursor-pointer text-ink ${
                      activeItem.id === 'R-01' ? 'font-medium' : ''
                    }`}
                    data-active={activeItem.id === 'R-01'}
                  >
                    a menu catalogue with clear product photos, descriptions, and prices
                  </span>
                  , a pickup pre-order form, and a contact page. Ideally we&rsquo;d like this{' '}
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedId('R-07')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedId('R-07')
                      }
                    }}
                    aria-pressed={activeItem.id === 'R-07'}
                    className={`evidence-span evidence-span-unclear cursor-pointer text-ink ${
                      activeItem.id === 'R-07' ? 'font-medium' : ''
                    }`}
                    data-active={activeItem.id === 'R-07'}
                  >
                    live ASAP, maybe before the autumn market rush in a few weeks
                  </span>
                  . Our budget is tight so we&rsquo;d prefer keeping things affordable.&rdquo;
                </p>

                <p className="mt-5 border-t border-border pt-3 text-[12px] text-ink-muted">
                  Click any highlighted phrase or requirement row to verify exact character offsets.
                </p>
              </div>

              {/* Right: extracted requirement cards */}
              <div className="min-w-0 bg-cream/65 p-4 sm:p-5 md:col-span-6">
                <div className="mb-3 flex items-center justify-between gap-2 px-1">
                  <span className="text-[12px] font-semibold text-ink-secondary">
                    Extracted requirements
                  </span>
                  <span className="font-mono-data text-[11px] text-ink-muted">3 shown / 14</span>
                </div>

                <div className="flex flex-col gap-2.5">
                  {PREVIEW_ITEMS.map((item) => {
                    const isSelected = item.id === activeItem.id
                    const Icon =
                      item.status === 'confirmed'
                        ? CheckCircle2
                        : item.status === 'unclear'
                          ? AlertTriangle
                          : CircleSlash
                    const tone =
                      item.status === 'confirmed'
                        ? 'text-confirmed-ink'
                        : item.status === 'unclear'
                          ? 'text-unclear-ink'
                          : 'text-missing-ink'
                    const statusText =
                      item.status === 'confirmed'
                        ? 'Confirmed'
                        : item.status === 'unclear'
                          ? 'Unclear'
                          : 'Missing'

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        aria-pressed={isSelected}
                        className={`w-full rounded-[12px] border p-3.5 text-left transition-[background-color,border-color,box-shadow,transform] duration-150 active:scale-[0.99] ${
                          isSelected
                            ? 'border-olive bg-white shadow-[var(--shadow-sheet)]'
                            : 'border-border bg-white/80 hover:border-border-strong hover:bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <span className="font-mono-data shrink-0 rounded-[5px] bg-cream px-1.5 py-0.5 text-[11px] font-medium text-ink-muted">
                              {item.id}
                            </span>
                            <span className="truncate text-[13.5px] font-semibold text-ink">
                              {item.title}
                            </span>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 text-[11.5px] font-semibold whitespace-nowrap ${tone}`}
                          >
                            <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            {statusText}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[12.5px] leading-snug text-ink-secondary">
                          {item.note}
                        </p>
                        <div className="mt-2 flex items-center justify-between font-mono-data text-[11px] text-ink-muted">
                          <span>
                            {item.status === 'missing'
                              ? 'Origin: Domain rule'
                              : `Offsets ${item.offsetLabel}`}
                          </span>
                          {isSelected ? (
                            <span className="font-sans font-semibold text-olive">Selected</span>
                          ) : null}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            </motion.div>
          ) : null}

          {activeTab === 'resolve' ? (
            <motion.div
              key="resolve"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="grid items-center gap-6 bg-white p-6 sm:p-8 md:grid-cols-12"
            >
              <div className="flex flex-col items-center gap-3 md:col-span-4">
                <ReadinessGauge score={44} size={156} label="PRS · Slide 6" />
                <span className="rounded-full border border-unclear-border bg-unclear-bg px-3 py-1 text-[11.5px] font-medium text-unclear-ink">
                  Needs clarification
                </span>
              </div>

              <div className="space-y-5 md:col-span-8">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-[12px] border border-border bg-cream/60 p-3.5">
                    <span className="text-[11.5px] font-medium text-confirmed-ink">Confirmed wt.</span>
                    <span className="mt-1 block font-mono-data text-[24px] font-medium text-ink">12 / 27</span>
                  </div>
                  <div className="rounded-[12px] border border-border bg-cream/60 p-3.5">
                    <span className="text-[11.5px] font-medium text-unclear-ink">Unclear &amp; missing</span>
                    <span className="mt-1 block font-mono-data text-[24px] font-medium text-ink">15 / 27</span>
                  </div>
                  <div className="rounded-[12px] border border-border bg-cream/60 p-3.5">
                    <span className="text-[11.5px] font-medium text-missing-ink">Critical blocker</span>
                    <span className="mt-1 block font-mono-data text-[24px] font-medium text-ink">R-10</span>
                  </div>
                </div>

                {/* Crisp minimalist dependency chain visual */}
                <div className="rounded-[12px] border border-border bg-sage-tint p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-ink-muted">
                    <span className="font-semibold text-ink">Directed blocker graph (A → B)</span>
                    <span className="font-mono-data">NetworkX · Acyclic</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="rounded-[8px] border border-missing-border bg-white px-2.5 py-1.5 font-medium text-missing-ink">
                      <span className="font-mono-data mr-1">R-10</span>Payment method
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                    <span className="rounded-[8px] border border-border-strong bg-white px-2.5 py-1.5 font-medium text-ink">
                      <span className="font-mono-data mr-1">R-04</span>Pickup checkout
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                    <span className="rounded-[8px] border border-confirmed-border bg-white px-2.5 py-1.5 font-medium text-confirmed-ink">
                      <span className="font-mono-data mr-1">R-01</span>Order confirmation
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 font-mono-data text-[11.5px] text-ink-muted">
                  <span>RRPA · P = 0.4C + 0.35D + 0.25R</span>
                  <Link
                    to="/intelligence"
                    className="inline-flex items-center gap-1 font-sans text-[12.5px] font-semibold text-olive hover:underline"
                  >
                    <span>Open Resolve</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </motion.div>
          ) : null}

          {activeTab === 'brief' ? (
            <motion.div
              key="brief"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white p-6 sm:p-8"
            >
              <div className="mx-auto max-w-2xl space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2 border-b border-border pb-3">
                  <div>
                    <p className="editorial-serif text-[28px] leading-tight text-ink">
                      Briar &amp; Crumb Bakery — Project Brief
                    </p>
                    <p className="font-mono-data mt-0.5 text-[11px] text-ink-muted">
                      Confirmed facts only · Unresolved fields explicitly marked
                    </p>
                  </div>
                  <span className="rounded-full border border-confirmed-border bg-confirmed-bg px-2.5 py-0.5 text-[11px] font-medium text-confirmed-ink">
                    Print-ready A4 PDF
                  </span>
                </div>

                <div className="divide-y divide-border text-[13.5px]">
                  <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="font-medium text-ink">Menu catalogue with photos, descriptions &amp; prices</span>
                    <span className="rounded-full border border-confirmed-border bg-confirmed-bg px-2.5 py-0.5 text-[11px] font-medium text-confirmed-ink">
                      Confirmed source · R-01
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="font-medium text-ink">Target launch calendar date</span>
                    <span className="rounded-full border border-unclear-border bg-unclear-bg px-2.5 py-0.5 text-[11px] font-medium text-unclear-ink">
                      To be confirmed · R-07
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="font-medium text-ink">Payment gateway &amp; settlement owner</span>
                    <span className="rounded-full border border-missing-border bg-missing-bg px-2.5 py-0.5 text-[11px] font-medium text-missing-ink">
                      To be confirmed · R-10
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-ink-muted">
                    <span>Third-party delivery fleet app</span>
                    <span className="rounded-full border border-border-strong bg-cream px-2.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                      Excluded / Optional
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.div>
    </div>
  )
}

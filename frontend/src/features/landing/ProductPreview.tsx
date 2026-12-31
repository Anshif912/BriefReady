import { useState } from 'react'
import { AlertTriangle, CheckCircle2, CircleSlash, Link2 } from 'lucide-react'
import { SAMPLE_BAKERY_RAW_TEXT } from '../../data/sampleBakeryProject'
import { locateExactOffset } from '../../utils/evidence'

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

export function ProductPreview() {
  const [selectedId, setSelectedId] = useState<string>('R-07')
  const active = PREVIEW_ITEMS.find((item) => item.id === selectedId) ?? PREVIEW_ITEMS[1]!

  return (
    <div
      className="overflow-hidden rounded-[14px] border border-forest-line/70 bg-paper text-ink shadow-[var(--shadow-hero-stage)]"
      aria-label="Interactive preview of evidence-linked requirement review"
    >
      {/* Window chrome */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-desk px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-2 text-[12px] font-semibold text-ink">
          <Link2 className="h-3.5 w-3.5 text-olive" strokeWidth={1.75} aria-hidden="true" />
          <span>Briar &amp; Crumb Bakery</span>
        </div>
        <span className="font-mono-data text-[11px] font-medium text-ink-muted">
          Sample folio · UTF-16 linked
        </span>
      </div>

      {/* Miniature split folio */}
      <div className="grid divide-y divide-border md:grid-cols-12 md:divide-x md:divide-y-0">
        {/* Left: raw client text excerpt */}
        <div className="min-w-0 bg-paper p-5 sm:p-6 md:col-span-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-ink-secondary">
              Original client request
            </span>
            <span className="font-mono-data text-[11px] text-ink-muted">Unchanged</span>
          </div>

          <p className="editorial-quote text-[15px] leading-[1.74] text-ink-secondary">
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
              aria-pressed={active.id === 'R-01'}
              className={`evidence-span evidence-span-confirmed cursor-pointer text-ink ${
                active.id === 'R-01' ? 'font-medium' : ''
              }`}
              data-active={active.id === 'R-01'}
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
              aria-pressed={active.id === 'R-07'}
              className={`evidence-span evidence-span-unclear cursor-pointer text-ink ${
                active.id === 'R-07' ? 'font-medium' : ''
              }`}
              data-active={active.id === 'R-07'}
            >
              live ASAP, maybe before the autumn market rush in a few weeks
            </span>
            . Our budget is tight so we&rsquo;d prefer keeping things affordable.&rdquo;
          </p>

          <p className="mt-4 border-t border-border pt-3 text-[12px] text-ink-muted">
            Select a highlighted phrase or requirement row to inspect its source link.
          </p>
        </div>

        {/* Right: extracted requirement cards */}
        <div className="min-w-0 bg-sage-tint p-3.5 sm:p-4 md:col-span-6">
          <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
            <span className="text-[12px] font-semibold text-ink-secondary">
              Extracted requirements
            </span>
            <span className="font-mono-data text-[11px] text-ink-muted">3 shown / 14</span>
          </div>

          <div className="flex flex-col gap-2.5">
            {PREVIEW_ITEMS.map((item) => {
              const isSelected = item.id === active.id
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
                  className={`relative w-full rounded-[9px] border p-3 text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.99] ${
                    isSelected
                      ? 'border-olive bg-surface shadow-[var(--shadow-sheet)]'
                      : 'border-border/80 bg-surface/85 hover:border-border-strong hover:bg-surface'
                  }`}
                >
                  {isSelected ? (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-2.5 left-0 top-2.5 w-[2.5px] rounded-r bg-brass"
                    />
                  ) : null}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="font-mono-data shrink-0 text-[11px] font-medium text-ink-muted">
                        {item.id}
                      </span>
                      <span className="truncate text-[13px] font-semibold text-ink">
                        {item.title}
                      </span>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold whitespace-nowrap ${tone}`}
                    >
                      <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      {statusText}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] leading-snug text-ink-secondary">{item.note}</p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
                    <span className="font-mono-data">
                      {item.status === 'missing'
                        ? 'Origin: Domain rule'
                        : `Offsets ${item.offsetLabel}`}
                    </span>
                    {isSelected ? (
                      <span className="font-semibold text-olive">Selected</span>
                    ) : null}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

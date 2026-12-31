import { useState } from 'react'
import {
  ArrowRight,
  ClipboardCheck,
  FileSearch,
  FlaskConical,
  GitCompare,
  Mic,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ReadinessGauge } from '../../components/ReadinessGauge'
import { useI18n } from '../../i18n/useI18n'

type ModuleKey = 'resolve' | 'voicetrace' | 'recommend' | 'whatif' | 'scopeguard'

/**
 * Interactive 5-module editorial showcase on the Landing page.
 * Uses strictly illustrative sample values — ZERO external AI calls.
 */
export function ModulesShowcase() {
  const { t } = useI18n()
  const [active, setActive] = useState<ModuleKey>('resolve')

  const modules: Array<{
    key: ModuleKey
    index: string
    to: string
    icon: typeof FileSearch
    title: string
    body: string
    meta: string
    cta: string
  }> = [
    {
      key: 'resolve',
      index: '01',
      to: '/intelligence',
      icon: FileSearch,
      title: t.landing.modResolveTitle,
      body: t.landing.modResolveBody,
      meta: 'Deterministic engine',
      cta: 'Open Resolve',
    },
    {
      key: 'voicetrace',
      index: '02',
      to: '/request',
      icon: Mic,
      title: t.landing.modVoiceTitle,
      body: t.landing.modVoiceBody,
      meta: 'EN only · human eval pending',
      cta: 'Open VoiceTrace',
    },
    {
      key: 'recommend',
      index: '03',
      to: '/recommendations',
      icon: ClipboardCheck,
      title: t.landing.modRecommendTitle,
      body: t.landing.modRecommendBody,
      meta: 'Approval-gated ReRPA',
      cta: 'Open Recommend',
    },
    {
      key: 'whatif',
      index: '04',
      to: '/what-if',
      icon: FlaskConical,
      title: t.landing.modWhatIfTitle,
      body: t.landing.modWhatIfBody,
      meta: 'Zero AI calls',
      cta: 'Open What-If Lab',
    },
    {
      key: 'scopeguard',
      index: '05',
      to: '/scopeguard',
      icon: GitCompare,
      title: t.landing.modScopeGuardTitle,
      body: t.landing.modScopeGuardBody,
      meta: 'Session versions (max 10)',
      cta: 'Open ScopeGuard',
    },
  ]

  const current = modules.find((m) => m.key === active) ?? modules[0]!

  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:items-stretch">
      {/* Left interactive index rail */}
      <div className="flex flex-col justify-between lg:col-span-5">
        <div role="tablist" aria-label="BriefReady intelligence modules" className="divide-y divide-border border-y border-border">
          {modules.map(({ key, index, icon: Icon, title, meta }) => {
            const isSelected = key === active
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActive(key)}
                className={`group flex w-full items-center justify-between gap-3 px-3 py-4 text-left transition-[background-color,color] duration-200 ${
                  isSelected
                    ? 'bg-forest text-forest-ink'
                    : 'bg-transparent text-ink hover:bg-sage-soft/65'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`font-mono-data text-[12px] ${
                      isSelected ? 'text-brass-bright' : 'text-ink-muted'
                    }`}
                  >
                    {index}
                  </span>
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isSelected ? 'text-brass-bright' : 'text-olive'}`}
                    strokeWidth={1.65}
                    aria-hidden="true"
                  />
                  <span className="truncate text-[15px] font-semibold">{title}</span>
                </div>
                <span
                  className={`hidden shrink-0 text-[11.5px] sm:inline ${
                    isSelected ? 'text-forest-muted' : 'text-ink-muted'
                  }`}
                >
                  {meta}
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 px-1">
          <p className="max-w-sm text-[13.5px] leading-relaxed text-ink-secondary">
            {current.body}
          </p>
          <Link
            to={current.to}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] border border-border-strong bg-surface px-3.5 text-[13px] font-medium text-ink transition-[background-color,transform] duration-150 hover:bg-sage-soft active:scale-[0.98]"
          >
            <span>{current.cta}</span>
            <ArrowRight className="h-3.5 w-3.5 text-olive" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Right rich live visual stage */}
      <div className="min-w-0 lg:col-span-7">
        <div
          key={current.key}
          className="showcase-swap flex h-full min-h-[340px] flex-col justify-between overflow-hidden rounded-[14px] border border-forest-line bg-forest p-6 text-forest-ink shadow-[var(--shadow-folio)] sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-forest-line pb-4">
            <span className="font-mono-data text-[12px] text-brass-bright">
              {current.index} · {current.title}
            </span>
            <span className="text-[11.5px] text-forest-muted">
              Illustrative sample view
            </span>
          </div>

          {current.key === 'resolve' ? (
            <div className="my-auto grid items-center gap-6 py-6 sm:grid-cols-12">
              <div className="flex justify-center sm:col-span-5">
                <ReadinessGauge score={44} dark size={168} label="PRS · Slide 6" />
              </div>
              <div className="space-y-4 sm:col-span-7">
                <div>
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="text-forest-ink">Confirmed weight (sᵢ = 1)</span>
                    <span className="font-mono-data text-forest-muted">12 / 27</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-forest-elevated">
                    <div className="bar-grow h-full w-[44.4%] rounded-full bg-[#7fd196]" />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="text-forest-ink">Missing &amp; unclear (sᵢ = 0)</span>
                    <span className="font-mono-data text-forest-muted">15 / 27</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-forest-elevated">
                    <div className="bar-grow h-full w-[55.6%] rounded-full bg-brass-bright" />
                  </div>
                </div>
                <p className="border-t border-forest-line pt-3 font-mono-data text-[11.5px] text-forest-muted">
                  RRPA · P = 0.4C + 0.35D + 0.25R · NetworkX A → B
                </p>
              </div>
            </div>
          ) : null}

          {current.key === 'voicetrace' ? (
            <div className="my-auto space-y-5 py-6">
              <div className="flex items-center justify-between font-mono-data text-[12px] text-forest-muted">
                <span>SEG-001 · 0:00.0–0:06.4</span>
                <span className="text-brass-bright">whisper-large-v3-turbo (EN)</span>
              </div>
              {/* Stylized static illustrative segment bar timeline (labeled sample) */}
              <div className="grid grid-cols-12 items-end gap-1.5" aria-hidden="true">
                {[36, 54, 72, 46, 88, 66, 94, 58, 76, 42, 68, 52].map((h, i) => (
                  <div
                    key={i}
                    className={`rounded-[3px] ${i >= 4 && i <= 7 ? 'bg-brass-bright' : 'bg-sage/45'}`}
                    style={{ height: `${Math.round(h * 0.72)}px` }}
                  />
                ))}
              </div>
              <p className="editorial-quote text-[18px] leading-[1.55] text-forest-ink">
                &ldquo;We need an online handmade furniture store for 300 products with Razorpay checkout.&rdquo;
              </p>
              <p className="font-mono-data text-[11.5px] text-forest-muted">
                Immutable transcript vs editable revision · Human accent eval pending (BLK-01)
              </p>
            </div>
          ) : null}

          {current.key === 'recommend' ? (
            <div className="my-auto space-y-4 py-6">
              {[
                { id: 'REC-01', name: 'Order confirmation email template', score: 78.6, w: '78.6%' },
                { id: 'REC-02', name: 'Automated WebP image compression', score: 71.3, w: '71.3%' },
                { id: 'REC-03', name: 'GST-compliant PDF invoice receipt', score: 68.4, w: '68.4%' },
              ].map((rec) => (
                <div key={rec.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span>
                      <span className="font-mono-data mr-2 text-brass-bright">{rec.id}</span>
                      <span className="font-medium text-forest-ink">{rec.name}</span>
                    </span>
                    <span className="font-mono-data text-forest-ink">{rec.score.toFixed(1)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-forest-elevated">
                    <div className="bar-grow h-full rounded-full bg-sage" style={{ width: rec.w }} />
                  </div>
                </div>
              ))}
              <p className="border-t border-forest-line pt-3 font-mono-data text-[11.5px] text-forest-muted">
                ReRPA = 100 × (0.30V + 0.25F + 0.20R + 0.15D + 0.10(1−E)) · Unapproved stays outside PRS
              </p>
            </div>
          ) : null}

          {current.key === 'whatif' ? (
            <div className="my-auto space-y-5 py-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-[10px] border border-forest-line bg-forest-elevated p-4">
                  <span className="block text-[11.5px] text-forest-muted">Actual PRS</span>
                  <span className="editorial-title mt-1 block tabular-nums text-[32px] leading-none text-forest-ink">44.4%</span>
                </div>
                <div className="rounded-[10px] border border-dashed border-brass-bright/70 bg-forest-elevated/80 p-4">
                  <span className="block text-[11.5px] text-brass-bright">Simulated PRS</span>
                  <span className="editorial-title mt-1 block tabular-nums text-[32px] leading-none text-brass-bright">74.1%</span>
                </div>
                <div className="rounded-[10px] border border-forest-line bg-forest-elevated p-4">
                  <span className="block text-[11.5px] text-forest-muted">Potential Δ</span>
                  <span className="editorial-title mt-1 block tabular-nums text-[32px] leading-none text-[#8dd8a1]">+29.7</span>
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="relative h-3 overflow-hidden rounded-full bg-forest-elevated">
                  <div className="h-full w-[44.4%] bg-sage/55" />
                  <div className="bar-grow absolute inset-y-0 left-[44.4%] w-[29.7%] bg-brass-bright" />
                </div>
                <p className="font-mono-data text-[11.5px] text-forest-muted">
                  Exact rational ceiling · Bitmask branch-and-bound (pool ≤ 12) · Zero AI calls
                </p>
              </div>
            </div>
          ) : null}

          {current.key === 'scopeguard' ? (
            <div className="my-auto space-y-5 py-6">
              <div className="flex flex-wrap items-center gap-3 font-mono-data text-[12px]">
                <span className="rounded-[6px] border border-forest-line bg-forest-elevated px-2.5 py-1 text-forest-ink">V1 Baseline</span>
                <span className="text-brass-bright">→</span>
                <span className="rounded-[6px] border border-brass-bright/65 bg-forest-elevated px-2.5 py-1 text-brass-bright">V2 Approved</span>
                <span className="text-forest-muted">→</span>
                <span className="rounded-[6px] border border-dashed border-forest-line px-2.5 py-1 text-forest-muted">V3 Restored</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-[10px] border border-forest-line bg-forest-elevated p-4">
                  <span className="block text-[11.5px] text-forest-muted">Scope Change Exposure (SCE)</span>
                  <span className="editorial-title mt-1 block tabular-nums text-[34px] leading-none text-brass-bright">23.3%</span>
                  <span className="font-mono-data mt-1 block text-[11.5px] text-forest-muted">7 / 30 union weight</span>
                </div>
                <div className="rounded-[10px] border border-forest-line bg-forest-elevated p-4">
                  <span className="block text-[11.5px] text-forest-muted">Dependency Blast Radius</span>
                  <span className="editorial-title mt-1 block tabular-nums text-[34px] leading-none text-forest-ink">3</span>
                  <span className="font-mono-data mt-1 block text-[11.5px] text-forest-muted">Unique downstream nodes</span>
                </div>
              </div>
              <p className="font-mono-data text-[11.5px] text-forest-muted">
                Partial update protects omissions · Independent-graph DBR · Non-destructive restore
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-forest-line pt-3.5 font-mono-data text-[11px] text-forest-muted">
            <span>Shared canonical AnalysisResult</span>
            <span>No mock substitution in live mode</span>
          </div>
        </div>
      </div>
    </div>
  )
}

import { motion } from 'framer-motion'
import {
  ArrowUpRight,
  ClipboardCheck,
  FileSearch,
  FlaskConical,
  GitCompare,
  Mic,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ReadinessGauge } from '../../components/ReadinessGauge'
import { useI18n } from '../../i18n/useI18n'

const VIEWPORT_OPTS = { once: true, amount: 0.15 } as const

/**
 * Asymmetric 2-row architectural bento showcasing BriefReady's five real
 * intelligence layers. Selective Obsidian contrast appears strictly on VoiceTrace.
 */
export function ModulesBento() {
  const { t } = useI18n()

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Row 1, Left (7 cols) — Resolve flagship card */}
      <motion.div
        initial={{ opacity: 0.92, y: 20, scale: 0.988 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={VIEWPORT_OPTS}
        transition={{ duration: 0.54, ease: [0.16, 1, 0.3, 1] }}
        className="group lg:col-span-7"
      >
        <Link
          to="/intelligence"
          className="flex h-full flex-col justify-between rounded-[20px] border border-border bg-white p-6 shadow-[var(--shadow-sheet)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[var(--shadow-folio)] sm:p-8"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="max-w-md">
              <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-sage text-olive">
                <FileSearch className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <h3 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">
                {t.landing.modResolveTitle}
              </h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-ink-secondary">
                {t.landing.modResolveBody}
              </p>
            </div>
            <ArrowUpRight
              className="h-5 w-5 shrink-0 text-ink-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-olive"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>

          <div className="mt-8 grid items-center gap-6 rounded-[14px] border border-border bg-cream/70 p-5 sm:grid-cols-12">
            <div className="flex justify-center sm:col-span-5">
              <ReadinessGauge score={44} size={136} label="Sample PRS" />
            </div>
            <div className="space-y-3 sm:col-span-7">
              <div>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-ink">Confirmed weight (sᵢ = 1)</span>
                  <span className="font-mono-data text-ink-muted">12 / 27</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-border">
                  <div className="bar-grow h-full w-[44.4%] rounded-full bg-olive" />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-ink">Missing &amp; unclear (sᵢ = 0)</span>
                  <span className="font-mono-data text-ink-muted">15 / 27</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-border">
                  <div className="bar-grow h-full w-[55.6%] rounded-full bg-forest" />
                </div>
              </div>
              <p className="font-mono-data pt-1 text-[11px] text-ink-muted">
                RRPA · P = 0.4C + 0.35D + 0.25R
              </p>
            </div>
          </div>
        </Link>
      </motion.div>

      {/* Row 1, Right (5 cols) — Selective Obsidian VoiceTrace studio card */}
      <motion.div
        initial={{ opacity: 0.92, y: 20, scale: 0.988 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={VIEWPORT_OPTS}
        transition={{ duration: 0.54, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
        className="group lg:col-span-5"
      >
        <Link
          to="/request"
          className="forest-band drafting-grid-dark flex h-full flex-col justify-between rounded-[20px] border border-forest-line bg-forest p-6 text-forest-ink shadow-[var(--shadow-folio)] transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-brass-bright/50 sm:p-8"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-forest-elevated text-brass-bright">
                <Mic className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <h3 className="text-[22px] font-semibold tracking-[-0.02em] text-white">
                {t.landing.modVoiceTitle}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-forest-muted">
                {t.landing.modVoiceBody}
              </p>
            </div>
            <ArrowUpRight
              className="h-5 w-5 shrink-0 text-forest-muted transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brass-bright"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>

          <div className="mt-8 space-y-4 rounded-[14px] border border-forest-line bg-forest-elevated/90 p-4">
            <div className="flex items-center justify-between gap-2 font-mono-data text-[11px]">
              <span className="text-brass-bright">SEG-001 · 0:00–0:06.4</span>
              <span className="text-forest-muted">EN only</span>
            </div>
            <div className="grid grid-cols-12 items-end gap-1" aria-hidden="true">
              {[34, 52, 70, 44, 86, 62, 92, 54, 74, 42, 66, 48].map((h, i) => (
                <div
                  key={i}
                  className={`rounded-[3px] ${
                    i >= 4 && i <= 7 ? 'bg-brass-bright' : 'bg-white/25'
                  }`}
                  style={{ height: `${Math.round(h * 0.48)}px` }}
                />
              ))}
            </div>
            <p className="editorial-serif text-[20px] leading-[1.35] text-white">
              &ldquo;Online furniture store for 300 products with Razorpay checkout.&rdquo;
            </p>
            <p className="font-mono-data text-[10.5px] text-forest-muted">
              whisper-large-v3-turbo · Human eval pending (BLK-01)
            </p>
          </div>
        </Link>
      </motion.div>

      {/* Row 2 — Three crisp light editorial cards */}
      <motion.div
        initial={{ opacity: 0.92, y: 20, scale: 0.988 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={VIEWPORT_OPTS}
        transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        className="group lg:col-span-4"
      >
        <Link
          to="/recommendations"
          className="flex h-full flex-col justify-between rounded-[20px] border border-border bg-white p-6 shadow-[var(--shadow-sheet)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[var(--shadow-folio)]"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-sage text-olive">
                <ClipboardCheck className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <ArrowUpRight className="h-4.5 w-4.5 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-olive" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink">
              {t.landing.modRecommendTitle}
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-secondary">
              {t.landing.modRecommendBody}
            </p>
          </div>

          <div className="mt-6 space-y-2.5 border-t border-border pt-4">
            {[
              { id: 'REC-01', score: '78.6', w: '78.6%' },
              { id: 'REC-02', score: '71.3', w: '71.3%' },
            ].map((rec) => (
              <div key={rec.id}>
                <div className="flex justify-between font-mono-data text-[11px]">
                  <span className="text-ink-muted">{rec.id}</span>
                  <span className="font-medium text-ink">{rec.score}</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sage-soft">
                  <div className="bar-grow h-full rounded-full bg-olive" style={{ width: rec.w }} />
                </div>
              </div>
            ))}
          </div>
        </Link>
      </motion.div>

      <motion.div
        initial={{ opacity: 0.92, y: 20, scale: 0.988 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={VIEWPORT_OPTS}
        transition={{ duration: 0.5, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
        className="group lg:col-span-4"
      >
        <Link
          to="/what-if"
          className="flex h-full flex-col justify-between rounded-[20px] border border-border bg-white p-6 shadow-[var(--shadow-sheet)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[var(--shadow-folio)]"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-sage text-olive">
                <FlaskConical className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <ArrowUpRight className="h-4.5 w-4.5 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-olive" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink">
              {t.landing.modWhatIfTitle}
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-secondary">
              {t.landing.modWhatIfBody}
            </p>
          </div>

          <div className="mt-6 space-y-2 border-t border-border pt-4">
            <div className="flex items-baseline justify-between font-mono-data text-[12px]">
              <span className="text-ink-muted">44.4% → <strong className="text-olive">74.1%</strong></span>
              <span className="font-semibold text-confirmed-ink">+29.7 pts</span>
            </div>
            <div className="relative h-2 overflow-hidden rounded-full bg-sage-soft">
              <div className="h-full w-[44.4%] bg-forest" />
              <div className="bar-grow absolute inset-y-0 left-[44.4%] w-[29.7%] bg-olive" />
            </div>
            <p className="font-mono-data text-[10.5px] text-ink-muted">Zero external AI calls</p>
          </div>
        </Link>
      </motion.div>

      <motion.div
        initial={{ opacity: 0.92, y: 20, scale: 0.988 }}
        whileInView={{ opacity: 1, y: 0, scale: 1 }}
        viewport={VIEWPORT_OPTS}
        transition={{ duration: 0.5, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="group lg:col-span-4"
      >
        <Link
          to="/scopeguard"
          className="flex h-full flex-col justify-between rounded-[20px] border border-border bg-white p-6 shadow-[var(--shadow-sheet)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-[var(--shadow-folio)]"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <div className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-sage text-olive">
                <GitCompare className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <ArrowUpRight className="h-4.5 w-4.5 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-olive" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-ink">
              {t.landing.modScopeGuardTitle}
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-secondary">
              {t.landing.modScopeGuardBody}
            </p>
          </div>

          <div className="mt-6 border-t border-border pt-4">
            <div className="flex items-center gap-2 font-mono-data text-[11px]">
              <span className="rounded-full border border-border bg-cream px-2.5 py-0.5 text-ink-secondary">V1</span>
              <span className="h-px flex-1 bg-border-strong" aria-hidden="true" />
              <span className="rounded-full border border-olive bg-sage px-2.5 py-0.5 font-medium text-olive">V2</span>
              <span className="h-px flex-1 border-t border-dashed border-border-strong" aria-hidden="true" />
              <span className="rounded-full border border-dashed border-border-strong px-2.5 py-0.5 text-ink-muted">V3</span>
            </div>
            <p className="font-mono-data mt-2.5 text-[11px] text-ink-muted">
              SCE 23.3% · DBR 3 downstream
            </p>
          </div>
        </Link>
      </motion.div>
    </div>
  )
}

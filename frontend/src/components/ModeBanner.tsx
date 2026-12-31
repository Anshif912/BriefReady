import { CheckCircle2, FlaskConical, ShieldAlert } from 'lucide-react'
import { useI18n } from '../i18n/useI18n'
import type { AIProvider, AnalysisMetadata, AnalysisMode } from '../types/briefready'

interface ModeBannerProps {
  mode: AnalysisMode
  provider?: AIProvider
  metadata?: AnalysisMetadata | null
  degraded?: boolean
  degradedMessage?: string | null
  compact?: boolean
}

const PROVIDER_DISPLAY: Record<AIProvider, string> = {
  none_sample: 'Sample fixture',
  gemini: 'Google Gemini',
  groq: 'Groq Cloud',
  deterministic_rules: 'Deterministic Python rules',
}

export function ModeBanner({
  mode,
  provider,
  metadata,
  degraded = false,
  degradedMessage,
  compact = false,
}: ModeBannerProps) {
  const { t } = useI18n()
  const padClass = compact ? 'px-3.5 py-2.5 text-[13px]' : 'px-4 py-3 text-[13px]'

  if (degraded || mode === 'rule_based') {
    return (
      <div
        role="status"
        className={`flex items-start gap-3 rounded-[10px] border border-unclear-border bg-unclear-bg text-ink ${padClass}`}
      >
        <ShieldAlert
          className="mt-0.5 h-4 w-4 shrink-0 text-unclear-ink"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <div className="min-w-0 leading-relaxed">
          <span className="font-semibold text-unclear-ink">{t.status.modeRule}</span>
          <span className="text-ink-secondary">
            {' — '}
            {degradedMessage ??
              'External AI providers were unavailable or unconfigured. BriefReady used deterministic Python rules and checklists; results have lower semantic coverage than live AI analysis and require human review.'}
          </span>
          {metadata ? (
            <p className="mt-1 tabular-nums text-[12px] text-ink-muted">
              Provider: {PROVIDER_DISPLAY[provider ?? 'deterministic_rules']}
              {metadata.fallbackUsed ? ' (fallback used)' : ''} ·{' '}
              {metadata.processingDurationMs} ms · Evidence verified (UTF-16)
            </p>
          ) : null}
        </div>
      </div>
    )
  }

  if (mode === 'sample') {
    return (
      <div
        role="note"
        className={`flex items-start gap-3 rounded-[10px] border border-border-strong bg-sage-soft text-ink ${padClass}`}
      >
        <FlaskConical
          className="mt-0.5 h-4 w-4 shrink-0 text-olive"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <div className="min-w-0 leading-relaxed">
          <span className="font-semibold text-ink">{t.status.modeSample}</span>
          <span className="text-ink-secondary">
            {' — '}
            Showing the pre-authored Briar &amp; Crumb Bakery case study. Submit any project
            request on the Request screen to run the live multi-provider extraction backend.
          </span>
        </div>
      </div>
    )
  }

  return (
    <div
      role="note"
      className={`flex items-start gap-3 rounded-[10px] border border-confirmed-border bg-confirmed-bg text-ink ${padClass}`}
    >
      <CheckCircle2
        className="mt-0.5 h-4 w-4 shrink-0 text-confirmed-ink"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <div className="min-w-0 leading-relaxed">
        <span className="font-semibold text-confirmed-ink">{t.status.modeAi}</span>
        <span className="text-ink-secondary">
          {' — '}
          Extracted via {provider ? PROVIDER_DISPLAY[provider] : 'configured AI provider'}
          {metadata?.modelUsed ? ` (${metadata.modelUsed})` : ''}.
          {metadata?.fallbackUsed
            ? ' Secondary provider fallback was used.'
            : ''}{' '}
          Verify every highlighted quote against the unchanged client request.
        </span>
        {metadata ? (
          <p className="mt-1 tabular-nums text-[12px] text-ink-muted">
            Duration: {metadata.processingDurationMs} ms · Prompt: {metadata.promptVersion} ·{' '}
            {metadata.capabilities.readinessScoring === 'deterministic_prs_v1'
              ? 'BriefReady Resolve active (PRS + RRPA + NetworkX)'
              : 'Readiness & RRPA scoring pending'}
          </p>
        ) : null}
      </div>
    </div>
  )
}

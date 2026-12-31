import {
  AlertTriangle,
  CheckCircle2,
  CircleSlash,
  Cpu,
  FlaskConical,
  ShieldAlert,
} from 'lucide-react'
import {
  ANALYSIS_MODE_LABELS,
  PRIORITY_LABELS,
  STATUS_LABELS,
  type AnalysisMode,
  type PriorityTier,
  type RequirementStatus,
} from '../types/briefready'

export function StatusBadge({
  status,
  compact = false,
}: {
  status: RequirementStatus
  compact?: boolean
}) {
  const styles: Record<RequirementStatus, string> = {
    confirmed: 'bg-confirmed-bg text-confirmed-ink border-confirmed-border',
    unclear: 'bg-unclear-bg text-unclear-ink border-unclear-border',
    missing: 'bg-missing-bg text-missing-ink border-missing-border',
  }

  const Icon =
    status === 'confirmed'
      ? CheckCircle2
      : status === 'unclear'
        ? AlertTriangle
        : CircleSlash

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-[5px] border font-medium leading-none whitespace-nowrap ${
        compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-[12px]'
      } ${styles[status]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{STATUS_LABELS[status]}</span>
    </span>
  )
}

export function PriorityBadge({ tier }: { tier: PriorityTier }) {
  const styles: Record<PriorityTier, string> = {
    critical: 'bg-missing-bg text-missing-ink border-missing-border',
    high: 'bg-unclear-bg text-unclear-ink border-unclear-border',
    medium: 'bg-sage-soft text-ink-secondary border-border-strong',
    low: 'bg-surface text-ink-muted border-border',
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-[5px] border px-2 py-1 text-[11px] font-medium leading-none whitespace-nowrap ${styles[tier]}`}
    >
      {PRIORITY_LABELS[tier]} priority
    </span>
  )
}

export function AnalysisModeBadge({ mode }: { mode: AnalysisMode }) {
  const styles: Record<AnalysisMode, string> = {
    sample: 'bg-sage-soft text-ink-secondary border-border-strong',
    ai_assisted: 'bg-confirmed-bg text-confirmed-ink border-confirmed-border',
    rule_based: 'bg-unclear-bg text-unclear-ink border-unclear-border',
  }

  const Icon =
    mode === 'sample' ? FlaskConical : mode === 'ai_assisted' ? Cpu : ShieldAlert

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-[5px] border px-2.5 py-1 text-[12px] font-medium leading-none whitespace-nowrap ${styles[mode]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{ANALYSIS_MODE_LABELS[mode]}</span>
    </span>
  )
}

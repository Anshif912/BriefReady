import { AlertTriangle, ArrowUpRight, Quote } from 'lucide-react'
import { Link } from 'react-router-dom'
import { StatusBadge } from '../../components/StatusBadge'
import { AudioEvidencePlayer } from '../voicetrace/AudioEvidencePlayer'
import { useI18n } from '../../i18n/useI18n'
import { CATEGORY_LABELS, type Requirement } from '../../types/briefready'

interface RequirementCardProps {
  requirement: Requirement
  isActive: boolean
  onSelect: (id: string) => void
  audioUrl?: string | null
  audioDeleted?: boolean
}

export function RequirementCard({
  requirement,
  isActive,
  onSelect,
  audioUrl = null,
  audioDeleted = false,
}: RequirementCardProps) {
  const { t } = useI18n()
  const hasEvidence = requirement.status !== 'missing' && requirement.evidence.length > 0

  return (
    <article
      className={`rounded-[10px] border bg-surface transition-[border-color,background-color,box-shadow] duration-150 ${
        isActive
          ? 'border-olive shadow-[var(--shadow-sheet)] ring-1 ring-olive/20'
          : 'border-border hover:border-border-strong'
      }`}
    >
      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-ink-muted">
              <span className="tabular-nums font-semibold text-olive">
                {requirement.id}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-ink-secondary">
                {CATEGORY_LABELS[requirement.category]}
              </span>
              {requirement.importanceWeight ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    title={requirement.weightReason ?? 'Importance weight'}
                    className="tabular-nums"
                  >
                    w = {requirement.importanceWeight}/5
                  </span>
                </>
              ) : null}
              {requirement.isCriticalBlocker ? (
                <span className="rounded-[5px] border border-missing-border bg-missing-bg px-2 py-0.5 text-[11px] font-medium text-missing-ink">
                  Critical blocker
                </span>
              ) : null}
            </div>
            <h3 className="mt-1.5 text-[15px] font-semibold leading-snug text-ink">
              <button
                type="button"
                onClick={() => onSelect(requirement.id)}
                aria-pressed={isActive}
                className="text-left hover:underline hover:decoration-border-strong hover:underline-offset-2 focus-visible:outline-offset-2"
              >
                {requirement.title}
              </button>
            </h3>
          </div>
          <StatusBadge status={requirement.status} />
        </div>

        <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-secondary">
          {requirement.description}
        </p>

        {/* Evidence block — archival left-rule blockquote, strictly omitted for Missing requirements */}
        {hasEvidence ? (
          <div className="mt-3.5 border-l-2 border-olive/45 bg-cream/40 py-2.5 pl-4 pr-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-ink-muted">
              <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
                <Quote className="h-3.5 w-3.5 text-olive" strokeWidth={1.65} aria-hidden="true" />
                {t.review.supportingPhrase}
              </span>
              <span className="tabular-nums">
                Offsets {requirement.evidence[0]!.startOffset}–{requirement.evidence[0]!.endOffset}
              </span>
            </div>
            <blockquote className="editorial-quote mt-1.5 text-[14px] leading-[1.65] text-ink">
              &ldquo;{requirement.evidence[0]!.quote}&rdquo;
            </blockquote>
            {requirement.evidence[0]!.supportCheck &&
            requirement.evidence[0]!.supportCheck !== 'supported' &&
            requirement.evidence[0]!.note ? (
              <p className="mt-1.5 text-[11.5px] font-medium text-unclear-ink">
                {requirement.evidence[0]!.note}
              </p>
            ) : null}
            {requirement.audioEvidence && requirement.audioEvidence.length > 0
              ? requirement.audioEvidence.map((ae) => (
                  <AudioEvidencePlayer
                    key={`${ae.requirementId}-${ae.evidenceId}`}
                    alignment={ae}
                    audioUrl={audioUrl}
                    audioDeleted={audioDeleted}
                  />
                ))
              : null}
          </div>
        ) : requirement.status === 'missing' ? (
          <div className="mt-3.5 rounded-[8px] border border-dashed border-missing-border bg-missing-bg/45 px-3.5 py-2.5 text-[12.5px] text-ink-secondary">
            <span className="font-medium text-missing-ink">{t.review.noEvidenceMissing}</span>{' '}
            {requirement.origin === 'ai_gap'
              ? `${t.review.aiGapNote} (${requirement.missingRuleSource ?? 'absent from source text'}).`
              : requirement.missingRuleSource
                ? `${t.review.domainRuleNote} (${requirement.missingRuleSource}).`
                : 'Essential detail absent from source text.'}
          </div>
        ) : null}

        {/* Separate provenance block for client clarification answers */}
        {requirement.clarificationAnswer ? (
          <div className="mt-3 rounded-[8px] border border-confirmed-border bg-confirmed-bg/45 px-3.5 py-2.5 text-[12.5px]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-confirmed-ink">
              <span className="font-semibold">{t.review.clientClarificationTitle}</span>
              <span>
                {requirement.clarificationAnswer.humanConfirmed &&
                requirement.clarificationAnswer.specificEnough
                  ? t.review.verified
                  : t.review.pendingConfirmation}
              </span>
            </div>
            <p className="mt-1 text-ink">{requirement.clarificationAnswer.text}</p>
          </div>
        ) : null}

        {/* Ambiguity terms */}
        {requirement.ambiguityFlags.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-unclear-ink">
              <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {t.review.ambiguousWording}
            </span>
            {requirement.ambiguityFlags.map((term) => (
              <span
                key={term}
                className="rounded-[5px] border border-unclear-border bg-unclear-bg px-2 py-0.5 text-[11.5px] font-medium text-unclear-ink"
              >
                &ldquo;{term}&rdquo;
              </span>
            ))}
          </div>
        ) : null}

        <p className="mt-3 text-[13px] leading-relaxed text-ink-muted">
          <span className="font-medium text-ink-secondary">{t.review.reviewNote} </span>
          {requirement.explanation}
        </p>

        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/80 pt-3">
          <button
            type="button"
            onClick={() => onSelect(requirement.id)}
            className="text-[12.5px] font-medium text-olive hover:underline hover:underline-offset-2"
          >
            {isActive
              ? hasEvidence
                ? t.review.highlightedState
                : t.review.selectedNoQuote
              : hasEvidence
                ? t.review.highlightAction
                : t.review.inspectAction}
          </button>

          {requirement.relatedQuestionId ? (
            <Link
              to={`/clarification#${requirement.relatedQuestionId}`}
              className="inline-flex items-center gap-1 text-[12.5px] font-medium text-ink-secondary hover:text-ink hover:underline hover:underline-offset-2"
            >
              <span>{t.review.relatedQuestion} {requirement.relatedQuestionId}</span>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          ) : (
            <span className="text-[12px] text-ink-muted">{t.review.noQuestion}</span>
          )}
        </div>
      </div>
    </article>
  )
}

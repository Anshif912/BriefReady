import { useEffect, useRef } from 'react'
import { FileText } from 'lucide-react'
import { useI18n } from '../../i18n/useI18n'
import type { Requirement } from '../../types/briefready'
import { buildTextSegments } from '../../utils/evidence'

interface OriginalRequestPaneProps {
  rawText: string
  projectName: string
  requirements: Requirement[]
  activeRequirementId: string | null
  onSelectRequirement: (id: string) => void
}

export function OriginalRequestPane({
  rawText,
  projectName,
  requirements,
  activeRequirementId,
  onSelectRequirement,
}: OriginalRequestPaneProps) {
  const { t } = useI18n()
  const containerRef = useRef<HTMLDivElement>(null)
  const segments = buildTextSegments(rawText, requirements, activeRequirementId)
  const activeReq = requirements.find((r) => r.id === activeRequirementId) ?? null
  const activeEvidence = activeReq?.evidence[0] ?? null

  useEffect(() => {
    if (!activeRequirementId || !containerRef.current) return
    const target = containerRef.current.querySelector<HTMLElement>(
      `[data-requirement-id="${activeRequirementId}"]`,
    )
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [activeRequirementId])

  return (
    <section
      aria-label="Original client request"
      className="flex flex-col overflow-hidden rounded-[12px] border border-border-strong bg-paper shadow-[var(--shadow-folio)] lg:sticky lg:top-[124px] lg:max-h-[calc(100vh-148px)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-desk px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-olive" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="truncate text-[14px] font-semibold text-ink">{t.review.originalHeading}</h2>
        </div>
        <span className="font-mono-data text-[11.5px] text-ink-muted">
          {t.review.unchanged} · {rawText.length.toLocaleString()} chars
        </span>
      </div>

      {/* Document metadata strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-sage-tint/80 px-5 py-2 text-[12px] text-ink-muted">
        <span className="truncate font-medium text-ink-secondary">{projectName}</span>
        {activeReq ? (
          activeReq.status === 'missing' ? (
            <span className="font-medium text-missing-ink">
              {activeReq.id}: no source quote (missing requirement)
            </span>
          ) : activeEvidence ? (
            <span className="font-mono-data font-medium text-olive">
              {activeReq.id} offsets {activeEvidence.startOffset}–{activeEvidence.endOffset}
            </span>
          ) : null
        ) : null}
      </div>

      {/* Verbatim text rendered strictly as safe React text nodes */}
      <div
        ref={containerRef}
        className="editorial-quote overflow-y-auto px-5 py-6 text-[15.25px] leading-[1.82] text-ink sm:px-6"
      >
        <div className="whitespace-pre-wrap break-words">
          {segments.map((seg) => {
            if (!seg.requirementId || !seg.status) {
              return <span key={seg.key}>{seg.text}</span>
            }

            const variantClass =
              seg.status === 'confirmed'
                ? 'evidence-span-confirmed'
                : 'evidence-span-unclear'

            return (
              <span
                key={seg.key}
                role="button"
                tabIndex={0}
                data-requirement-id={seg.requirementId}
                data-active={seg.isActive}
                onClick={() => onSelectRequirement(seg.requirementId!)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectRequirement(seg.requirementId!)
                  }
                }}
                title={`Linked to ${seg.requirementId} (${seg.startOffset}–${seg.endOffset})`}
                className={`evidence-span ${variantClass} cursor-pointer`}
                aria-pressed={seg.isActive}
              >
                {seg.text}
              </span>
            )
          })}
        </div>
      </div>

      {/* Legend footer */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border bg-cream/50 px-5 py-3 text-[12px] text-ink-muted">
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block h-0.5 w-5 bg-[#5b7f60]"
            aria-hidden="true"
          />
          Confirmed quote
        </span>
        <span className="inline-flex items-center gap-2">
          <span
            className="inline-block w-5 border-b-[1.5px] border-dashed border-[#b28232]"
            aria-hidden="true"
          />
          Unclear / ambiguous phrase
        </span>
      </div>
    </section>
  )
}

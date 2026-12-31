import { ArrowRight } from 'lucide-react'
import { StatusBadge } from '../../components/StatusBadge'
import { useI18n } from '../../i18n/useI18n'
import type { Dependency, Requirement } from '../../types/briefready'

interface DependencyListProps {
  requirements: Requirement[]
  dependencies: Dependency[]
  selectedId: string | null
  onSelectNode: (reqId: string) => void
}

export function DependencyList({
  requirements,
  dependencies,
  selectedId,
  onSelectNode,
}: DependencyListProps) {
  const { t } = useI18n()
  const reqMap = new Map(requirements.map((r) => [r.id, r]))

  return (
    <div className="overflow-x-auto rounded-[10px] border border-border bg-surface">
      <table className="w-full min-w-[640px] border-collapse text-left text-[13.5px]">
        <thead>
          <tr className="border-b border-border bg-sage-soft/60 text-[12px] font-semibold text-ink-secondary">
            <th scope="col" className="px-4 py-3">{t.intelligence.prerequisiteLabel}</th>
            <th scope="col" className="px-3 py-3">Relation</th>
            <th scope="col" className="px-4 py-3">{t.intelligence.dependentLabel}</th>
            <th scope="col" className="px-4 py-3">Impact note</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {dependencies.map((dep) => {
            const source = reqMap.get(dep.sourceId)
            const target = reqMap.get(dep.targetId)
            if (!source || !target) return null
            const isHighlighted =
              selectedId !== null && (dep.sourceId === selectedId || dep.targetId === selectedId)

            return (
              <tr
                key={dep.id}
                className={isHighlighted ? 'bg-sage-soft/55' : 'hover:bg-cream/55'}
              >
                <td className="px-4 py-3 align-top">
                  <button
                    type="button"
                    onClick={() => onSelectNode(source.id)}
                    className="text-left hover:underline"
                  >
                    <span className="tabular-nums text-[12px] font-semibold text-olive">
                      {source.id}
                    </span>
                    <span className="block text-[13px] font-medium text-ink">{source.title}</span>
                  </button>
                  <div className="mt-1.5">
                    <StatusBadge status={source.status} compact />
                  </div>
                </td>
                <td className="px-3 py-3 align-top">
                  <span
                    className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 text-[11.5px] font-medium whitespace-nowrap ${
                      dep.isCritical
                        ? 'border-missing-border bg-missing-bg text-missing-ink'
                        : 'border-border bg-cream text-ink-secondary'
                    }`}
                  >
                    {dep.type}
                    <ArrowRight className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                </td>
                <td className="px-4 py-3 align-top">
                  <button
                    type="button"
                    onClick={() => onSelectNode(target.id)}
                    className="text-left hover:underline"
                  >
                    <span className="tabular-nums text-[12px] font-semibold text-olive">
                      {target.id}
                    </span>
                    <span className="block text-[13px] font-medium text-ink">{target.title}</span>
                  </button>
                  <div className="mt-1.5">
                    <StatusBadge status={target.status} compact />
                  </div>
                </td>
                <td className="px-4 py-3 align-top text-[13px] text-ink-secondary">
                  <p>{dep.label}</p>
                  {dep.reason ? (
                    <p className="mt-1 text-[12px] text-ink-muted">{dep.reason}</p>
                  ) : null}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {dep.provenance ? (
                      <span className="rounded-[4px] border border-border bg-cream px-1.5 py-0.5 text-[11px] text-ink-muted">
                        {dep.provenance === 'inferred_candidate'
                          ? t.intelligence.potentialDep
                          : t.intelligence.confirmedDep}
                      </span>
                    ) : null}
                    {dep.isCritical ? (
                      <span className="text-[11.5px] font-medium text-missing-ink">
                        {t.intelligence.blockerLabel}
                      </span>
                    ) : null}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

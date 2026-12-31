import { useState } from 'react'
import { AlertTriangle, ArrowRight, GitBranch, List, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ModeBanner } from '../components/ModeBanner'
import { PriorityBadge, StatusBadge } from '../components/StatusBadge'
import { WorkspaceEmptyState } from '../components/WorkspaceEmptyState'
import { DependencyGraph } from '../features/intelligence/DependencyGraph'
import { DependencyList } from '../features/intelligence/DependencyList'
import { useWorkspace } from '../hooks/useWorkspace'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { CATEGORY_LABELS } from '../types/briefready'

export function IntelligencePage() {
  useDocumentTitle('Readiness & dependency intelligence')
  const { analysis, simulateDegradedBanner, setSimulateDegradedBanner } = useWorkspace()
  const [graphView, setGraphView] = useState<'graph' | 'list'>('graph')
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null)

  if (!analysis) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
        <WorkspaceEmptyState
          title="No intelligence report yet"
          description="Open the sample project or submit a client request to inspect requirement readiness, critical blockers, dependency paths, and RRPA prioritisation."
          targetRouteAfterSample="/intelligence"
        />
      </div>
    )
  }

  const { readiness, requirements, dependencies, dependencyAnalysis } = analysis
  const { counts } = readiness
  const blockers = requirements.filter((r) => readiness.criticalBlockerIds.includes(r.id))
  const sortedByPriority = [...requirements].sort((a, b) => a.priorityRank - b.priorityRank)
  const isScoreUnavailable = readiness.score === null
  const activeId = selectedReqId ?? blockers[0]?.id ?? sortedByPriority[0]?.id ?? null
  const activeReq = requirements.find((r) => r.id === activeId) ?? null

  const confirmedPct = counts.total > 0 ? (counts.confirmed / counts.total) * 100 : 0
  const unclearPct = counts.total > 0 ? (counts.unclear / counts.total) * 100 : 0
  const missingPct = counts.total > 0 ? (counts.missing / counts.total) * 100 : 0

  const isSample = analysis.mode === 'sample'
  const categoryScores = readiness.categoryScores ?? []
  const hasCycles = Boolean(dependencyAnalysis && !dependencyAnalysis.isAcyclic)

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="editorial-title text-[clamp(1.75rem,2.6vw,2.15rem)] font-medium leading-[1.15] tracking-[-0.015em] text-ink">
            Readiness and dependency intelligence
          </h1>
          <p className="mt-1.5 text-[14px] text-ink-secondary">
            BriefReady Resolve deterministic scoring ({isSample ? 'sample preview' : 'live computation'}), dependency blocker mapping, and RRPA ranking.
          </p>
        </div>

        <Link
          to="/clarification"
          className="inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-[8px] bg-olive px-4 text-[13.5px] font-medium text-surface transition-[background-color,transform] duration-150 hover:bg-olive-hover active:scale-[0.98] lg:self-auto"
        >
          <span>Resolve questions</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </div>

      <div className="mb-6 flex flex-col gap-3">
        <ModeBanner
          mode={analysis.mode}
          provider={analysis.provider}
          metadata={analysis.metadata}
          degraded={simulateDegradedBanner}
          degradedMessage={analysis.degradedReason}
          compact
        />
        {isSample ? (
          <div className="flex flex-wrap items-center justify-end gap-2 text-[12px] text-ink-muted">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={simulateDegradedBanner}
                onChange={(e) => setSimulateDegradedBanner(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#3D4B2D]"
              />
              <span>Preview degraded rule-based fallback state</span>
            </label>
          </div>
        ) : null}
      </div>

      {/* Cycle conflict alert (never silently deletes edges!) */}
      {hasCycles && dependencyAnalysis ? (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-[10px] border border-missing-border bg-missing-bg px-4 py-3 text-[13px] text-ink"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-missing-ink"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-missing-ink">Dependency cycle conflict detected</p>
            <p className="mt-0.5 text-ink-secondary">
              Circular prerequisite chain(s):{' '}
              {dependencyAnalysis.cycles.map((c) => `${c.join(' → ')} → ${c[0]}`).join('; ')}. No
              edges were silently deleted; clarify prerequisite order with the client.
            </p>
          </div>
        </div>
      ) : null}

      {/* Summary metrics band */}
      <section aria-label="Project readiness summary" className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-[12px] border border-border-strong bg-surface p-6 shadow-[var(--shadow-sheet)] lg:col-span-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-ink-secondary">Project Readiness Score</p>
              {isScoreUnavailable ? (
                <p className="editorial-title mt-2 text-[26px] font-medium leading-tight text-ink">
                  Unavailable
                </p>
              ) : (
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="editorial-title tabular-nums text-[44px] font-medium leading-none text-ink">
                    {readiness.score}
                  </span>
                  <span className="tabular-nums text-[16px] text-ink-muted">
                    / {readiness.maxScore}
                  </span>
                </div>
              )}
            </div>
            <span
              className={`shrink-0 rounded-[5px] border px-2.5 py-1 text-[11.5px] font-medium ${
                readiness.readyAllowed
                  ? 'border-confirmed-border bg-confirmed-bg text-confirmed-ink'
                  : blockers.length > 0
                    ? 'border-missing-border bg-missing-bg text-missing-ink'
                    : 'border-unclear-border bg-unclear-bg text-unclear-ink'
              }`}
            >
              {isSample
                ? 'Provisional sample'
                : (readiness.assessment ?? 'Evaluated')}
            </span>
          </div>

          <div
            className="mt-5 flex h-2.5 w-full overflow-hidden rounded-[4px] bg-sage-soft"
            role="img"
            aria-label={`${counts.confirmed} confirmed, ${counts.unclear} unclear, and ${counts.missing} missing out of ${counts.total} requirements`}
          >
            <div style={{ width: `${confirmedPct}%` }} className="bg-[#3D6E48]" />
            <div style={{ width: `${unclearPct}%` }} className="bg-[#C08B2E]" />
            <div style={{ width: `${missingPct}%` }} className="bg-[#A64038]" />
          </div>

          {!isSample && readiness.totalWeight !== undefined && readiness.totalWeight > 0 ? (
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-[8px] border border-border bg-cream/60 p-3 text-center text-[12px]">
              <div>
                <span className="block tabular-nums text-[15px] font-semibold text-confirmed-ink">
                  {readiness.weightedConfirmed ?? 0}
                </span>
                <span className="text-ink-muted">Confirmed wt.</span>
              </div>
              <div>
                <span className="block tabular-nums text-[15px] font-semibold text-unclear-ink">
                  {readiness.weightedUnclear ?? 0}
                </span>
                <span className="text-ink-muted">Unclear wt.</span>
              </div>
              <div>
                <span className="block tabular-nums text-[15px] font-semibold text-missing-ink">
                  {readiness.weightedMissing ?? 0}
                </span>
                <span className="text-ink-muted">Missing wt.</span>
              </div>
            </div>
          ) : null}

          {readiness.assessmentNote ? (
            <p className="mt-3 text-[12.5px] font-medium leading-relaxed text-ink">
              {readiness.assessmentNote}
            </p>
          ) : null}
          <p className="mt-2 text-[12px] leading-relaxed text-ink-secondary">
            {readiness.formulaNote}
          </p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-ink-muted">
            {readiness.disclaimer}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 lg:col-span-7">
          <div className="flex flex-col justify-between rounded-[10px] border border-border bg-surface p-5 shadow-[var(--shadow-sheet)]">
            <span className="text-[13px] font-medium text-confirmed-ink">Confirmed</span>
            <p className="mt-3 tabular-nums text-[32px] font-medium leading-none text-ink">
              {counts.confirmed}
            </p>
            <p className="mt-3 text-[12.5px] text-ink-muted">
              Verified quote or confirmed answer (s_i = 1)
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-[10px] border border-border bg-surface p-5 shadow-[var(--shadow-sheet)]">
            <span className="text-[13px] font-medium text-unclear-ink">Unclear</span>
            <p className="mt-3 tabular-nums text-[32px] font-medium leading-none text-ink">
              {counts.unclear}
            </p>
            <p className="mt-3 text-[12.5px] text-ink-muted">
              Ambiguous wording or unconfirmed answer (s_i = 0)
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-[10px] border border-border bg-surface p-5 shadow-[var(--shadow-sheet)]">
            <span className="text-[13px] font-medium text-missing-ink">Missing</span>
            <p className="mt-3 tabular-nums text-[32px] font-medium leading-none text-ink">
              {counts.missing}
            </p>
            <p className="mt-3 text-[12.5px] text-ink-muted">
              {isSample
                ? 'Flagged by bakery e-commerce rules'
                : `Flagged by ${analysis.projectRequest.projectDomain.replaceAll('_', ' ')} rules (s_i = 0)`}
            </p>
          </div>

          {/* Category-level readiness breakdown */}
          {categoryScores.length > 0 ? (
            <div className="rounded-[10px] border border-border bg-surface p-4 shadow-[var(--shadow-sheet)] sm:col-span-3">
              <h2 className="text-[13.5px] font-semibold text-ink">Category-level readiness</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {categoryScores.map((cs) => (
                  <div key={cs.category} className="text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-ink">{CATEGORY_LABELS[cs.category]}</span>
                      <span className="tabular-nums text-ink-secondary">
                        {cs.score.toFixed(0)}% ({cs.weightedConfirmed}/{cs.totalWeight})
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-[3px] bg-sage-soft">
                      <div
                        style={{ width: `${cs.score}%` }}
                        className="h-full bg-olive"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-[10px] border border-border bg-sage-soft/60 p-4 sm:col-span-3">
              <h2 className="text-[13.5px] font-semibold text-ink">About BriefReady Resolve</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">
                Deterministic intelligence matching BuildWithBold.pdf Slide 6: weighted readiness{' '}
                <code className="text-[12px]">100 × SUM(w_i × s_i) / SUM(w_i)</code>, RRPA{' '}
                <code className="text-[12px]">P = 0.4C + 0.35D + 0.25R</code>, and NetworkX
                directed dependency analysis.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Dependency visualization + critical blockers */}
      <section className="mt-8 grid gap-6 lg:grid-cols-12" aria-labelledby="dependency-heading">
        <div className="min-w-0 lg:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="dependency-heading" className="text-[17px] font-semibold text-ink">
                Requirement dependency map
              </h2>
              <p className="text-[13px] text-ink-secondary">
                Edge A → B means B depends on A. Select a node to inspect direct and transitive
                impacts.
              </p>
            </div>

            <div
              role="group"
              aria-label="Dependency view mode"
              className="inline-flex rounded-[8px] border border-border bg-sage-soft/70 p-0.5"
            >
              <button
                type="button"
                onClick={() => setGraphView('graph')}
                aria-pressed={graphView === 'graph'}
                className={`inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-[12.5px] font-medium transition-colors ${
                  graphView === 'graph'
                    ? 'bg-surface text-ink shadow-[var(--shadow-sheet)]'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <GitBranch className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                Graph view
              </button>
              <button
                type="button"
                onClick={() => setGraphView('list')}
                aria-pressed={graphView === 'list'}
                className={`inline-flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-[12.5px] font-medium transition-colors ${
                  graphView === 'list'
                    ? 'bg-surface text-ink shadow-[var(--shadow-sheet)]'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <List className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                Readable list
              </button>
            </div>
          </div>

          {dependencies.length === 0 ? (
            <div className="rounded-[10px] border border-border bg-surface p-8 text-center">
              <p className="text-[14px] font-medium text-ink">
                No dependency relationships identified for this request
              </p>
              <p className="mt-1.5 text-[13px] text-ink-secondary">
                BriefReady only creates edges from explicit client relationships or matching
                domain dependency rules — it never fabricates arbitrary links.
              </p>
            </div>
          ) : graphView === 'graph' ? (
            <DependencyGraph
              requirements={requirements}
              dependencies={dependencies}
              selectedId={activeId}
              onSelectNode={setSelectedReqId}
            />
          ) : (
            <DependencyList
              requirements={requirements}
              dependencies={dependencies}
              selectedId={activeId}
              onSelectNode={setSelectedReqId}
            />
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-ink-muted">
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-0.5 w-5 bg-[#842922]" aria-hidden="true" />
              Critical blocker edge
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-block h-0.5 w-5 bg-[#8F9B87]" aria-hidden="true" />
              Verified/domain edge
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                className="inline-block w-5 border-b-2 border-dashed border-[#8F9B87]"
                aria-hidden="true"
              />
              Inferred candidate / clarifies
            </span>
            {dependencyAnalysis ? (
              <span className="tabular-nums">
                {dependencyAnalysis.nodeCount} nodes · {dependencyAnalysis.edgeCount} edges ·{' '}
                {dependencyAnalysis.isAcyclic ? 'Acyclic (DAG)' : 'Contains cycle'}
              </span>
            ) : null}
          </div>
        </div>

        {/* Critical blockers + Selected requirement explainability panel */}
        <aside className="flex flex-col gap-4 lg:col-span-4 lg:pt-[52px]">
          <div className="rounded-[10px] border border-missing-border bg-surface p-5 shadow-[var(--shadow-sheet)]">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-missing-ink" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-[15px] font-semibold text-ink">
                Critical development blockers ({blockers.length})
              </h2>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">
              Resolving critical blockers unblocks downstream implementation and prevents a project
              from being labelled ready prematurely.
            </p>

            {blockers.length === 0 ? (
              <p className="mt-4 rounded-[8px] border border-confirmed-border bg-confirmed-bg/50 p-3 text-[13px] text-confirmed-ink">
                No critical unresolved blockers detected.
              </p>
            ) : (
              <ul className="mt-4 flex flex-col gap-2.5">
                {blockers.map((blocker) => {
                  const downCount =
                    blocker.transitiveDownstreamCount ??
                    dependencies.filter((d) => d.sourceId === blocker.id).length
                  return (
                    <li key={blocker.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedReqId(blocker.id)}
                        className={`w-full rounded-[8px] border p-3 text-left transition-colors ${
                          activeId === blocker.id
                            ? 'border-olive bg-sage-soft/60'
                            : 'border-border bg-cream/40 hover:border-border-strong'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="tabular-nums text-[12px] font-semibold text-missing-ink">
                            {blocker.id}
                          </span>
                          <span className="tabular-nums text-[11.5px] text-ink-muted">
                            {downCount} downstream
                          </span>
                        </div>
                        <p className="mt-1 text-[13.5px] font-medium text-ink">{blocker.title}</p>
                        {blocker.relatedQuestionId ? (
                          <p className="mt-1 text-[12px] text-ink-secondary">
                            Question {blocker.relatedQuestionId}
                          </p>
                        ) : null}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {/* Selected requirement RRPA & weight explainability */}
          {activeReq ? (
            <div className="rounded-[10px] border border-border bg-surface p-5 shadow-[var(--shadow-sheet)]">
              <div className="flex items-center justify-between gap-2">
                <span className="tabular-nums text-[12px] font-semibold text-olive">
                  {activeReq.id} breakdown
                </span>
                <StatusBadge status={activeReq.status} compact />
              </div>
              <p className="mt-1.5 text-[14px] font-semibold text-ink">{activeReq.title}</p>

              {activeReq.importanceWeight ? (
                <p className="mt-2 text-[12.5px] text-ink-secondary">
                  <strong className="text-ink">Weight {activeReq.importanceWeight}/5:</strong>{' '}
                  {activeReq.weightReason ?? 'Assigned by domain rules.'}
                </p>
              ) : null}

              {activeReq.rrpa ? (
                <div className="mt-3 rounded-[8px] border border-border bg-cream/60 p-3 text-[12px]">
                  <p className="font-semibold text-ink tabular-nums">
                    RRPA P = {activeReq.rrpa.rawScore.toFixed(3)} ({activeReq.rrpa.score100.toFixed(1)}/100)
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-2 tabular-nums">
                    <div>
                      <span className="block font-medium text-ink">
                        C = {activeReq.rrpa.criticality.toFixed(2)}
                      </span>
                      <span className="text-ink-muted">0.4C = {activeReq.rrpa.weightedCriticality.toFixed(3)}</span>
                    </div>
                    <div>
                      <span className="block font-medium text-ink">
                        D = {activeReq.rrpa.dependencyImpact.toFixed(2)}
                      </span>
                      <span className="text-ink-muted">0.35D = {activeReq.rrpa.weightedDependency.toFixed(3)}</span>
                    </div>
                    <div>
                      <span className="block font-medium text-ink">
                        R = {activeReq.rrpa.reworkRisk.toFixed(2)}
                      </span>
                      <span className="text-ink-muted">0.25R = {activeReq.rrpa.weightedRework.toFixed(3)}</span>
                    </div>
                  </div>
                  <p className="mt-2 leading-relaxed text-ink-muted">
                    Deadline state: {activeReq.rrpa.deadlineState.replaceAll('_', ' ')} (T ={' '}
                    {activeReq.rrpa.timeSensitivity.toFixed(2)}) · Uncertainty U ={' '}
                    {activeReq.rrpa.uncertaintyFactor.toFixed(2)}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
        </aside>
      </section>

      {/* Priority breakdown table */}
      <section className="mt-10" aria-labelledby="rrpa-heading">
        <div className="mb-3">
          <h2 id="rrpa-heading" className="text-[17px] font-semibold text-ink">
            Requirement priority breakdown (RRPA: P = 0.4C + 0.35D + 0.25R)
          </h2>
          <p className="text-[13px] text-ink-secondary">
            {isSample
              ? 'Illustrative ordering for the sample demonstration. Submit a custom request for live deterministic RRPA computation.'
              : 'Project-specific heuristic calculated deterministically from criticality (C), unique downstream dependency impact (D), and rework risk (R). Not a scientifically validated predictive model.'}
          </p>
        </div>

        <div className="overflow-x-auto rounded-[10px] border border-border bg-surface shadow-[var(--shadow-sheet)]">
          <table className="w-full min-w-[780px] border-collapse text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-border bg-sage-soft/60 text-[12px] font-semibold text-ink-secondary">
                <th scope="col" className="px-4 py-3">Rank</th>
                <th scope="col" className="px-4 py-3">Requirement</th>
                <th scope="col" className="px-3 py-3 text-center">Weight</th>
                <th scope="col" className="px-3 py-3 text-center">Downstream</th>
                <th scope="col" className="px-3 py-3">Status</th>
                <th scope="col" className="px-3 py-3">Tier</th>
                <th scope="col" className="px-4 py-3 text-right">RRPA (0–100)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sortedByPriority.map((req) => (
                <tr
                  key={req.id}
                  onClick={() => setSelectedReqId(req.id)}
                  className={`cursor-pointer transition-colors ${
                    activeId === req.id ? 'bg-sage-soft/55' : 'hover:bg-cream/55'
                  }`}
                >
                  <td className="px-4 py-3 tabular-nums font-medium text-ink-muted">
                    #{req.priorityRank}
                  </td>
                  <td className="px-4 py-3">
                    <span className="tabular-nums text-[12px] font-semibold text-olive">
                      {req.id}
                    </span>{' '}
                    <span className="font-medium text-ink">{req.title}</span>
                    {req.blockedByIds && req.blockedByIds.length > 0 ? (
                      <span className="mt-0.5 block text-[11.5px] text-missing-ink">
                        Blocked by {req.blockedByIds.join(', ')}
                      </span>
                    ) : null}
                    {req.excludedFromScore ? (
                      <span className="mt-0.5 block text-[11.5px] text-ink-muted">
                        Excluded from score (optional/future scope)
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-3 text-center tabular-nums text-ink-secondary">
                    {req.importanceWeight ? `${req.importanceWeight}/5` : '—'}
                  </td>
                  <td className="px-3 py-3 text-center tabular-nums text-ink-secondary">
                    {req.transitiveDownstreamCount ?? 0}
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge status={req.status} compact />
                  </td>
                  <td className="px-3 py-3">
                    <PriorityBadge tier={req.priorityTier} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-[13px] font-medium text-ink">
                    {req.rrpaScorePlaceholder !== null
                      ? req.rrpaScorePlaceholder.toFixed(1)
                      : 'Sample only'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}

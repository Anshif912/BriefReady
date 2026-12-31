import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardCopy,
  FlaskConical,
  GitBranch,
  Info,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { WorkspaceEmptyState } from '../components/WorkspaceEmptyState'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useWorkspace } from '../hooks/useWorkspace'
import { useI18n } from '../i18n/useI18n'
import { runClarificationPlan, runWhatIfSimulation } from '../services/whatIfService'
import type {
  ClarificationPlanResult,
  PlanningMode,
  SavedScenarioDraft,
  WhatIfRecommendationInput,
  WhatIfSimulationResult,
} from '../types/whatIf'

const TARGET_PRESETS = [60, 70, 80, 85, 90, 100]

function fmtPrs(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'N/A'
  return `${val.toFixed(digits)}%`
}

function fmtDelta(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—'
  const sign = val > 0 ? '+' : ''
  return `${sign}${val.toFixed(2)} pts`
}

function strategyLabel(plan: ClarificationPlanResult): string {
  if (plan.strategy === 'unreachable') return 'Unreachable'
  if (plan.strategy === 'insufficient_data') return 'Insufficient data'
  if (plan.distinctQuestionCount === 0 && plan.targetReachable) return 'Already achieved'
  if (plan.isOptimalGuaranteed && plan.mode === 'minimum_questions') return 'Exact minimum'
  if (plan.isOptimalGuaranteed) return 'Exact blocker-first'
  return 'Suggested heuristic (non-optimal)'
}

export function WhatIfPage() {
  useDocumentTitle('What-If readiness lab')
  const { t } = useI18n()
  const {
    analysis,
    recommendations,
    whatIfScenarios,
    saveWhatIfScenario,
    deleteWhatIfScenario,
    clearWhatIfScenarios,
  } = useWorkspace()

  const [selectedReqIds, setSelectedReqIds] = useState<string[]>([])
  const [recSelections, setRecSelections] = useState<Record<string, 'off' | 'unresolved' | 'confirmed'>>({})
  const [simResult, setSimResult] = useState<WhatIfSimulationResult | null>(null)
  const [isSimulating, setIsSimulating] = useState(false)
  const [simError, setSimError] = useState<string | null>(null)

  const [targetPrs, setTargetPrs] = useState<number>(80)
  const [planMode, setPlanMode] = useState<PlanningMode>('minimum_questions')
  const [planResult, setPlanResult] = useState<ClarificationPlanResult | null>(null)
  const [isPlanning, setIsPlanning] = useState(false)
  const [planError, setPlanError] = useState<string | null>(null)
  const [copiedPlan, setCopiedPlan] = useState(false)
  const [copiedReport, setCopiedReport] = useState(false)
  const [scenarioName, setScenarioName] = useState('')

  const simAbortRef = useRef<AbortController | null>(null)
  const planAbortRef = useRef<AbortController | null>(null)

  // Track active analysis revision to cleanly reset local selection when a brand-new project loads
  const analysisKey = analysis?.analysisId ?? null
  const prevAnalysisKeyRef = useRef<string | null>(analysisKey)
  useEffect(() => {
    if (prevAnalysisKeyRef.current !== analysisKey) {
      prevAnalysisKeyRef.current = analysisKey
      setSelectedReqIds([])
      setRecSelections({})
      setSimResult(null)
      setPlanResult(null)
      setSimError(null)
      setPlanError(null)
    }
  }, [analysisKey])

  const eligibleRecs = useMemo(
    () =>
      recommendations.filter(
        (r) =>
          r.decisionState === 'accepted' ||
          r.decisionState === 'pending' ||
          r.decisionState === 'deferred',
      ),
    [recommendations],
  )

  const proposedRecInputs = useMemo<WhatIfRecommendationInput[]>(() => {
    const out: WhatIfRecommendationInput[] = []
    for (const rec of eligibleRecs) {
      const mode = recSelections[rec.id]
      if (mode === 'unresolved' || mode === 'confirmed') {
        out.push({ recommendation: rec, markConfirmed: mode === 'confirmed' })
      }
    }
    return out
  }, [eligibleRecs, recSelections])

  // Automatically fetch deterministic simulation (ZERO AI calls) whenever selections change
  const executeSimulation = useCallback(
    async (reqIds: string[], recInputs: WhatIfRecommendationInput[]) => {
      if (!analysis) return
      simAbortRef.current?.abort()
      const controller = new AbortController()
      simAbortRef.current = controller
      setIsSimulating(true)
      setSimError(null)
      try {
        const res = await runWhatIfSimulation(
          {
            analysis,
            expectedRevisionId: analysis.scopeRevisionId ?? 'rev-1',
            resolvedRequirementIds: reqIds,
            proposedRecommendations: recInputs,
          },
          controller.signal,
        )
        setSimResult(res)
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
        setSimError(err instanceof Error ? err.message : 'Simulation failed.')
      } finally {
        if (simAbortRef.current === controller) {
          simAbortRef.current = null
          setIsSimulating(false)
        }
      }
    },
    [analysis],
  )

  useEffect(() => {
    if (!analysis) return
    const timer = window.setTimeout(() => {
      void executeSimulation(selectedReqIds, proposedRecInputs)
    }, 80)
    return () => {
      window.clearTimeout(timer)
      simAbortRef.current?.abort()
    }
  }, [analysis, selectedReqIds, proposedRecInputs, executeSimulation])

  if (!analysis) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
        <WorkspaceEmptyState
          title={t.whatIf.emptyTitle}
          description={t.whatIf.emptyBody}
          targetRouteAfterSample="/what-if"
        />
      </div>
    )
  }

  const curRev = analysis.scopeRevisionId ?? 'rev-1'
  const unresolvedItems = (simResult?.marginalGains ?? []).filter(
    (m) => m.isApplicable && m.status !== 'confirmed',
  )
  const excludedItems = (simResult?.marginalGains ?? []).filter((m) => !m.isApplicable)

  const toggleReq = (id: string) => {
    setSelectedReqIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  const handleGeneratePlan = async () => {
    planAbortRef.current?.abort()
    const controller = new AbortController()
    planAbortRef.current = controller
    setIsPlanning(true)
    setPlanError(null)
    try {
      const res = await runClarificationPlan(
        {
          analysis,
          expectedRevisionId: curRev,
          targetPrs,
          mode: planMode,
        },
        controller.signal,
      )
      setPlanResult(res)
    } catch (err) {
      if ((err as Error).name === 'AbortError') return
      setPlanError(err instanceof Error ? err.message : 'Planning failed.')
    } finally {
      if (planAbortRef.current === controller) {
        planAbortRef.current = null
        setIsPlanning(false)
      }
    }
  }

  const handleSimulatePlan = () => {
    if (!planResult) return
    const reqIds = Array.from(
      new Set(planResult.steps.flatMap((s) => s.coveredRequirementIds)),
    )
    setSelectedReqIds(reqIds)
  }

  const handleReset = () => {
    setSelectedReqIds([])
    setRecSelections({})
    setPlanResult(null)
    setPlanError(null)
    setSimError(null)
  }

  const handleSaveScenario = () => {
    if (!simResult || whatIfScenarios.length >= 3) return
    const label =
      scenarioName.trim() || `Scenario ${String.fromCharCode(65 + whatIfScenarios.length)}`
    const draft: SavedScenarioDraft = {
      id: `SC-${Date.now().toString(36)}`,
      name: label,
      baseRevisionId: curRev,
      selectedRequirementIds: simResult.selectedRequirementIds,
      proposedRecommendations: proposedRecInputs,
      planningStrategy: planResult ? planResult.strategy : null,
      baselinePrsExact: simResult.baselinePrsExact,
      projectedPrsExact: simResult.projectedPrsExact,
      prsDeltaPoints: simResult.prsDeltaPoints,
      resolvedBlockerIds: simResult.dependencyImpact.resolvedBlockerIds,
      remainingBlockerIds: simResult.dependencyImpact.remainingBlockerIds,
      newlyUnblockedIds: simResult.dependencyImpact.newlyUnblockedIds,
      dependencyUnlockCount: simResult.dependencyImpact.dependencyUnlockCount,
    }
    saveWhatIfScenario(draft)
    setScenarioName('')
  }

  const handleCopyPlan = async () => {
    if (!planResult) return
    const lines = [
      `What-If Analysis — Hypothetical Clarification Plan`,
      `Base revision: ${planResult.baseRevisionId}`,
      `Target PRS: ${planResult.targetPrs}% (${planResult.mode})`,
      `Strategy: ${strategyLabel(planResult)}`,
      `Projected PRS: ${fmtPrs(planResult.currentPrsExact)} -> ${fmtPrs(planResult.projectedPrsExact)}`,
      ``,
      ...planResult.steps.map(
        (s) =>
          `${s.order}. [${s.questionId}] ${s.question} (+${s.addedWeight}w -> ${fmtPrs(s.cumulativePrsExact)})`,
      ),
      ``,
      `Note: Hypothetical simulation only. Actual project scope and PRS are unchanged.`,
    ]
    await navigator.clipboard.writeText(lines.join('\n'))
    setCopiedPlan(true)
    window.setTimeout(() => setCopiedPlan(false), 1800)
  }

  const handleCopyHypotheticalReport = async () => {
    if (!simResult) return
    const lines = [
      t.whatIf.reportHeading,
      `Project: ${analysis.projectRequest.projectName} (Revision: ${simResult.baseRevisionId})`,
      `Baseline PRS: ${fmtPrs(simResult.baselinePrsExact)} (${simResult.baselineConfirmedWeight}/${simResult.baselineTotalWeight})`,
      `Projected PRS: ${fmtPrs(simResult.projectedPrsExact)} (${simResult.projectedConfirmedWeight}/${simResult.projectedTotalWeight})`,
      `Delta: ${fmtDelta(simResult.prsDeltaPoints)}`,
      `Newly unblocked IDs (DUC=${simResult.dependencyImpact.dependencyUnlockCount}): ${simResult.dependencyImpact.newlyUnblockedIds.join(', ') || 'None'}`,
      `Remaining critical blockers: ${simResult.dependencyImpact.remainingBlockerIds.join(', ') || 'None'}`,
      ``,
      `Assumptions:`,
      ...simResult.assumptions.map((a) => `- [${a.kind}] ${a.targetId}: ${a.label}`),
      ``,
      `Disclaimer: Hypothetical simulation only — does NOT represent client approval or actual project scope.`,
    ]
    await navigator.clipboard.writeText(lines.join('\n'))
    setCopiedReport(true)
    window.setTimeout(() => setCopiedReport(false), 1800)
  }

  const depImpact = simResult?.dependencyImpact

  const basePct = Math.max(
    0,
    Math.min(100, simResult?.baselinePrsExact ?? analysis.readiness.score ?? 0),
  )
  const projPct = Math.max(0, Math.min(100, simResult?.projectedPrsExact ?? basePct))
  const deltaMin = Math.min(basePct, projPct)
  const deltaSpan = Math.abs(projPct - basePct)
  const isGain = projPct >= basePct

  return (
    <div className="bg-cream">
      <div className="workspace-header-band">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-6 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-[6px] border border-unclear-border bg-unclear-bg px-2.5 py-1 text-[12px] font-medium text-unclear-ink">
              <FlaskConical className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.whatIf.simulationBadge}</span>
            </div>
            <h1 className="editorial-title text-[clamp(1.75rem,2.6vw,2.25rem)] font-medium leading-[1.16] tracking-[-0.02em] text-ink">
              {t.whatIf.title}
            </h1>
            <p className="mt-1.5 max-w-3xl text-[14px] text-ink-secondary">{t.whatIf.subtitle}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyHypotheticalReport()}
              disabled={!simResult}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-border-strong bg-surface px-3 text-[13px] font-medium text-ink hover:bg-sage-soft disabled:opacity-50"
            >
              <ClipboardCopy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{copiedReport ? 'Copied report' : 'Copy scenario report'}</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-border-strong bg-surface px-3 text-[13px] font-medium text-ink-secondary hover:bg-sage-soft hover:text-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.whatIf.resetBtn}</span>
            </button>
            <Link
              to="/clarification"
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-olive px-3.5 text-[13px] font-medium text-surface hover:bg-olive-hover"
            >
              <span>{t.nav.clarify}</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Actual vs Simulated Readiness Instrument Comparison */}
      <section
        aria-label="Readiness comparison"
        className="mb-6 overflow-hidden rounded-[14px] border border-border-strong bg-paper shadow-[var(--shadow-folio)]"
      >
        <div className="grid gap-0 divide-y divide-border lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          <div className="p-5 lg:col-span-3">
            <p className="text-[11.5px] font-semibold text-ink-muted">{t.whatIf.actualPrsLabel} (unchanged)</p>
            <p className="editorial-title mt-1.5 tabular-nums text-[38px] font-medium leading-none text-ink">
              {fmtPrs(simResult?.baselinePrsExact ?? analysis.readiness.score, 1)}
            </p>
            <p className="font-mono-data mt-2 text-[11.5px] text-ink-secondary">
              {simResult?.baselineConfirmedWeight ?? analysis.readiness.weightedConfirmed} /{' '}
              {simResult?.baselineTotalWeight ?? analysis.readiness.totalWeight} weight · {curRev}
            </p>
          </div>

          <div className="forest-band drafting-grid-dark relative bg-forest p-5 text-forest-ink lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11.5px] font-semibold text-brass-bright">{t.whatIf.simulatedPrsLabel} (hypothetical)</p>
              <span className="font-mono-data rounded-[4px] border border-dashed border-brass-bright/60 px-1.5 py-0.5 text-[10px] text-brass-bright">
                SIM
              </span>
            </div>
            <p className="editorial-title mt-1.5 flex items-center gap-2 tabular-nums text-[40px] font-medium leading-none text-forest-ink">
              <span>{fmtPrs(simResult?.projectedPrsExact, 1)}</span>
              {isSimulating ? <Loader2 className="h-4 w-4 animate-spin text-brass-bright" aria-hidden="true" /> : null}
            </p>
            <p className="font-mono-data mt-2 text-[11.5px] text-forest-muted">
              {simResult?.projectedConfirmedWeight ?? '—'} / {simResult?.projectedTotalWeight ?? '—'} weight
            </p>
          </div>

          <div className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0 lg:col-span-5">
            <div className="p-4">
              <p className="text-[11.5px] font-medium text-ink-muted">{t.whatIf.deltaLabel}</p>
              <p className="font-mono-data mt-2 text-[22px] font-medium leading-none text-ink">
                {fmtDelta(simResult?.prsDeltaPoints)}
              </p>
              <p className="mt-2 text-[12px] text-ink-secondary">
                {simResult?.projectedAssessment ?? 'Evaluating...'}
              </p>
            </div>

            <div className="p-4">
              <p className="text-[11.5px] font-medium text-ink-muted">{t.whatIf.maxFixedLabel}</p>
              <p className="font-mono-data mt-2 text-[22px] font-medium leading-none text-ink">
                {fmtPrs(simResult?.maxPossibleFixedScopePrs, 1)}
              </p>
              <p className="mt-2 text-[12px] text-ink-muted">All active items</p>
            </div>

            <div className="p-4">
              <p className="text-[11.5px] font-medium text-ink-muted">{t.whatIf.maxReachableLabel}</p>
              <p className="font-mono-data mt-2 text-[22px] font-medium leading-none text-ink">
                {fmtPrs(simResult?.maxReachableWithQuestionsPrs, 1)}
              </p>
              <p className="mt-2 text-[12px] text-ink-muted">Mapped questions</p>
            </div>
          </div>
        </div>

        {/* Live Actual vs Simulated 0-100% comparison bar */}
        <div className="border-t border-border bg-sage-tint/75 px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono-data text-[11px] text-ink-muted">
            <span>0%</span>
            <span>
              Baseline (dark) vs hypothetical delta ({isGain ? 'spruce gain' : 'reduction'})
            </span>
            <span>100%</span>
          </div>
          <div className="relative mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-border/75" aria-hidden="true">
            <div
              className="absolute inset-y-0 left-0 bg-forest transition-[width] duration-300"
              style={{ width: `${deltaMin}%` }}
            />
            {deltaSpan > 0.05 ? (
              <div
                className={`absolute inset-y-0 transition-[left,width] duration-300 ${
                  isGain ? 'bg-olive' : 'bg-missing-ink'
                }`}
                style={{ left: `${deltaMin}%`, width: `${deltaSpan}%` }}
              />
            ) : null}
          </div>
        </div>
      </section>

      {simError ? (
        <div role="alert" className="mb-5 flex items-start gap-2 rounded-[8px] border border-missing-border bg-missing-bg px-4 py-3 text-[13px] text-missing-ink">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{simError}</span>
        </div>
      ) : null}

      {simResult && simResult.warnings.length > 0 ? (
        <div role="note" className="mb-5 space-y-1 rounded-[8px] border border-unclear-border bg-unclear-bg px-4 py-3 text-[12.5px] text-unclear-ink">
          {simResult.warnings.map((w, i) => (
            <p key={i}>{w}</p>
          ))}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT: Requirement Selector + Excluded + Optional Recommendations */}
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <section className="rounded-[12px] border border-border-strong bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="editorial-title text-[20px] font-medium text-ink">
                {t.whatIf.selectorHeading} ({unresolvedItems.length})
              </h2>
              <span className="text-[12px] tabular-nums text-ink-muted">
                {selectedReqIds.length} selected
              </span>
            </div>
            <p className="mt-1 text-[13px] text-ink-secondary">{t.whatIf.selectorNote}</p>

            {unresolvedItems.length === 0 ? (
              <p className="mt-4 rounded-[8px] border border-border bg-cream/50 p-4 text-[13px] text-ink-muted">
                All active requirements are already confirmed — or insufficient active scope exists.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {unresolvedItems.map((m) => {
                  const checked = selectedReqIds.includes(m.requirementId)
                  return (
                    <li
                      key={m.requirementId}
                      className={`rounded-[9px] border p-3.5 transition-colors ${
                        checked
                          ? 'border-olive bg-sage-soft/55'
                          : 'border-border bg-cream/35 hover:border-border-strong'
                      }`}
                    >
                      <label className="flex cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleReq(m.requirementId)}
                          className="mt-1 h-4 w-4 shrink-0 accent-[#0F5C4D]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="tabular-nums text-[12px] font-semibold text-olive">
                                {m.requirementId}
                              </span>
                              <span className="text-[14px] font-semibold text-ink">{m.title}</span>
                              <span className="text-[11.5px] font-medium capitalize text-ink-muted">
                                · {m.status}
                              </span>
                              {m.isCriticalBlocker ? (
                                <span className="rounded-[5px] border border-missing-border bg-missing-bg px-1.5 py-0.5 text-[11px] font-medium text-missing-ink">
                                  Critical blocker
                                </span>
                              ) : null}
                            </div>
                            <span className="tabular-nums rounded-[5px] border border-border-strong bg-surface px-2 py-0.5 text-[12px] font-semibold text-olive">
                              MRG {m.mrgPoints !== null ? `+${m.mrgPoints.toFixed(2)} pts` : 'N/A'}
                            </span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] tabular-nums text-ink-secondary">
                            <span>Weight: {m.importanceWeight}/5</span>
                            <span>RRPA: {m.rrpaScore100 !== null ? m.rrpaScore100.toFixed(1) : '—'}</span>
                            <span>Downstream: {m.transitiveDownstreamCount}</span>
                            {m.relatedQuestionId ? <span>Question: {m.relatedQuestionId}</span> : <span>No mapped question</span>}
                          </div>
                        </div>
                      </label>
                    </li>
                  )
                })}
              </ul>
            )}

            {excludedItems.length > 0 ? (
              <div className="mt-5 border-t border-border pt-4">
                <h3 className="text-[12.5px] font-semibold text-ink-muted">{t.whatIf.excludedHeading}</h3>
                <ul className="mt-2 space-y-1.5 text-[12.5px] text-ink-muted">
                  {excludedItems.map((ex) => (
                    <li key={ex.requirementId} className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-dashed border-border bg-cream/30 px-3 py-1.5">
                      <span>
                        <strong className="text-ink-secondary">{ex.requirementId}</strong> {ex.title}
                      </span>
                      <span className="text-[11px]">{ex.scopeMembership.replaceAll('_', ' ')} · MRG N/A</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {/* Optional Recommendation Impact Simulation */}
          <section className="rounded-[12px] border border-border-strong bg-surface p-5">
            <h2 className="editorial-title text-[20px] font-medium text-ink">
              {t.whatIf.recImpactHeading}
            </h2>
            <p className="mt-1 text-[13px] text-ink-secondary">{t.whatIf.recImpactNote}</p>

            {eligibleRecs.length === 0 ? (
              <p className="mt-3 rounded-[8px] border border-dashed border-border bg-cream/40 p-3 text-[12.5px] text-ink-muted">
                No unapproved suggestions loaded yet. Visit{' '}
                <Link to="/recommendations" className="font-medium text-olive underline">
                  Recommend
                </Link>{' '}
                to generate optional suggestions if you want to preview scope-expansion effects.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {eligibleRecs.map((rec) => {
                  const curMode = recSelections[rec.id] ?? 'off'
                  return (
                    <li key={rec.id} className="rounded-[8px] border border-border bg-cream/35 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="tabular-nums text-[11.5px] font-semibold text-olive">{rec.id}</span>
                          <span className="ml-2 text-[13.5px] font-medium text-ink">{rec.title}</span>
                          <span className="ml-2 text-[11.5px] tabular-nums text-ink-muted">(w={rec.proposedWeight})</span>
                        </div>
                        <select
                          aria-label={`Simulation mode for ${rec.title}`}
                          value={curMode}
                          onChange={(e) =>
                            setRecSelections((prev) => ({
                              ...prev,
                              [rec.id]: e.target.value as 'off' | 'unresolved' | 'confirmed',
                            }))
                          }
                          className="h-8 max-w-full rounded-[7px] border border-border-strong bg-surface px-2.5 text-[12px] text-ink"
                        >
                          <option value="off">Exclude from scenario</option>
                          <option value="unresolved">Add as unresolved (lowers PRS)</option>
                          <option value="confirmed">Add as confirmed detail</option>
                        </select>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {/* Dependency & Blocker Impact Overlay (Accessible textual alternative) */}
          {depImpact ? (
            <section className="rounded-[12px] border border-border-strong bg-surface p-5">
              <div className="flex flex-wrap items-center gap-2">
                <GitBranch className="h-4.5 w-4.5 text-olive" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="editorial-title text-[20px] font-medium text-ink">
                  {t.whatIf.dependencyHeading}
                </h2>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-3 text-[12.5px]">
                <div className="rounded-[8px] border border-confirmed-border bg-confirmed-bg/50 p-3">
                  <span className="block text-[11px] text-ink-muted">Critical blockers cleared</span>
                  <span className="mt-1 block tabular-nums text-[18px] font-semibold text-confirmed-ink">
                    {depImpact.resolvedBlockerIds.length}
                  </span>
                  <span className="text-[11.5px] text-ink-secondary">
                    {depImpact.resolvedBlockerIds.join(', ') || 'None'}
                  </span>
                </div>

                <div className="rounded-[8px] border border-border-strong bg-sage-soft/60 p-3">
                  <span className="block text-[11px] text-ink-muted">Dependency unlock count (DUC)</span>
                  <span className="mt-1 block tabular-nums text-[18px] font-semibold text-olive">
                    {depImpact.dependencyUnlockCount}
                  </span>
                  <span className="text-[11.5px] text-ink-secondary">
                    {depImpact.newlyUnblockedIds.join(', ') || 'None newly unblocked'}
                  </span>
                </div>

                <div className="rounded-[8px] border border-missing-border bg-missing-bg/50 p-3">
                  <span className="block text-[11px] text-ink-muted">Remaining critical blockers</span>
                  <span className="mt-1 block tabular-nums text-[18px] font-semibold text-missing-ink">
                    {depImpact.remainingBlockerIds.length}
                  </span>
                  <span className="text-[11.5px] text-ink-secondary">
                    {depImpact.remainingBlockerIds.join(', ') || 'None remaining'}
                  </span>
                </div>
              </div>

              <p className="mt-3 text-[12px] text-ink-muted">
                Unique transitive downstream affected by selected items: <strong className="tabular-nums text-ink">{depImpact.transitiveDownstreamUniqueCount}</strong>.{' '}
                Unblocking a requirement does NOT automatically confirm it.
                {!depImpact.isAcyclic ? ' Cyclic dependency conflict preserved for human review.' : ''}
              </p>

              {depImpact.inferredCandidateImpacts.length > 0 ? (
                <div className="mt-3 rounded-[8px] border border-dashed border-border bg-cream/40 p-3 text-[12px] text-ink-secondary">
                  <strong className="text-ink">Inferred candidate impacts (non-blocking):</strong>
                  <ul className="mt-1 list-disc pl-4">
                    {depImpact.inferredCandidateImpacts.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>

        {/* RIGHT: Smart Clarification Planner + Scenario Comparison */}
        <aside className="min-w-0 space-y-6 lg:col-span-5">
          <section className="rounded-[12px] border border-border-strong bg-surface p-5 shadow-[var(--shadow-sheet)]">
            <h2 className="editorial-title text-[20px] font-medium text-ink">
              {t.whatIf.plannerHeading}
            </h2>
            <p className="mt-1 text-[12.5px] text-ink-secondary">
              Reuses existing validated clarification questions (zero AI calls).
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <div className="flex items-center justify-between text-[13px]">
                  <label htmlFor="what-if-target-range" className="font-medium text-ink">
                    {t.whatIf.targetLabel}
                  </label>
                  <input
                    id="what-if-target-num"
                    aria-label={t.whatIf.targetLabel}
                    type="number"
                    min={0}
                    max={100}
                    value={targetPrs}
                    onChange={(e) => {
                      const n = Number(e.target.value)
                      if (Number.isFinite(n)) setTargetPrs(Math.max(0, Math.min(100, n)))
                    }}
                    className="h-8 w-20 rounded-[6px] border border-border-strong bg-cream px-2 text-right tabular-nums text-[13px] text-ink"
                  />
                </div>
                <input
                  id="what-if-target-range"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={targetPrs}
                  onChange={(e) => setTargetPrs(Number(e.target.value))}
                  className="mt-2 w-full accent-[#0F5C4D]"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {TARGET_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setTargetPrs(p)}
                      className={`rounded-[6px] border px-2 py-0.5 tabular-nums text-[11.5px] font-medium ${
                        targetPrs === p
                          ? 'border-olive bg-olive text-surface'
                          : 'border-border bg-cream text-ink-secondary hover:bg-sage-soft'
                      }`}
                    >
                      {p}%
                    </button>
                  ))}
                </div>
              </div>

              <fieldset className="flex flex-wrap gap-2">
                <legend className="sr-only">Planning mode</legend>
                <button
                  type="button"
                  aria-pressed={planMode === 'minimum_questions'}
                  onClick={() => setPlanMode('minimum_questions')}
                  className={`flex-1 rounded-[7px] border px-3 py-1.5 text-[12.5px] font-medium ${
                    planMode === 'minimum_questions'
                      ? 'border-olive bg-sage-soft text-ink'
                      : 'border-border bg-surface text-ink-secondary'
                  }`}
                >
                  {t.whatIf.modeMinQuestions}
                </button>
                <button
                  type="button"
                  aria-pressed={planMode === 'blocker_first'}
                  onClick={() => setPlanMode('blocker_first')}
                  className={`flex-1 rounded-[7px] border px-3 py-1.5 text-[12.5px] font-medium ${
                    planMode === 'blocker_first'
                      ? 'border-olive bg-sage-soft text-ink'
                      : 'border-border bg-surface text-ink-secondary'
                  }`}
                >
                  {t.whatIf.modeBlockerFirst}
                </button>
              </fieldset>

              <button
                type="button"
                disabled={isPlanning}
                onClick={() => void handleGeneratePlan()}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] bg-olive px-4 text-[13.5px] font-medium text-surface hover:bg-olive-hover disabled:opacity-60"
              >
                {isPlanning ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
                <span>{t.whatIf.generatePlanBtn}</span>
              </button>
            </div>

            {planError ? (
              <p role="alert" className="mt-3 text-[12.5px] text-missing-ink">
                {planError}
              </p>
            ) : null}

            {planResult ? (
              <div className="mt-4 space-y-3 border-t border-border pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`rounded-[5px] border px-2 py-0.5 text-[11.5px] font-medium ${
                      planResult.targetReachable
                        ? 'border-confirmed-border bg-confirmed-bg text-confirmed-ink'
                        : 'border-missing-border bg-missing-bg text-missing-ink'
                    }`}
                  >
                    {strategyLabel(planResult)}
                  </span>
                  <span className="tabular-nums text-[12px] text-ink-muted">
                    {planResult.distinctQuestionCount} Q · {planResult.executionTimeMs.toFixed(1)} ms
                  </span>
                </div>

                <p className="text-[12.5px] leading-relaxed text-ink-secondary">
                  {planResult.explanation}
                </p>

                {planResult.targetReachedWithBlockersRemaining ? (
                  <p className="flex items-start gap-1.5 rounded-[7px] border border-unclear-border bg-unclear-bg p-2.5 text-[12px] text-unclear-ink">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Numeric target reached, but critical blocker(s) remain:{' '}
                      {planResult.remainingBlockerIds.join(', ')}.
                    </span>
                  </p>
                ) : null}

                {planResult.steps.length > 0 ? (
                  <>
                    <ol className="space-y-2">
                      {planResult.steps.map((s) => (
                        <li key={s.questionId} className="rounded-[8px] border border-border bg-cream/45 p-2.5 text-[12.5px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="tabular-nums font-semibold text-olive">
                              {s.order}. {s.questionId}
                            </span>
                            <span className="tabular-nums text-[11.5px] text-ink-secondary">
                              +{s.addedWeight}w → {s.cumulativePrsExact.toFixed(1)}%
                            </span>
                          </div>
                          <p className="mt-1 text-ink">{s.question}</p>
                        </li>
                      ))}
                    </ol>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleSimulatePlan}
                        className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-olive bg-sage-soft px-3 text-[12.5px] font-medium text-ink hover:bg-sage"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.whatIf.simulatePlanBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyPlan()}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[8px] border border-border-strong bg-surface px-3 text-[12.5px] font-medium text-ink-secondary hover:bg-sage-soft"
                      >
                        <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{copiedPlan ? 'Copied' : t.whatIf.copyPlanBtn}</span>
                      </button>
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
          </section>

          {/* Saved Scenarios (Session memory only, max 3) */}
          <section className="rounded-[12px] border border-border-strong bg-surface p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="editorial-title text-[19px] font-medium text-ink">
                {t.whatIf.scenariosHeading}
              </h2>
              {whatIfScenarios.length > 0 ? (
                <button
                  type="button"
                  onClick={clearWhatIfScenarios}
                  className="text-[12px] font-medium text-ink-muted hover:text-missing-ink"
                >
                  Clear all
                </button>
              ) : null}
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                aria-label="Scenario name"
                placeholder="Scenario name (e.g. Payment first)"
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                maxLength={80}
                className="h-9 min-w-0 flex-1 rounded-[7px] border border-border-strong bg-cream px-3 text-[13px] text-ink"
              />
              <button
                type="button"
                disabled={!simResult || whatIfScenarios.length >= 3}
                onClick={handleSaveScenario}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-[7px] bg-olive px-3 text-[12.5px] font-medium text-surface hover:bg-olive-hover disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.whatIf.saveScenarioBtn}</span>
              </button>
            </div>

            {whatIfScenarios.length === 0 ? (
              <p className="mt-3 text-[12.5px] text-ink-muted">
                Save up to 3 hypothetical scenarios in session memory to compare side by side. Never persisted to disk or backend.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {whatIfScenarios.map((sc) => {
                  const isStale = sc.baseRevisionId !== curRev
                  return (
                    <li
                      key={sc.id}
                      className={`rounded-[8px] border p-3 text-[12.5px] ${
                        isStale
                          ? 'border-unclear-border bg-unclear-bg/50'
                          : 'border-border bg-cream/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-ink">{sc.name}</p>
                          <p className="text-[11.5px] tabular-nums text-ink-secondary">
                            {fmtPrs(sc.baselinePrsExact, 1)} → <strong>{fmtPrs(sc.projectedPrsExact, 1)}</strong> ({fmtDelta(sc.prsDeltaPoints)})
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteWhatIfScenario(sc.id)}
                          aria-label={`Delete scenario ${sc.name}`}
                          className="rounded-[5px] p-1 text-ink-muted hover:bg-missing-bg hover:text-missing-ink"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <p className="mt-1 text-[11.5px] text-ink-muted">
                        DUC={sc.dependencyUnlockCount} · Cleared: {sc.resolvedBlockerIds.length} blocker(s) · Rev {sc.baseRevisionId}
                      </p>
                      {isStale ? (
                        <p className="mt-1 font-medium text-unclear-ink">
                          {t.whatIf.staleScenarioLabel}
                        </p>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>
      </div>
    </div>
  )
}

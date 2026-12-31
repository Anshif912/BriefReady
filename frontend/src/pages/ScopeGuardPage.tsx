import { useMemo, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  ClipboardCopy,
  Clock,
  GitCommit,
  History,
  Loader2,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { WorkspaceEmptyState } from '../components/WorkspaceEmptyState'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useWorkspace } from '../hooks/useWorkspace'
import { useI18n } from '../i18n/useI18n'
import {
  applyScopeChanges,
  compareVersionSnapshots,
  diffScopeUpdate,
  interpretScopeUpdate,
  previewScopeChanges,
  restoreVersionSnapshot,
} from '../services/scopeguardService'
import type {
  ChangeReviewDecision,
  ChangeType,
  ProjectVersionSnapshot,
  ScopeCompareResult,
  ScopeDiffResult,
  ScopePreviewResult,
  ScopeUpdateMode,
} from '../types/scopeguard'

type FilterKey = 'all' | 'added' | 'modified' | 'removed' | 'conflict' | 'scope' | 'uncertain' | 'unchanged'

function fmtPct(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return 'N/A'
  return `${v.toFixed(1)}%`
}

function fmtDelta(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—'
  return `${v > 0 ? '+' : ''}${v.toFixed(2)} pts`
}

function changeBadgeStyle(ct: ChangeType): string {
  if (ct === 'added') return 'border-confirmed-border bg-confirmed-bg text-confirmed-ink'
  if (ct === 'modified') return 'border-olive/35 bg-sage-soft text-olive'
  if (ct === 'explicitly_removed' || ct === 'potentially_removed') return 'border-missing-border bg-missing-bg text-missing-ink'
  if (ct === 'conflict' || ct === 'scope_membership_changed') return 'border-unclear-border bg-unclear-bg text-unclear-ink'
  if (ct === 'uncertain_match') return 'border-border-strong bg-cream text-ink'
  return 'border-border bg-cream text-ink-muted'
}

export function ScopeGuardPage() {
  useDocumentTitle('ScopeGuard change review')
  const { t } = useI18n()
  const {
    analysis,
    recommendations,
    versionSnapshots,
    recordVersionSnapshot,
    voiceSession,
  } = useWorkspace()

  const [mode, setMode] = useState<ScopeUpdateMode>('partial_update')
  const [updateText, setUpdateText] = useState('')
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [providerBanner, setProviderBanner] = useState<string | null>(null)

  const [diffResult, setDiffResult] = useState<ScopeDiffResult | null>(null)
  const [decisions, setDecisions] = useState<Record<string, ChangeReviewDecision>>({})
  const [filter, setFilter] = useState<FilterKey>('all')
  const [preview, setPreview] = useState<ScopePreviewResult | null>(null)
  const [explicitApproved, setExplicitApproved] = useState(false)
  const [retainConflicts, setRetainConflicts] = useState(false)
  const [versionName, setVersionName] = useState('')
  const [isMutating, setIsMutating] = useState(false)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [compareOut, setCompareOut] = useState<ScopeCompareResult | null>(null)
  const [copiedReport, setCopiedReport] = useState(false)

  const activeSnapshots: ProjectVersionSnapshot[] = useMemo(() => {
    if (versionSnapshots.length > 0) return versionSnapshots
    if (!analysis) return []
    return [
      {
        projectId: analysis.projectRequest.id,
        snapshotId: 'SNAP-V1-BASE',
        versionNumber: 1,
        parentSnapshotId: null,
        restoredFromSnapshotId: null,
        scopeRevisionId: analysis.scopeRevisionId ?? 'rev-1',
        createdAt: analysis.generatedAt,
        versionName: 'V1 — Original request',
        note: 'Immutable baseline snapshot.',
        sourceDocuments: [
          {
            sourceId: 'SRC-V1-BASE',
            kind: analysis.voiceSource ? 'voice_transcript' : 'original_request',
            title: analysis.voiceSource ? 'Reviewed VoiceTrace transcript' : 'Original client request',
            rawText: analysis.projectRequest.rawText,
            createdAt: analysis.generatedAt,
            versionNumber: 1,
            isVoiceTranscript: Boolean(analysis.voiceSource),
          },
        ],
        analysis,
        changeCount: 0,
        audioUnavailableIds: [],
      },
    ]
  }, [analysis, versionSnapshots])

  const filteredChanges = useMemo(() => {
    const list = diffResult?.changes ?? []
    if (filter === 'all') return list
    if (filter === 'added') return list.filter((c) => c.primaryChangeType === 'added')
    if (filter === 'modified') return list.filter((c) => c.primaryChangeType === 'modified')
    if (filter === 'removed')
      return list.filter(
        (c) => c.primaryChangeType === 'explicitly_removed' || c.primaryChangeType === 'potentially_removed',
      )
    if (filter === 'conflict') return list.filter((c) => c.changeTypes.includes('conflict'))
    if (filter === 'scope') return list.filter((c) => c.changeTypes.includes('scope_membership_changed'))
    if (filter === 'uncertain') return list.filter((c) => c.primaryChangeType === 'uncertain_match')
    return list.filter((c) => c.primaryChangeType === 'unchanged')
  }, [diffResult, filter])

  if (!analysis) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-14 sm:px-6 lg:px-8">
        <WorkspaceEmptyState
          title={t.scopeGuard.emptyTitle}
          description={t.scopeGuard.emptyBody}
          targetRouteAfterSample="/scopeguard"
        />
      </div>
    )
  }

  const latestSnap = activeSnapshots[activeSnapshots.length - 1]!
  const curRev = analysis.scopeRevisionId ?? 'rev-1'

  const handleAnalyze = async () => {
    if (updateText.trim().length < 5) {
      setErrorMsg('Enter at least 5 characters of new client update text.')
      return
    }
    setIsAnalyzing(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    setPreview(null)
    setProviderBanner(null)
    try {
      // Explicit AI action boundary: ONLY this button invokes /interpret!
      const interp = await interpretScopeUpdate({
        analysis,
        updateText: updateText.trim(),
        mode,
      })
      setProviderBanner(
        interp.isFallback
          ? `Deterministic fallback (${interp.provider}) · ${interp.processingDurationMs} ms — review matches carefully.`
          : `Interpreted via ${interp.provider} (${interp.modelUsed ?? ''}) · ${interp.processingDurationMs} ms.`,
      )
      const diff = await diffScopeUpdate({
        analysis,
        updateText: updateText.trim(),
        mode,
        sourceDocument: interp.sourceDocument,
        interpretedClauses: interp.clauses,
        existingRecommendations: recommendations,
        baselineVersionNumber: latestSnap.versionNumber,
      })
      setDiffResult(diff)
      const initDec: Record<string, ChangeReviewDecision> = {}
      for (const ch of diff.changes) {
        initDec[ch.changeId] = 'pending'
      }
      setDecisions(initDec)
      setFilter('all')
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Change analysis failed.')
    } finally {
      setIsAnalyzing(false)
    }
  }

  const setDecision = (changeId: string, dec: ChangeReviewDecision) => {
    setDecisions((prev) => ({ ...prev, [changeId]: dec }))
    setPreview(null)
  }

  const handlePreview = async () => {
    if (!diffResult) return
    setIsMutating(true)
    setErrorMsg(null)
    try {
      const res = await previewScopeChanges({
        analysis,
        baselineVersionNumber: latestSnap.versionNumber,
        changes: diffResult.changes,
        decisions,
        existingRecommendations: recommendations,
      })
      setPreview(res)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Preview failed.')
    } finally {
      setIsMutating(false)
    }
  }

  const handleApply = async () => {
    if (!diffResult || !explicitApproved) return
    setIsMutating(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await applyScopeChanges({
        analysis,
        expectedRevisionId: curRev,
        explicitApprovalConfirmed: true,
        versionName: versionName.trim() || `V${activeSnapshots.length + 1} — Approved client update`,
        sourceDocument: diffResult.sourceDocument,
        existingSourceDocuments: latestSnap.sourceDocuments,
        existingVersionCount: activeSnapshots.length,
        parentSnapshotId: latestSnap.snapshotId,
        changes: diffResult.changes,
        decisions,
        retainUnresolvedConflicts: retainConflicts,
        existingRecommendations: recommendations,
      })
      recordVersionSnapshot(res.newSnapshot, res.updatedAnalysis)
      setSuccessMsg(`Committed ${res.newSnapshot.versionName} (revision ${res.newRevisionId}). What-If scenarios referencing older revisions are now marked stale.`)
      setDiffResult(null)
      setPreview(null)
      setUpdateText('')
      setVersionName('')
      setExplicitApproved(false)
      setRetainConflicts(false)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to commit new version.')
    } finally {
      setIsMutating(false)
    }
  }

  const handleRestore = async (snap: ProjectVersionSnapshot) => {
    setIsMutating(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      // Collect audio-bearing requirement IDs from BOTH the target historical snapshot
      // and current active analysis so deleted audio can NEVER be resurrected on restore.
      const deletedIds = voiceSession?.audioDeleted
        ? Array.from(
            new Set([
              ...snap.analysis.requirements
                .filter((r) => (r.audioEvidence ?? []).length > 0)
                .map((r) => r.id),
              ...analysis.requirements
                .filter((r) => (r.audioEvidence ?? []).length > 0)
                .map((r) => r.id),
            ]),
          )
        : []
      const restoredSnap = await restoreVersionSnapshot({
        currentAnalysis: analysis,
        expectedRevisionId: curRev,
        restoreSnapshot: snap,
        existingVersionCount: activeSnapshots.length,
        explicitConfirm: true,
        deletedAudioIds: deletedIds,
      })
      recordVersionSnapshot(restoredSnap, restoredSnap.analysis)
      setSuccessMsg(`Restored V${snap.versionNumber} as V${restoredSnap.versionNumber} without erasing intervening history.`)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Restore failed.')
    } finally {
      setIsMutating(false)
    }
  }

  const handleCompareLatestPrev = async () => {
    if (activeSnapshots.length < 2) return
    const prevSnap = activeSnapshots[activeSnapshots.length - 2]
    const curSnap = activeSnapshots[activeSnapshots.length - 1]
    if (!prevSnap || !curSnap) return
    setErrorMsg(null)
    try {
      const res = await compareVersionSnapshots({
        baseSnapshot: prevSnap,
        targetSnapshot: curSnap,
      })
      setCompareOut(res)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Comparison failed.')
    }
  }

  const handleCopyReport = async () => {
    if (!diffResult) return
    const imp = preview?.impact ?? diffResult.impact
    const lines = [
      preview ? `Scope Change Report — Pending Approval (V${latestSnap.versionNumber} → V${latestSnap.versionNumber + 1})` : t.scopeGuard.proposedHeading,
      `Project: ${analysis.projectRequest.projectName} · Revision: ${curRev}`,
      `Mode: ${diffResult.mode === 'partial_update' ? 'Partial client update' : 'Complete revised request'}`,
      `PRS: ${fmtPct(imp.baselinePrsExact)} → ${fmtPct(imp.proposedPrsExact)} (${fmtDelta(imp.prsDeltaPoints)})`,
      `SCE: ${fmtPct(imp.sceExact)} (${imp.sceChangedWeight}/${imp.sceUnionWeight} union weight)`,
      `DBR: ${imp.dbrCount} unique indirect requirement(s)`,
      ``,
      ...diffResult.changes
        .filter((c) => c.primaryChangeType !== 'unchanged')
        .map(
          (c) =>
            `- [${c.changeId}] (${c.changeTypes.join(', ')}) [${decisions[c.changeId] ?? c.decision}] ${c.previousTitle ?? c.proposedTitle}`,
        ),
      ``,
      `Note: Unapproved proposed changes do NOT represent agreed client scope.`,
    ]
    await navigator.clipboard.writeText(lines.join('\n'))
    setCopiedReport(true)
    window.setTimeout(() => setCopiedReport(false), 1800)
  }

  const displayImpact = preview?.impact ?? diffResult?.impact

  return (
    <div className="bg-cream">
      <div className="workspace-header-band">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-4 py-6 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-[6px] border border-forest-line bg-forest px-2.5 py-1 font-mono-data text-[11.5px] font-medium text-brass-bright">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Version V{latestSnap.versionNumber} · rev {curRev}</span>
            </div>
            <h1 className="editorial-title text-[clamp(1.75rem,2.6vw,2.25rem)] font-medium leading-[1.16] tracking-[-0.02em] text-ink">
              {t.scopeGuard.title}
            </h1>
            <p className="mt-1.5 max-w-3xl text-[14px] text-ink-secondary">{t.scopeGuard.subtitle}</p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {diffResult ? (
              <button
                type="button"
                onClick={() => void handleCopyReport()}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-border-strong bg-surface px-3 text-[13px] font-medium text-ink hover:bg-sage-soft"
              >
                <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copiedReport ? 'Copied report' : t.scopeGuard.copyReportBtn}</span>
              </button>
            ) : null}
            <Link
              to="/brief"
              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-border-strong bg-surface px-3 text-[13px] font-medium text-ink hover:bg-sage-soft"
            >
              <span>{t.nav.brief}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">

      {errorMsg ? (
        <div role="alert" className="mb-4 flex items-start gap-2 rounded-[8px] border border-missing-border bg-missing-bg px-4 py-3 text-[13px] text-missing-ink">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      ) : null}
      {successMsg ? (
        <div role="status" className="mb-4 rounded-[8px] border border-confirmed-border bg-confirmed-bg px-4 py-3 text-[13px] text-confirmed-ink">
          {successMsg}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* LEFT: Update Input, Impact Dashboard, Side-by-Side Change Review */}
        <div className="min-w-0 space-y-6 lg:col-span-8">
          <section className="rounded-[12px] border border-border-strong bg-surface p-5 shadow-[var(--shadow-sheet)]">
            <h2 className="editorial-title text-[20px] font-medium text-ink">
              Submit client change request
            </h2>
            <p className="mt-1 text-[12.5px] text-ink-muted">{t.scopeGuard.aiDisclosure}</p>

            {/* Two explicit update modes */}
            <fieldset className="mt-4 grid gap-3 sm:grid-cols-2">
              <legend className="sr-only">Client update mode</legend>
              <label
                className={`cursor-pointer rounded-[9px] border p-3 ${
                  mode === 'partial_update' ? 'border-olive bg-sage-soft/55' : 'border-border bg-cream/35'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="radio"
                    name="sg-mode"
                    checked={mode === 'partial_update'}
                    onChange={() => setMode('partial_update')}
                    className="mt-1 accent-[#0F5C4D]"
                  />
                  <div>
                    <span className="block text-[13.5px] font-semibold text-ink">{t.scopeGuard.modePartialTitle}</span>
                    <span className="mt-0.5 block text-[12px] text-ink-secondary">{t.scopeGuard.modePartialDesc}</span>
                  </div>
                </div>
              </label>

              <label
                className={`cursor-pointer rounded-[9px] border p-3 ${
                  mode === 'complete_revision' ? 'border-olive bg-sage-soft/55' : 'border-border bg-cream/35'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="radio"
                    name="sg-mode"
                    checked={mode === 'complete_revision'}
                    onChange={() => setMode('complete_revision')}
                    className="mt-1 accent-[#0F5C4D]"
                  />
                  <div>
                    <span className="block text-[13.5px] font-semibold text-ink">{t.scopeGuard.modeCompleteTitle}</span>
                    <span className="mt-0.5 block text-[12px] text-ink-secondary">{t.scopeGuard.modeCompleteDesc}</span>
                  </div>
                </div>
              </label>
            </fieldset>

            <label htmlFor="scopeguard-update-text" className="sr-only">
              New client update text
            </label>
            <textarea
              id="scopeguard-update-text"
              rows={4}
              value={updateText}
              onChange={(e) => setUpdateText(e.target.value)}
              placeholder={t.scopeGuard.updatePlaceholder}
              className="mt-4 w-full rounded-[9px] border border-border-strong bg-cream/55 p-3 text-[13.5px] text-ink focus:border-olive"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={isAnalyzing || updateText.trim().length < 5}
                onClick={() => void handleAnalyze()}
                className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-olive px-4 text-[13.5px] font-medium text-surface hover:bg-olive-hover disabled:opacity-55"
              >
                {isAnalyzing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <GitCommit className="h-4 w-4" aria-hidden="true" />}
                <span>{isAnalyzing ? t.scopeGuard.analyzingBtn : t.scopeGuard.analyzeBtn}</span>
              </button>
              {providerBanner ? <span className="text-[12px] text-ink-muted">{providerBanner}</span> : null}
            </div>
          </section>

          {/* Impact Dashboard — signature dark-forest SCE / DBR readout band */}
          {displayImpact ? (
            <section
              aria-label="Change impact metrics"
              className="forest-band drafting-grid-dark grid gap-px overflow-hidden rounded-[14px] border border-forest-line bg-forest-line shadow-[var(--shadow-folio)] sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="bg-forest p-4 text-forest-ink">
                <span className="block text-[11px] font-medium text-forest-muted">Baseline → Proposed PRS</span>
                <span className="editorial-title mt-1.5 block tabular-nums text-[22px] font-medium leading-tight text-forest-ink">
                  {fmtPct(displayImpact.baselinePrsExact)} → {fmtPct(displayImpact.proposedPrsExact)}
                </span>
                <span className="font-mono-data mt-1 block text-[11.5px] text-[#68d3b8]">{fmtDelta(displayImpact.prsDeltaPoints)}</span>
              </div>
              <div className="bg-forest-elevated p-4 text-forest-ink">
                <span className="block text-[11px] font-semibold text-brass-bright">Scope Change Exposure (SCE)</span>
                <span className="editorial-title mt-1.5 block tabular-nums text-[26px] font-medium leading-tight text-brass-bright">
                  {fmtPct(displayImpact.sceExact)}
                </span>
                <span className="font-mono-data mt-1 block text-[11px] text-forest-muted">
                  {displayImpact.sceChangedWeight}/{displayImpact.sceUnionWeight} union weight
                </span>
              </div>
              <div className="bg-forest p-4 text-forest-ink">
                <span className="block text-[11px] font-medium text-forest-muted">Dependency Blast Radius (DBR)</span>
                <span className="editorial-title mt-1.5 block tabular-nums text-[24px] font-medium leading-tight text-forest-ink">
                  {displayImpact.dbrCount} indirect
                </span>
                <span className="font-mono-data mt-1 block text-[11px] text-forest-muted">
                  {displayImpact.directChangedCount} direct · {displayImpact.combinedAffectedCount} total
                </span>
              </div>
              <div className="bg-forest p-4 text-forest-ink">
                <span className="block text-[11px] font-medium text-forest-muted">Inferred / Blockers</span>
                <span className="editorial-title mt-1.5 block tabular-nums text-[24px] font-medium leading-tight text-forest-ink">
                  {displayImpact.affectedExistingBlockerIds.length} blocker(s)
                </span>
                <span className="font-mono-data mt-1 block text-[11px] text-forest-muted">
                  +{displayImpact.newBlockerIds.length} new · {displayImpact.inferredCandidateImpacts.length} inferred
                </span>
              </div>
            </section>
          ) : null}

          {/* Side-by-Side (Desktop) / Stacked (Mobile) Change Review */}
          {diffResult ? (
            <section className="rounded-[12px] border border-border-strong bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="editorial-title text-[20px] font-medium text-ink">
                  Proposed changes ({filteredChanges.length})
                </h2>
                <div className="flex flex-wrap gap-1.5 text-[11.5px]">
                  {(['all', 'added', 'modified', 'removed', 'conflict', 'scope', 'uncertain', 'unchanged'] as FilterKey[]).map((fk) => (
                    <button
                      key={fk}
                      type="button"
                      onClick={() => setFilter(fk)}
                      className={`rounded-[6px] border px-2 py-0.5 capitalize ${
                        filter === fk
                          ? 'border-olive bg-olive text-surface'
                          : 'border-border bg-cream text-ink-secondary hover:bg-sage-soft'
                      }`}
                    >
                      {fk}
                    </button>
                  ))}
                </div>
              </div>

              <ul className="mt-4 space-y-3">
                {filteredChanges.map((ch) => {
                  const curDec = decisions[ch.changeId] ?? ch.decision
                  return (
                    <li key={ch.changeId} className="rounded-[10px] border border-border bg-cream/35 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                          <span className="tabular-nums font-semibold text-olive">{ch.changeId}</span>
                          {ch.changeTypes.map((ct) => (
                            <span key={ct} className={`rounded-[5px] border px-2 py-0.5 font-medium ${changeBadgeStyle(ct)}`}>
                              {ct.replaceAll('_', ' ')}
                            </span>
                          ))}
                          {ch.hasHistoricalAudioEvidence ? (
                            <span className="rounded-[5px] border border-border-strong bg-surface px-2 py-0.5 text-ink-secondary">
                              Audio-backed baseline
                            </span>
                          ) : null}
                        </div>
                        <span className="tabular-nums text-[11.5px] text-ink-muted">
                          {ch.oldRequirementId ?? ch.newRequirementId ?? '—'}
                          {ch.matchScore !== null ? ` · M=${ch.matchScore.toFixed(2)}` : ''}
                        </span>
                      </div>

                      <div className="mt-3 grid gap-4 md:grid-cols-2">
                        <div className="min-w-0 border-l-2 border-border-strong pl-3.5 text-[12.5px]">
                          <span className="block text-[11px] font-semibold text-ink-muted">Previous (V{latestSnap.versionNumber})</span>
                          <p className="mt-1 font-semibold text-ink">{ch.previousTitle ?? '— (New requirement)'}</p>
                          <p className="mt-0.5 leading-relaxed text-ink-secondary">{ch.previousDescription ?? 'Not present in baseline.'}</p>
                          {ch.previousScopeMembership ? (
                            <span className="mt-1.5 inline-block tabular-nums text-[11px] text-ink-muted">
                              Scope: {ch.previousScopeMembership.replaceAll('_', ' ')} · w = {ch.previousWeight}
                            </span>
                          ) : null}
                        </div>

                        <div className="min-w-0 border-l-2 border-dashed border-olive/55 bg-sage-soft/25 py-1 pl-3.5 pr-2 text-[12.5px]">
                          <span className="block text-[11px] font-semibold text-olive">Proposed</span>
                          <p className="mt-1 font-semibold text-ink">{ch.proposedTitle ?? '— (Proposed removal)'}</p>
                          <p className="mt-0.5 leading-relaxed text-ink-secondary">{ch.proposedDescription ?? 'Omitted or removed.'}</p>
                          {ch.proposedScopeMembership ? (
                            <span className="mt-1.5 inline-block tabular-nums text-[11px] text-ink-secondary">
                              Scope: {ch.proposedScopeMembership.replaceAll('_', ' ')} · w = {ch.proposedWeight}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {ch.conflictKind === 'simultaneous_contradiction' ? (
                        <p className="mt-2 flex items-start gap-1.5 text-[12px] text-unclear-ink">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Conflict: {ch.clarificationQuestion ?? ch.matchRationale}</span>
                        </p>
                      ) : (
                        <p className="mt-2 text-[11.5px] text-ink-muted">{ch.matchRationale}</p>
                      )}

                      {ch.primaryChangeType !== 'unchanged' ? (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-border/70 pt-2.5">
                          <button
                            type="button"
                            onClick={() => setDecision(ch.changeId, 'approved')}
                            aria-pressed={curDec === 'approved'}
                            className={`inline-flex h-8 items-center gap-1 rounded-[7px] border px-2.5 text-[12px] font-medium ${
                              curDec === 'approved'
                                ? 'border-olive bg-olive text-surface'
                                : 'border-confirmed-border bg-confirmed-bg/60 text-confirmed-ink'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDecision(ch.changeId, 'rejected')}
                            aria-pressed={curDec === 'rejected'}
                            className={`inline-flex h-8 items-center gap-1 rounded-[7px] border px-2.5 text-[12px] font-medium ${
                              curDec === 'rejected'
                                ? 'border-missing-ink bg-missing-bg text-missing-ink'
                                : 'border-missing-border bg-surface text-missing-ink'
                            }`}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Reject</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDecision(ch.changeId, 'deferred')}
                            aria-pressed={curDec === 'deferred'}
                            className="inline-flex h-8 items-center gap-1 rounded-[7px] border border-border-strong bg-surface px-2.5 text-[12px] text-ink-secondary"
                          >
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Defer</span>
                          </button>
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}
        </div>

        {/* RIGHT: Approval Commit Rail + Version Timeline */}
        <aside className="min-w-0 space-y-6 lg:col-span-4">
          {diffResult ? (
            <section className="rounded-[12px] border border-border-strong bg-surface p-5 shadow-[var(--shadow-sheet)]">
              <h2 className="text-[16px] font-semibold text-ink">Approval & Version Commit</h2>
              <div className="mt-3 space-y-3">
                <input
                  type="text"
                  aria-label="Next version name"
                  placeholder={`V${activeSnapshots.length + 1} — Approved client update`}
                  value={versionName}
                  onChange={(e) => setVersionName(e.target.value)}
                  maxLength={100}
                  className="h-9 w-full rounded-[7px] border border-border-strong bg-cream px-3 text-[13px] text-ink"
                />
                <button
                  type="button"
                  disabled={isMutating}
                  onClick={() => void handlePreview()}
                  className="inline-flex h-9 w-full items-center justify-center rounded-[8px] border border-border-strong bg-surface px-3 text-[13px] font-medium text-ink hover:bg-sage-soft"
                >
                  {t.scopeGuard.previewBtn}
                </button>

                {preview ? (
                  <div className="rounded-[8px] border border-border bg-sage-soft/50 p-3 text-[12px]">
                    <p className="font-semibold text-ink">
                      V{preview.baselineVersionNumber} → V{preview.proposedVersionNumber} ({preview.approvedCount} approved)
                    </p>
                    <p className="mt-1 tabular-nums text-ink-secondary">
                      +{preview.addedCount} added · ~{preview.modifiedCount} mod · −{preview.removedCount} rem · {preview.scopeMembershipChangedCount} scope
                    </p>
                    <p className="mt-1 tabular-nums text-ink-secondary">
                      PRS: {fmtPct(preview.impact.baselinePrsExact)} → {fmtPct(preview.impact.proposedPrsExact)} · SCE {fmtPct(preview.impact.sceExact)}
                    </p>
                  </div>
                ) : null}

                <label className="flex cursor-pointer items-start gap-2 text-[12px] text-ink">
                  <input
                    id="scopeguard-explicit-approve"
                    type="checkbox"
                    checked={explicitApproved}
                    onChange={(e) => setExplicitApproved(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#0F5C4D]"
                  />
                  <span>{t.scopeGuard.approvalCheckbox}</span>
                </label>

                <label className="flex cursor-pointer items-start gap-2 text-[11.5px] text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={retainConflicts}
                    onChange={(e) => setRetainConflicts(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#0F5C4D]"
                  />
                  <span>{t.scopeGuard.retainConflictsCheckbox}</span>
                </label>

                <button
                  type="button"
                  disabled={!explicitApproved || isMutating || activeSnapshots.length >= 10}
                  onClick={() => void handleApply()}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[8px] bg-olive px-4 text-[13.5px] font-medium text-surface hover:bg-olive-hover disabled:opacity-55"
                >
                  {isMutating ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                  <span>{t.scopeGuard.applyBtn}</span>
                </button>
              </div>
            </section>
          ) : null}

          <section className="rounded-[12px] border border-border-strong bg-surface p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-olive" aria-hidden="true" />
                <h2 className="text-[15.5px] font-semibold text-ink">{t.scopeGuard.timelineHeading}</h2>
              </div>
              <span className="tabular-nums text-[11.5px] text-ink-muted">{activeSnapshots.length} / 10</span>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-snug text-ink-muted">
              Snapshots capture explicit ScopeGuard commits only (not signed server records). Clarifications and approved additions update the active revision directly.
            </p>
            {latestSnap.scopeRevisionId !== curRev ? (
              <p className="mt-2 rounded-[7px] border border-unclear-border bg-unclear-bg px-2.5 py-1.5 text-[11.5px] text-unclear-ink">
                Active revision ({curRev}) is ahead of V{latestSnap.versionNumber} ({latestSnap.scopeRevisionId}); new ScopeGuard diffs compare against your active revision.
              </p>
            ) : null}

            <ol className="relative mt-4 space-y-3 pl-5 before:absolute before:bottom-3 before:left-[7px] before:top-3 before:w-[1.5px] before:bg-border-strong">
              {activeSnapshots.map((snap, idx) => {
                const isCurrent = idx === activeSnapshots.length - 1
                return (
                <li
                  key={snap.snapshotId}
                  className="relative rounded-[9px] border border-border bg-cream/45 p-3 text-[12.5px]"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[18px] top-4 h-3 w-3 rounded-full border-2 ${
                      isCurrent
                        ? 'border-forest bg-brass-bright'
                        : 'border-olive bg-paper'
                    }`}
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-ink">{snap.versionName}</p>
                      <p className="font-mono-data mt-0.5 text-[11px] text-ink-muted">
                        PRS {snap.analysis.readiness.score ?? 'N/A'}% · {snap.scopeRevisionId} · {snap.changeCount} Δ
                      </p>
                    </div>
                    {isCurrent ? (
                      <span className="rounded-[5px] border border-confirmed-border bg-confirmed-bg px-1.5 py-0.5 text-[10.5px] font-medium text-confirmed-ink">
                        Current
                      </span>
                    ) : null}
                  </div>
                  {idx < activeSnapshots.length - 1 ? (
                    <button
                      type="button"
                      disabled={isMutating || activeSnapshots.length >= 10}
                      onClick={() => void handleRestore(snap)}
                      className="mt-2 inline-flex h-7 items-center gap-1 rounded-[6px] border border-border-strong bg-surface px-2.5 text-[11.5px] font-medium text-ink hover:bg-sage-soft disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>{t.scopeGuard.restoreBtn}</span>
                    </button>
                  ) : null}
                </li>
                )
              })}
            </ol>

            {activeSnapshots.length >= 2 ? (
              <button
                type="button"
                onClick={() => void handleCompareLatestPrev()}
                className="mt-3 inline-flex h-8 w-full items-center justify-center rounded-[7px] border border-border-strong bg-surface px-3 text-[12px] font-medium text-ink hover:bg-sage-soft"
              >
                Compare latest two versions
              </button>
            ) : null}

            {compareOut ? (
              <div className="mt-3 rounded-[8px] border border-border bg-sage-soft/45 p-2.5 text-[11.5px] text-ink-secondary">
                <strong className="text-ink">
                  V{compareOut.baseVersionNumber} vs V{compareOut.targetVersionNumber}:
                </strong>{' '}
                SCE {fmtPct(compareOut.impact.sceExact)} · DBR {compareOut.impact.dbrCount} · ΔPRS {fmtDelta(compareOut.impact.prsDeltaPoints)}
              </div>
            ) : null}
          </section>
        </aside>
      </div>
      </div>
    </div>
  )
}

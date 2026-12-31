import type { AnalysisResult } from '../types/briefready'
import type { RecommendationItem } from '../types/recommendations'
import type {
  ChangeReviewDecision,
  ExtractedUpdateClause,
  ProjectVersionSnapshot,
  ScopeApprovalResult,
  ScopeChangeCandidate,
  ScopeCompareResult,
  ScopeDiffResult,
  ScopeInterpretResult,
  ScopePreviewResult,
  ScopeSourceDocument,
  ScopeUpdateMode,
} from '../types/scopeguard'

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

function apiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path
}

async function postJson<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok) {
    let msg = 'ScopeGuard request failed.'
    try {
      const data = (await res.json()) as { error?: { message?: string } }
      if (data?.error?.message) msg = data.error.message
    } catch {
      // safe fallback
    }
    throw new Error(msg)
  }
  return (await res.json()) as T
}

export function interpretScopeUpdate(
  params: { analysis: AnalysisResult; updateText: string; mode: ScopeUpdateMode },
  signal?: AbortSignal,
): Promise<ScopeInterpretResult> {
  return postJson<ScopeInterpretResult>('/api/v1/scopeguard/interpret', params, signal)
}

export function diffScopeUpdate(
  params: {
    analysis: AnalysisResult
    updateText: string
    mode: ScopeUpdateMode
    sourceDocument?: ScopeSourceDocument | null
    interpretedClauses?: ExtractedUpdateClause[]
    existingRecommendations?: RecommendationItem[]
    baselineVersionNumber: number
  },
  signal?: AbortSignal,
): Promise<ScopeDiffResult> {
  return postJson<ScopeDiffResult>('/api/v1/scopeguard/diff', params, signal)
}

export function previewScopeChanges(
  params: {
    analysis: AnalysisResult
    baselineVersionNumber: number
    changes: ScopeChangeCandidate[]
    decisions: Record<string, ChangeReviewDecision>
    existingRecommendations?: RecommendationItem[]
  },
  signal?: AbortSignal,
): Promise<ScopePreviewResult> {
  return postJson<ScopePreviewResult>('/api/v1/scopeguard/preview', params, signal)
}

export function applyScopeChanges(params: {
  analysis: AnalysisResult
  expectedRevisionId: string
  explicitApprovalConfirmed: boolean
  versionName: string
  sourceDocument?: ScopeSourceDocument | null
  existingSourceDocuments: ScopeSourceDocument[]
  existingVersionCount: number
  parentSnapshotId: string | null
  changes: ScopeChangeCandidate[]
  decisions: Record<string, ChangeReviewDecision>
  retainUnresolvedConflicts: boolean
  existingRecommendations?: RecommendationItem[]
  appliedChangeIds?: string[]
}): Promise<ScopeApprovalResult> {
  return postJson<ScopeApprovalResult>('/api/v1/scopeguard/apply', params)
}

export function compareVersionSnapshots(params: {
  baseSnapshot: ProjectVersionSnapshot
  targetSnapshot: ProjectVersionSnapshot
}): Promise<ScopeCompareResult> {
  return postJson<ScopeCompareResult>('/api/v1/scopeguard/compare', params)
}

export function restoreVersionSnapshot(params: {
  currentAnalysis: AnalysisResult
  expectedRevisionId: string
  restoreSnapshot: ProjectVersionSnapshot
  existingVersionCount: number
  explicitConfirm: boolean
  deletedAudioIds?: string[]
}): Promise<ProjectVersionSnapshot> {
  return postJson<ProjectVersionSnapshot>('/api/v1/scopeguard/restore', params)
}

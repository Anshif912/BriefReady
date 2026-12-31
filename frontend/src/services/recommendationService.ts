import { AnalysisApiError } from './analysisService'
import type { AnalysisResult } from '../types/briefready'
import type {
  GenerateRecommendationsResponse,
  RecommendationItem,
  ScopeImpactSummary,
} from '../types/recommendations'

function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() ?? ''
  return configured.replace(/\/+$/, '')
}

async function postJson<T>(path: string, body: unknown, fallbackError: string): Promise<T> {
  let resp: Response
  try {
    resp = await fetch(`${getApiBaseUrl()}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new AnalysisApiError('BACKEND_UNREACHABLE', fallbackError, true)
  }
  if (!resp.ok) {
    let code = 'RECOMMEND_ERROR'
    let msg = `${fallbackError} (status ${resp.status})`
    try {
      const parsed = (await resp.json()) as { error?: { code?: string; message?: string } }
      if (parsed.error?.code) code = parsed.error.code
      if (parsed.error?.message) msg = parsed.error.message
    } catch {
      // keep safe message
    }
    throw new AnalysisApiError(code, msg, true, resp.status)
  }
  return (await resp.json()) as T
}

export function generateRecommendations(
  analysis: AnalysisResult,
  rejectedTitles: string[],
): Promise<GenerateRecommendationsResponse> {
  return postJson<GenerateRecommendationsResponse>(
    '/api/v1/recommendations/generate',
    { analysis, rejectedTitles },
    'Could not reach recommendation service. Your project scope remains unchanged.',
  )
}

export function previewScopeImpact(
  analysis: AnalysisResult,
  recommendations: RecommendationItem[],
  markConfirmedIds: string[],
): Promise<ScopeImpactSummary> {
  return postJson<ScopeImpactSummary>(
    '/api/v1/recommendations/preview-scope',
    { analysis, recommendations, markConfirmedIds },
    'Could not compute scope impact preview. No changes were applied.',
  )
}

export function applyScopeUpdate(params: {
  analysis: AnalysisResult
  action: 'approve' | 'withdraw'
  expectedRevisionId: string
  explicitApprovalConfirmed: boolean
  clientAuthorizationAsserted: boolean
  recommendationIds: string[]
  markConfirmedIds: string[]
  recommendations: RecommendationItem[]
}): Promise<AnalysisResult> {
  return postJson<AnalysisResult>(
    '/api/v1/recommendations/apply-scope',
    {
      analysis: params.analysis,
      payload: {
        action: params.action,
        expectedRevisionId: params.expectedRevisionId,
        explicitApprovalConfirmed: params.explicitApprovalConfirmed,
        clientAuthorizationAsserted: params.clientAuthorizationAsserted,
        recommendationIds: params.recommendationIds,
        markConfirmedIds: params.markConfirmedIds,
        recommendations: params.recommendations,
      },
    },
    'Could not apply scope update. Canonical project state remains unchanged.',
  )
}

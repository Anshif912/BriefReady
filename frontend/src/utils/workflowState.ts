import type { AnalysisResult } from '../types/briefready'

/**
 * Canonical logical state derived strictly from WorkspaceProvider state.
 * Project-dependent routes only unlock when `isValidAnalysisResult(analysis)` is true.
 */
export type WorkspaceLogicalState = 'empty' | 'draft' | 'analyzing' | 'ready' | 'error'

export interface ServerFeatureCapabilities {
  speechToTextEnabled: boolean
  recommendationEnabled: boolean
  scopeGuardEnabled: boolean
}

export const DEFAULT_SERVER_FEATURE_CAPABILITIES: ServerFeatureCapabilities = {
  speechToTextEnabled: true,
  recommendationEnabled: true,
  scopeGuardEnabled: true,
}

export type RouteAccessReason = 'none' | 'requires_project' | 'feature_disabled'

export interface RouteAccessDecision {
  available: boolean
  reason: RouteAccessReason
}

export const PROJECT_DEPENDENT_ROUTES = [
  '/review',
  '/intelligence',
  '/clarification',
  '/recommendations',
  '/what-if',
  '/scopeguard',
  '/brief',
] as const

export function isValidAnalysisResult(analysis: AnalysisResult | null): boolean {
  return Boolean(
    analysis &&
      analysis.projectRequest &&
      typeof analysis.projectRequest.rawText === 'string' &&
      Array.isArray(analysis.requirements),
  )
}

export function deriveWorkspaceLogicalState(params: {
  hasValidAnalysis: boolean
  isAnalyzing: boolean
  analyzeError: string | null
  rawText: string
  projectName: string
  hasVoiceActivity: boolean
}): WorkspaceLogicalState {
  if (params.isAnalyzing) return 'analyzing'
  if (params.hasValidAnalysis) return 'ready'
  if (params.analyzeError) return 'error'
  if (
    params.rawText.trim().length > 0 ||
    params.projectName.trim().length > 0 ||
    params.hasVoiceActivity
  ) {
    return 'draft'
  }
  return 'empty'
}

export function getRouteAccess(
  path: string,
  hasValidAnalysis: boolean,
  capabilities: ServerFeatureCapabilities,
): RouteAccessDecision {
  if (path === '/request' || path === '/') {
    return { available: true, reason: 'none' }
  }
  if (!hasValidAnalysis) {
    return { available: false, reason: 'requires_project' }
  }
  if (path === '/recommendations' && !capabilities.recommendationEnabled) {
    return { available: false, reason: 'feature_disabled' }
  }
  if (path === '/scopeguard' && !capabilities.scopeGuardEnabled) {
    return { available: false, reason: 'feature_disabled' }
  }
  return { available: true, reason: 'none' }
}

export type WorkflowStepStatus = 'completed' | 'current' | 'available' | 'pending'

export interface HonestStageItem {
  id: 1 | 2 | 3 | 4 | 5 | 6
  status: WorkflowStepStatus
}

/**
 * Derives truthful six-stage workflow status strictly from actual project state,
 * never marking stages completed merely because a user visited a route.
 */
export function deriveSixStageStatuses(params: {
  pathname: string
  hasValidAnalysis: boolean
  isAnalyzing: boolean
  analysis: AnalysisResult | null
}): HonestStageItem[] {
  const { pathname, hasValidAnalysis, isAnalyzing, analysis } = params

  const hasRequirements = Boolean(analysis && analysis.requirements.length > 0)
  const allActiveConfirmed = Boolean(
    hasRequirements &&
      analysis!.requirements.every((req) => req.excludedFromScore || req.status === 'confirmed'),
  )
  const allClarificationsResolved = Boolean(
    hasValidAnalysis && analysis && analysis.questions.length === 0,
  )
  const fullyReadyForDev = Boolean(
    hasValidAnalysis &&
      analysis &&
      analysis.readiness.score === 100 &&
      analysis.readiness.criticalBlockerCount === 0 &&
      analysis.readiness.readyAllowed !== false,
  )

  return [
    {
      id: 1,
      status:
        pathname === '/request'
          ? 'current'
          : hasValidAnalysis
            ? 'completed'
            : 'available',
    },
    {
      id: 2,
      status: hasValidAnalysis
        ? 'completed'
        : isAnalyzing
          ? 'current'
          : 'pending',
    },
    {
      id: 3,
      status:
        pathname === '/review'
          ? 'current'
          : !hasValidAnalysis
            ? 'pending'
            : allActiveConfirmed
              ? 'completed'
              : 'available',
    },
    {
      id: 4,
      status:
        pathname === '/intelligence'
          ? 'current'
          : !hasValidAnalysis
            ? 'pending'
            : fullyReadyForDev
              ? 'completed'
              : 'available',
    },
    {
      id: 5,
      status:
        pathname === '/clarification'
          ? 'current'
          : !hasValidAnalysis
            ? 'pending'
            : allClarificationsResolved
              ? 'completed'
              : 'available',
    },
    {
      id: 6,
      status:
        pathname === '/brief'
          ? 'current'
          : !hasValidAnalysis
            ? 'pending'
            : fullyReadyForDev
              ? 'completed'
              : 'available',
    },
  ]
}

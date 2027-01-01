import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useWorkspace } from '../hooks/useWorkspace'
import { getRouteAccess } from '../utils/workflowState'

export interface WorkspaceGuardLocationState {
  guardReason?: 'requires_project' | 'feature_disabled'
  blockedPath?: string
}

interface WorkspaceRouteGuardProps {
  routePath: string
  children: ReactNode
}

/**
 * State-aware client-side workflow guard.
 * Wraps Suspense so locked routes redirect cleanly to /request via history replacement
 * without flashing loading skeletons, creating redirect loops, or triggering AI calls.
 */
export function WorkspaceRouteGuard({ routePath, children }: WorkspaceRouteGuardProps) {
  const { hasValidAnalysis, serverCapabilities } = useWorkspace()
  const access = getRouteAccess(routePath, hasValidAnalysis, serverCapabilities)

  if (!access.available) {
    const state: WorkspaceGuardLocationState = {
      guardReason: access.reason === 'feature_disabled' ? 'feature_disabled' : 'requires_project',
      blockedPath: routePath,
    }
    return <Navigate to="/request" replace state={state} />
  }

  return <>{children}</>
}

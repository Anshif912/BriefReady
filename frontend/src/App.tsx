import { Suspense, lazy } from 'react'
import { MotionConfig } from 'framer-motion'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { WorkspaceRouteGuard } from './components/WorkspaceRouteGuard'
import { WorkspaceProvider } from './hooks/WorkspaceProvider'
import { I18nProvider } from './i18n/I18nProvider'
import { LandingPage } from './pages/LandingPage'

// Route-based code splitting keeps heavy dependencies (e.g. React Flow on /intelligence)
// out of the initial landing bundle for fast first load.
const RequestPage = lazy(() =>
  import('./pages/RequestPage').then((m) => ({ default: m.RequestPage })),
)
const ReviewPage = lazy(() =>
  import('./pages/ReviewPage').then((m) => ({ default: m.ReviewPage })),
)
const IntelligencePage = lazy(() =>
  import('./pages/IntelligencePage').then((m) => ({ default: m.IntelligencePage })),
)
const ClarificationPage = lazy(() =>
  import('./pages/ClarificationPage').then((m) => ({ default: m.ClarificationPage })),
)
const BriefPage = lazy(() =>
  import('./pages/BriefPage').then((m) => ({ default: m.BriefPage })),
)
const RecommendationsPage = lazy(() =>
  import('./pages/RecommendationsPage').then((m) => ({ default: m.RecommendationsPage })),
)
const WhatIfPage = lazy(() =>
  import('./pages/WhatIfPage').then((m) => ({ default: m.WhatIfPage })),
)
const ScopeGuardPage = lazy(() =>
  import('./pages/ScopeGuardPage').then((m) => ({ default: m.ScopeGuardPage })),
)

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10"
    >
      <span className="sr-only">Loading workspace view</span>
      <div className="space-y-6" aria-hidden="true">
        <div className="space-y-2.5">
          <div className="skeleton-line h-8 w-64 max-w-[70%]" />
          <div className="skeleton-line h-4 w-96 max-w-[85%]" />
        </div>
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="skeleton-line h-64 rounded-[12px] lg:col-span-5" />
          <div className="space-y-3 lg:col-span-7">
            <div className="skeleton-line h-12 rounded-[10px]" />
            <div className="skeleton-line h-28 rounded-[10px]" />
            <div className="skeleton-line h-28 rounded-[10px]" />
          </div>
        </div>
      </div>
    </div>
  )
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <I18nProvider>
          <WorkspaceProvider>
            <AppLayout>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route
                  path="/request"
                  element={
                    <Suspense fallback={<RouteLoadingFallback />}>
                      <RequestPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/review"
                  element={
                    <WorkspaceRouteGuard routePath="/review">
                      <Suspense fallback={<RouteLoadingFallback />}>
                        <ReviewPage />
                      </Suspense>
                    </WorkspaceRouteGuard>
                  }
                />
                <Route
                  path="/intelligence"
                  element={
                    <WorkspaceRouteGuard routePath="/intelligence">
                      <Suspense fallback={<RouteLoadingFallback />}>
                        <IntelligencePage />
                      </Suspense>
                    </WorkspaceRouteGuard>
                  }
                />
                <Route
                  path="/clarification"
                  element={
                    <WorkspaceRouteGuard routePath="/clarification">
                      <Suspense fallback={<RouteLoadingFallback />}>
                        <ClarificationPage />
                      </Suspense>
                    </WorkspaceRouteGuard>
                  }
                />
                <Route
                  path="/recommendations"
                  element={
                    <WorkspaceRouteGuard routePath="/recommendations">
                      <Suspense fallback={<RouteLoadingFallback />}>
                        <RecommendationsPage />
                      </Suspense>
                    </WorkspaceRouteGuard>
                  }
                />
                <Route
                  path="/what-if"
                  element={
                    <WorkspaceRouteGuard routePath="/what-if">
                      <Suspense fallback={<RouteLoadingFallback />}>
                        <WhatIfPage />
                      </Suspense>
                    </WorkspaceRouteGuard>
                  }
                />
                <Route
                  path="/scopeguard"
                  element={
                    <WorkspaceRouteGuard routePath="/scopeguard">
                      <Suspense fallback={<RouteLoadingFallback />}>
                        <ScopeGuardPage />
                      </Suspense>
                    </WorkspaceRouteGuard>
                  }
                />
                <Route
                  path="/brief"
                  element={
                    <WorkspaceRouteGuard routePath="/brief">
                      <Suspense fallback={<RouteLoadingFallback />}>
                        <BriefPage />
                      </Suspense>
                    </WorkspaceRouteGuard>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </AppLayout>
          </WorkspaceProvider>
        </I18nProvider>
      </BrowserRouter>
    </MotionConfig>
  )
}

export default App

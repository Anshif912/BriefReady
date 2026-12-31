import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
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
      className="mx-auto max-w-[1440px] px-4 py-16 text-center text-[14px] text-ink-muted sm:px-6 lg:px-8"
    >
      Loading workspace view...
    </div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <I18nProvider>
        <WorkspaceProvider>
          <AppLayout>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/request" element={<RequestPage />} />
                <Route path="/review" element={<ReviewPage />} />
                <Route path="/intelligence" element={<IntelligencePage />} />
                <Route path="/clarification" element={<ClarificationPage />} />
                <Route path="/recommendations" element={<RecommendationsPage />} />
                <Route path="/what-if" element={<WhatIfPage />} />
                <Route path="/scopeguard" element={<ScopeGuardPage />} />
                <Route path="/brief" element={<BriefPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </AppLayout>
        </WorkspaceProvider>
      </I18nProvider>
    </BrowserRouter>
  )
}

export default App

import { useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { BriefReadyLogo } from './BriefReadyLogo'
import { LanguageSelector } from './LanguageSelector'
import { useWorkspace } from '../hooks/useWorkspace'
import { useI18n } from '../i18n/useI18n'
import { AnalysisModeBadge } from './StatusBadge'

interface StageStep {
  number: number
  label: string
  shortLabel: string
  to: string
  matchPaths: string[]
}

const WORKFLOW_STAGES: StageStep[] = [
  { number: 1, label: 'Request', shortLabel: 'Request', to: '/request', matchPaths: ['/request'] },
  { number: 2, label: 'Review', shortLabel: 'Review', to: '/review', matchPaths: ['/review'] },
  {
    number: 3,
    label: 'Resolve',
    shortLabel: 'Resolve',
    to: '/intelligence',
    matchPaths: ['/intelligence'],
  },
  {
    number: 4,
    label: 'Clarify',
    shortLabel: 'Clarify',
    to: '/clarification',
    matchPaths: ['/clarification'],
  },
  {
    number: 5,
    label: 'Recommend',
    shortLabel: 'Recommend',
    to: '/recommendations',
    matchPaths: ['/recommendations'],
  },
  {
    number: 6,
    label: 'What-If',
    shortLabel: 'What-If',
    to: '/what-if',
    matchPaths: ['/what-if'],
  },
  {
    number: 7,
    label: 'ScopeGuard',
    shortLabel: 'ScopeGuard',
    to: '/scopeguard',
    matchPaths: ['/scopeguard'],
  },
  { number: 8, label: 'Brief', shortLabel: 'Brief', to: '/brief', matchPaths: ['/brief'] },
]

export function AppLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const { analysis, hasSavedDraft } = useWorkspace()
  const { t, uiLang } = useI18n()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const useWideNavBreakpoint = uiLang === 'ta' || uiLang === 'hi'

  const navLabels: Record<string, string> = {
    '/request': t.nav.request,
    '/review': t.nav.review,
    '/intelligence': t.nav.resolve,
    '/clarification': t.nav.clarify,
    '/recommendations': t.recommend.navLabel,
    '/what-if': t.whatIf.navLabel,
    '/scopeguard': t.scopeGuard.navLabel,
    '/brief': t.nav.brief,
  }

  const isLanding = pathname === '/'
  const activeStageIndex = WORKFLOW_STAGES.findIndex((s) => s.matchPaths.includes(pathname))
  const progressPct =
    activeStageIndex >= 0 ? Math.round(((activeStageIndex + 1) / WORKFLOW_STAGES.length) * 100) : 0

  return (
    <div className={`flex min-h-screen flex-col ${isLanding ? 'bg-cream text-ink' : 'bg-cream text-ink'}`}>
      <a href="#main-content" className="skip-link">
        {t.app.skipToMain}
      </a>

      <header
        className={`no-print sticky top-0 z-40 border-b backdrop-blur-sm transition-colors duration-200 ${
          isLanding
            ? 'forest-band border-forest-line bg-forest/95 text-forest-ink'
            : 'border-border bg-cream/95 text-ink'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="shrink-0 rounded-[6px] focus-visible:outline-offset-4">
            <BriefReadyLogo size="md" tone={isLanding ? 'dark' : 'light'} />
          </Link>

          {/* Desktop navigation (polysyllabic HI/TA collapse cleanly at lg to prevent 1024px overflow) */}
          <nav
            aria-label="Primary navigation"
            className={`hidden items-center gap-0.5 ${useWideNavBreakpoint ? 'xl:flex' : 'lg:flex'}`}
          >
            {WORKFLOW_STAGES.map((stage) => {
              const isActive = stage.matchPaths.includes(pathname)
              return (
                <NavLink
                  key={stage.to}
                  to={stage.to}
                  className={`inline-flex h-9 items-center whitespace-nowrap rounded-[8px] px-2 text-[13px] font-medium transition-[background-color,color] duration-150 xl:px-2.5 xl:text-[13.5px] ${
                    isLanding
                      ? isActive
                        ? 'nav-link-active nav-link-active-dark bg-forest-elevated text-forest-ink'
                        : 'text-forest-muted hover:bg-forest-elevated/80 hover:text-forest-ink'
                      : isActive
                        ? 'nav-link-active bg-sage-soft/75 text-ink'
                        : 'text-ink-secondary hover:bg-sage-soft/55 hover:text-ink'
                  }`}
                >
                  <span>{navLabels[stage.to] ?? stage.label}</span>
                </NavLink>
              )
            })}
          </nav>

          <div className={`hidden items-center gap-2.5 ${useWideNavBreakpoint ? 'xl:flex' : 'lg:flex'}`}>
            {analysis && !isLanding ? (
              <span className="hidden xl:inline-flex">
                <AnalysisModeBadge mode={analysis.mode} />
              </span>
            ) : null}
            <LanguageSelector tone={isLanding ? 'dark' : 'light'} />
            {isLanding ? (
              <Link
                to="/request"
                className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[8px] bg-sage px-4 text-[13.5px] font-semibold text-forest transition-[background-color,transform] duration-150 hover:bg-paper active:scale-[0.98]"
              >
                {t.nav.reviewRequestCta}
              </Link>
            ) : (
              <Link
                to="/request"
                className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-[8px] border border-border-strong bg-surface px-3.5 text-[13px] font-medium text-ink transition-colors duration-150 hover:bg-sage-soft"
              >
                {hasSavedDraft ? t.nav.draftSavedCta : t.nav.editRequestCta}
              </Link>
            )}
          </div>

          {/* Mobile & tablet language + menu toggle */}
          <div className={`flex shrink-0 items-center gap-2 ${useWideNavBreakpoint ? 'xl:hidden' : 'lg:hidden'}`}>
            <LanguageSelector compact tone={isLanding ? 'dark' : 'light'} />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border ${
                isLanding
                  ? 'border-forest-line bg-forest-elevated text-forest-ink'
                  : 'border-border-strong bg-surface text-ink'
              }`}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-panel"
              aria-label={mobileMenuOpen ? t.app.closeMenu : t.app.openMenu}
            >
              {mobileMenuOpen ? (
                <X className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Menu className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Six-stage contextual indicator strip inside workspace views */}
        {!isLanding && activeStageIndex >= 0 ? (
          <div className="relative border-t border-border/80 bg-surface/85">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6 lg:px-8">
              <ol
                aria-label="BriefReady six-stage workflow"
                className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px]"
              >
                {[
                  { id: 1, label: t.stages.s1, active: pathname === '/request' },
                  { id: 2, label: t.stages.s2, active: pathname === '/request' && Boolean(analysis) },
                  { id: 3, label: t.stages.s3, active: pathname === '/review' },
                  { id: 4, label: t.stages.s4, active: pathname === '/intelligence' },
                  { id: 5, label: t.stages.s5, active: pathname === '/clarification' },
                  { id: 6, label: t.stages.s6, active: pathname === '/brief' },
                ].map((step, idx, arr) => {
                  const stageReached =
                    (step.id === 1 && true) ||
                    (step.id === 2 && Boolean(analysis)) ||
                    (step.id === 3 && activeStageIndex >= 1) ||
                    (step.id === 4 && activeStageIndex >= 2) ||
                    (step.id === 5 && activeStageIndex >= 3) ||
                    (step.id === 6 && activeStageIndex >= 4)

                  return (
                    <li key={step.id} className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[5px] px-2 py-0.5 transition-colors duration-200 ${
                          step.active
                            ? 'bg-forest font-semibold text-forest-ink'
                            : stageReached
                              ? 'text-ink-secondary'
                              : 'text-ink-muted'
                        }`}
                      >
                        <span
                          className={`font-mono-data text-[10.5px] ${
                            step.active ? 'text-brass-bright' : ''
                          }`}
                        >
                          {step.id}
                        </span>
                        <span>{step.label}</span>
                      </span>
                      {idx < arr.length - 1 ? (
                        <span className="hidden h-px w-2.5 bg-border-strong sm:inline-block" aria-hidden="true" />
                      ) : null}
                    </li>
                  )
                })}
              </ol>
              {analysis ? (
                <p className="hidden shrink-0 font-medium text-[12px] text-ink-muted xl:block">
                  {analysis.projectRequest.projectName}
                </p>
              ) : null}
            </div>
            {/* Live horizontal progress hairline */}
            <div className="h-[2px] w-full bg-border/60" aria-hidden="true">
              <div
                className="h-full bg-olive transition-[width] duration-300 ease-[var(--ease-editorial)]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        ) : null}

        {/* Mobile & tablet navigation drawer */}
        {mobileMenuOpen ? (
          <nav
            id="mobile-nav-panel"
            aria-label="Mobile navigation"
            className={`border-t px-4 py-3 ${useWideNavBreakpoint ? 'xl:hidden' : 'lg:hidden'} ${
              isLanding
                ? 'border-forest-line bg-forest text-forest-ink'
                : 'border-border bg-surface text-ink'
            }`}
          >
            <div className="flex flex-col gap-1">
              <NavLink
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex h-10 items-center rounded-[8px] px-3 text-[14px] font-medium ${
                    isLanding
                      ? isActive
                        ? 'bg-forest-elevated text-forest-ink'
                        : 'text-forest-muted'
                      : isActive
                        ? 'bg-sage-soft text-ink'
                        : 'text-ink-secondary'
                  }`
                }
              >
                {t.app.overviewNav}
              </NavLink>
              {WORKFLOW_STAGES.map((stage) => (
                <NavLink
                  key={stage.to}
                  to={stage.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex h-10 items-center gap-2 rounded-[8px] px-3 text-[14px] font-medium ${
                      isLanding
                        ? isActive
                          ? 'bg-forest-elevated text-forest-ink'
                          : 'text-forest-muted'
                        : isActive
                          ? 'bg-sage-soft text-ink'
                          : 'text-ink-secondary'
                    }`
                  }
                >
                  <span
                    className={`font-mono-data text-[12px] ${
                      isLanding ? 'text-brass-bright' : 'text-ink-muted'
                    }`}
                  >
                    {stage.number}
                  </span>
                  <span>{navLabels[stage.to] ?? stage.label}</span>
                </NavLink>
              ))}
              {analysis ? (
                <div className={`mt-2 border-t pt-2 ${isLanding ? 'border-forest-line' : 'border-border'}`}>
                  <AnalysisModeBadge mode={analysis.mode} tone={isLanding ? 'dark' : 'light'} />
                </div>
              ) : null}
            </div>
          </nav>
        ) : null}
      </header>

      <main id="main-content" className="flex-1">
        {/* Route-keyed entrance wrapper keeps WorkspaceProvider & Header mounted (zero state/audio reset) */}
        <div key={pathname} className={isLanding ? '' : 'route-enter'}>
          {children}
        </div>
      </main>

      <footer
        className={`no-print border-t ${
          isLanding
            ? 'forest-band border-forest-line bg-forest-deep text-forest-muted'
            : 'border-border bg-cream text-ink-muted'
        }`}
      >
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-6 text-[13px] lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
            <span
              className={`editorial-title text-[16px] font-medium ${
                isLanding ? 'text-forest-ink' : 'text-ink'
              }`}
            >
              BriefReady
            </span>
            <span>{t.app.tagline}</span>
            <span>Team Supreme Quads</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 font-mono-data text-[12px]">
            <span>{t.app.intelligenceLabel}</span>
            <span>{t.app.noLogin}</span>
            <span>Schema v1.2.0</span>
          </div>
        </div>
      </footer>
    </div>
  )
}

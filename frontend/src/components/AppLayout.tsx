import { useState, type ReactNode } from 'react'
import { motion, useScroll, useSpring } from 'framer-motion'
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
  to: string
  matchPaths: string[]
}

const WORKFLOW_STAGES: StageStep[] = [
  { number: 1, label: 'Request', to: '/request', matchPaths: ['/request'] },
  { number: 2, label: 'Review', to: '/review', matchPaths: ['/review'] },
  { number: 3, label: 'Resolve', to: '/intelligence', matchPaths: ['/intelligence'] },
  { number: 4, label: 'Clarify', to: '/clarification', matchPaths: ['/clarification'] },
  { number: 5, label: 'Recommend', to: '/recommendations', matchPaths: ['/recommendations'] },
  { number: 6, label: 'What-If', to: '/what-if', matchPaths: ['/what-if'] },
  { number: 7, label: 'ScopeGuard', to: '/scopeguard', matchPaths: ['/scopeguard'] },
  { number: 8, label: 'Brief', to: '/brief', matchPaths: ['/brief'] },
]

export function AppLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const { analysis, hasSavedDraft } = useWorkspace()
  const { t, uiLang } = useI18n()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const useWideNavBreakpoint = uiLang === 'ta' || uiLang === 'hi'

  const { scrollYProgress } = useScroll()
  const readingScale = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  })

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
    <div className="flex min-h-screen flex-col bg-cream text-ink">
      <a href="#main-content" className="skip-link">
        {t.app.skipToMain}
      </a>

      {/* Scroll-linked Signal Spruce reading hairline */}
      <motion.div
        aria-hidden="true"
        className="no-print fixed left-0 right-0 top-0 z-50 h-[2px] origin-left bg-olive"
        style={{ scaleX: readingScale }}
      />

      {/* Modern floating pill navigation on airy translucent backdrop */}
      <header
        className={`no-print sticky top-0 z-40 transition-colors duration-200 ${
          isLanding
            ? 'bg-cream/72 backdrop-blur-md'
            : 'border-b border-border/80 bg-white/90 backdrop-blur-md'
        }`}
      >
        <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="shrink-0 rounded-[8px] focus-visible:outline-offset-4">
            <BriefReadyLogo size="md" />
          </Link>

          {/* Centered floating segmented pill bar with spring-animated shared-element indicator */}
          <nav
            aria-label="Primary navigation"
            className={`hidden items-center gap-0.5 rounded-full border border-ink/[0.08] bg-white/92 p-1 shadow-[var(--shadow-nav)] ${
              useWideNavBreakpoint ? 'xl:flex' : 'lg:flex'
            }`}
          >
            {WORKFLOW_STAGES.map((stage) => {
              const isActive = stage.matchPaths.includes(pathname)
              return (
                <NavLink
                  key={stage.to}
                  to={stage.to}
                  className={`relative inline-flex h-8 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors duration-150 ${
                    isActive ? 'text-white' : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="nav-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-full bg-forest"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">{navLabels[stage.to] ?? stage.label}</span>
                </NavLink>
              )
            })}
          </nav>

          <div
            className={`hidden items-center gap-2 ${
              useWideNavBreakpoint ? 'xl:flex' : 'lg:flex'
            }`}
          >
            {analysis && !isLanding ? (
              <span className="hidden xl:inline-flex">
                <AnalysisModeBadge mode={analysis.mode} />
              </span>
            ) : null}
            <LanguageSelector />
            {isLanding ? (
              <Link
                to="/request"
                className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full bg-forest px-4 text-[13px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-forest-elevated active:scale-[0.98]"
              >
                {t.nav.reviewRequestCta}
              </Link>
            ) : (
              <Link
                to="/request"
                className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-full border border-border-strong bg-white px-3.5 text-[13px] font-medium text-ink transition-colors duration-150 hover:bg-sage-soft"
              >
                {hasSavedDraft ? t.nav.draftSavedCta : t.nav.editRequestCta}
              </Link>
            )}
          </div>

          {/* Mobile & tablet language + menu toggle */}
          <div
            className={`flex shrink-0 items-center gap-2 ${
              useWideNavBreakpoint ? 'xl:hidden' : 'lg:hidden'
            }`}
          >
            <LanguageSelector compact />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border-strong bg-white text-ink shadow-[var(--shadow-sheet)]"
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

        {/* Sleek six-stage contextual indicator inside workspace views */}
        {!isLanding && activeStageIndex >= 0 ? (
          <div className="relative border-t border-border/80 bg-cream/85">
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
                    step.id === 1 ||
                    (step.id === 2 && Boolean(analysis)) ||
                    (step.id === 3 && activeStageIndex >= 1) ||
                    (step.id === 4 && activeStageIndex >= 2) ||
                    (step.id === 5 && activeStageIndex >= 3) ||
                    (step.id === 6 && activeStageIndex >= 4)

                  return (
                    <li key={step.id} className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 transition-colors duration-200 ${
                          step.active
                            ? 'bg-olive font-medium text-white'
                            : stageReached
                              ? 'text-ink-secondary'
                              : 'text-ink-muted'
                        }`}
                      >
                        <span className="font-mono-data text-[10.5px]">{step.id}</span>
                        <span>{step.label}</span>
                      </span>
                      {idx < arr.length - 1 ? (
                        <span className="hidden h-px w-2 bg-border-strong sm:inline-block" aria-hidden="true" />
                      ) : null}
                    </li>
                  )
                })}
              </ol>
              {analysis ? (
                <p className="hidden shrink-0 text-[12px] font-medium text-ink-muted xl:block">
                  {analysis.projectRequest.projectName}
                </p>
              ) : null}
            </div>
            <div className="h-[2px] w-full bg-border/60" aria-hidden="true">
              <div
                className="h-full bg-olive transition-[width] duration-300 ease-[var(--ease-editorial)]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        ) : null}

        {/* Mobile & tablet navigation sheet */}
        {mobileMenuOpen ? (
          <nav
            id="mobile-nav-panel"
            aria-label="Mobile navigation"
            className={`border-t border-border bg-white px-4 py-3 shadow-[var(--shadow-popover)] ${
              useWideNavBreakpoint ? 'xl:hidden' : 'lg:hidden'
            }`}
          >
            <div className="flex flex-col gap-1">
              <NavLink
                to="/"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex h-10 items-center rounded-[10px] px-3 text-[14px] font-medium ${
                    isActive ? 'bg-forest text-white' : 'text-ink-secondary hover:bg-sage-soft'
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
                    `flex h-10 items-center gap-2.5 rounded-[10px] px-3 text-[14px] font-medium ${
                      isActive ? 'bg-forest text-white' : 'text-ink-secondary hover:bg-sage-soft'
                    }`
                  }
                >
                  <span className="font-mono-data text-[12px] opacity-70">{stage.number}</span>
                  <span>{navLabels[stage.to] ?? stage.label}</span>
                </NavLink>
              ))}
              {analysis ? (
                <div className="mt-2 border-t border-border pt-2">
                  <AnalysisModeBadge mode={analysis.mode} />
                </div>
              ) : null}
            </div>
          </nav>
        ) : null}
      </header>

      <main id="main-content" className="flex-1">
        <div key={pathname} className={isLanding ? '' : 'route-enter'}>
          {children}
        </div>
      </main>

      <footer className="no-print border-t border-border bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-6 text-[13px] text-ink-muted lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span className="font-semibold tracking-[-0.02em] text-ink">BriefReady</span>
            <span>{t.app.tagline}</span>
            <span>Team Supreme Quads</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono-data text-[11.5px]">
            <span>{t.app.intelligenceLabel}</span>
            <span>{t.app.noLogin}</span>
            <span>Schema v1.2.0</span>
          </div>
        </div>
      </footer>
    </div>
  )
}

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { motion, useReducedMotion, useScroll, useSpring } from 'framer-motion'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AlertCircle, Check, Menu, X } from 'lucide-react'
import { BriefReadyLogo } from './BriefReadyLogo'
import { LanguageSelector } from './LanguageSelector'
import { useWorkspace } from '../hooks/useWorkspace'
import { useI18n } from '../i18n/useI18n'
import { AnalysisModeBadge } from './StatusBadge'
import {
  deriveSixStageStatuses,
  getRouteAccess,
  type WorkflowStepStatus,
} from '../utils/workflowState'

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

type PublicSectionId = 'product' | 'intelligence' | 'how-it-works'

const PUBLIC_SECTIONS: ReadonlyArray<{
  id: PublicSectionId
  labelKey: 'publicProduct' | 'publicIntelligence' | 'publicHowItWorks'
}> = [
  { id: 'product', labelKey: 'publicProduct' },
  { id: 'intelligence', labelKey: 'publicIntelligence' },
  { id: 'how-it-works', labelKey: 'publicHowItWorks' },
]

export function AppLayout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const {
    analysis,
    hasValidAnalysis,
    isAnalyzing,
    hasSavedDraft,
    serverCapabilities,
    ensureCapabilitiesLoaded,
  } = useWorkspace()
  const { t, uiLang } = useI18n()
  const prefersReducedMotion = useReducedMotion()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [activePublicSection, setActivePublicSection] = useState<PublicSectionId>('product')
  const scrollSpyLockedRef = useRef(false)
  const scrollSpyTimerRef = useRef<number | null>(null)
  const [lockedNotice, setLockedNotice] = useState<{
    message: string
    path: string
    route: string
  } | null>(null)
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

  // Load backend capability flags once upon entering workspace routes (zero extra landing calls).
  useEffect(() => {
    if (!isLanding) {
      ensureCapabilitiesLoaded()
    }
  }, [isLanding, ensureCapabilitiesLoaded])

  // Deterministic scroll-spy synced to the active reading line without pushing history entries.
  useEffect(() => {
    if (!isLanding) return

    let rafId = 0
    const syncActiveSection = () => {
      rafId = 0
      if (scrollSpyLockedRef.current) return
      if (window.scrollY < 140) {
        setActivePublicSection('product')
        return
      }
      const nearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 80
      if (nearBottom) {
        setActivePublicSection('how-it-works')
        return
      }
      const readingLine = Math.max(220, Math.round(window.innerHeight * 0.3))
      let matched: PublicSectionId = 'product'
      for (const section of PUBLIC_SECTIONS) {
        const el = document.getElementById(section.id)
        if (el && el.getBoundingClientRect().top <= readingLine) {
          matched = section.id
        }
      }
      setActivePublicSection(matched)
    }

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(syncActiveSection)
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      if (scrollSpyTimerRef.current !== null) {
        window.clearTimeout(scrollSpyTimerRef.current)
        scrollSpyTimerRef.current = null
      }
      scrollSpyLockedRef.current = false
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [isLanding])

  const lockScrollSpyBriefly = () => {
    scrollSpyLockedRef.current = true
    if (scrollSpyTimerRef.current !== null) {
      window.clearTimeout(scrollSpyTimerRef.current)
    }
    scrollSpyTimerRef.current = window.setTimeout(
      () => {
        scrollSpyLockedRef.current = false
        scrollSpyTimerRef.current = null
      },
      prefersReducedMotion ? 80 : 1000,
    )
  }

  const handlePublicSectionClick = (
    event: MouseEvent<HTMLAnchorElement>,
    sectionId: PublicSectionId,
  ) => {
    event.preventDefault()
    setMobileMenuOpen(false)
    setActivePublicSection(sectionId)
    lockScrollSpyBriefly()
    const target = document.getElementById(sectionId)
    if (!target) return
    const behavior: ScrollBehavior = prefersReducedMotion ? 'auto' : 'smooth'
    target.scrollIntoView({ behavior, block: 'start' })
    window.history.replaceState(null, '', `#${sectionId}`)
  }

  const handleLogoClick = (event: MouseEvent<HTMLAnchorElement>) => {
    setMobileMenuOpen(false)
    if (isLanding) {
      event.preventDefault()
      setActivePublicSection('product')
      lockScrollSpyBriefly()
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' })
      window.history.replaceState(null, '', window.location.pathname)
    }
  }

  const visibleLockedNotice =
    lockedNotice &&
    lockedNotice.route === pathname &&
    !(lockedNotice.message === t.nav.lockedRequiresProject && hasValidAnalysis)
      ? lockedNotice
      : null

  const sixStageStatuses = deriveSixStageStatuses({
    pathname,
    hasValidAnalysis,
    isAnalyzing,
    analysis,
  })
  const stageLabels: Record<1 | 2 | 3 | 4 | 5 | 6, string> = {
    1: t.stages.s1,
    2: t.stages.s2,
    3: t.stages.s3,
    4: t.stages.s4,
    5: t.stages.s5,
    6: t.stages.s6,
  }
  const statusSrLabels: Record<WorkflowStepStatus, string> = {
    completed: t.nav.stageCompleted,
    current: t.nav.stageCurrent,
    available: t.nav.stageAvailable,
    pending: t.nav.stagePending,
  }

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

      {/* Floating pill navigation separating public section links from workspace routes */}
      <header
        className={`no-print sticky top-0 z-40 transition-colors duration-200 ${
          isLanding
            ? 'bg-cream/72 backdrop-blur-md'
            : 'border-b border-border/80 bg-white/90 backdrop-blur-md'
        }`}
      >
        <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            onClick={handleLogoClick}
            className="shrink-0 rounded-[8px] focus-visible:outline-offset-4"
          >
            <BriefReadyLogo size="md" />
          </Link>

          {isLanding ? (
            <nav
              aria-label="Primary navigation"
              className={`hidden items-center gap-0.5 rounded-full border border-ink/[0.08] bg-white/92 p-1 shadow-[var(--shadow-nav)] ${
                useWideNavBreakpoint ? 'lg:flex' : 'md:flex'
              }`}
            >
              {PUBLIC_SECTIONS.map((section) => {
                const isActive = activePublicSection === section.id
                return (
                  <a
                    key={section.id}
                    href={`#${section.id}`}
                    onClick={(e) => handlePublicSectionClick(e, section.id)}
                    aria-current={isActive ? 'location' : undefined}
                    className={`relative inline-flex h-8 items-center whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-colors duration-150 ${
                      isActive ? 'text-white' : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="public-nav-active-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-forest"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="relative z-10">{t.nav[section.labelKey]}</span>
                  </a>
                )
              })}
            </nav>
          ) : (
            <nav
              aria-label="Workspace navigation"
              className={`hidden items-center gap-0.5 rounded-full border border-ink/[0.08] bg-white/92 p-1 shadow-[var(--shadow-nav)] ${
                useWideNavBreakpoint ? 'xl:flex' : 'lg:flex'
              }`}
            >
              <span id="workspace-lock-hint-project" className="sr-only">
                {t.nav.lockedRequiresProject}
              </span>
              <span id="workspace-lock-hint-disabled" className="sr-only">
                {t.nav.lockedFeatureDisabled}
              </span>
              {WORKFLOW_STAGES.map((stage) => {
                const isActive = stage.matchPaths.includes(pathname)
                const access = getRouteAccess(stage.to, hasValidAnalysis, serverCapabilities)
                const label = navLabels[stage.to] ?? stage.label

                if (!access.available) {
                  const lockMessage =
                    access.reason === 'feature_disabled'
                      ? t.nav.lockedFeatureDisabled
                      : t.nav.lockedRequiresProject
                  const hintId =
                    access.reason === 'feature_disabled'
                      ? 'workspace-lock-hint-disabled'
                      : 'workspace-lock-hint-project'

                  return (
                    <button
                      key={stage.to}
                      type="button"
                      aria-disabled="true"
                      aria-describedby={hintId}
                      title={lockMessage}
                      data-nav-locked={access.reason}
                      onClick={() =>
                        setLockedNotice({ message: lockMessage, path: stage.to, route: pathname })
                      }
                      className="inline-flex h-8 cursor-not-allowed items-center whitespace-nowrap rounded-full px-3 text-[13px] font-medium text-ink-muted transition-colors duration-150"
                    >
                      <span>{label}</span>
                    </button>
                  )
                }

                return (
                  <NavLink
                    key={stage.to}
                    to={stage.to}
                    onClick={() => setLockedNotice(null)}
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
                    <span className="relative z-10">{label}</span>
                  </NavLink>
                )
              })}
            </nav>
          )}

          <div
            className={`hidden items-center gap-2 ${
              isLanding
                ? useWideNavBreakpoint
                  ? 'lg:flex'
                  : 'md:flex'
                : useWideNavBreakpoint
                  ? 'xl:flex'
                  : 'lg:flex'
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
              isLanding
                ? useWideNavBreakpoint
                  ? 'lg:hidden'
                  : 'md:hidden'
                : useWideNavBreakpoint
                  ? 'xl:hidden'
                  : 'lg:hidden'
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

        {/* Polite inline notice when a user clicks an unavailable workspace pill */}
        {!isLanding && visibleLockedNotice ? (
          <div
            role="status"
            aria-live="polite"
            data-testid="locked-nav-notice"
            className="border-t border-border/80 bg-white px-4 py-2 text-[12.5px] text-ink-secondary sm:px-6 lg:px-8"
          >
            <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-olive" strokeWidth={1.75} aria-hidden="true" />
                <span>{visibleLockedNotice.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setLockedNotice(null)}
                aria-label={t.request.cancel}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-ink-muted hover:bg-sage-soft hover:text-ink"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Truthful six-stage contextual indicator derived strictly from project state */}
        {!isLanding && activeStageIndex >= 0 ? (
          <div className="relative border-t border-border/80 bg-cream/85">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6 lg:px-8">
              <ol
                aria-label="BriefReady six-stage workflow"
                className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px]"
              >
                {sixStageStatuses.map((step, idx, arr) => {
                  const isCurrent = step.status === 'current'
                  const isCompleted = step.status === 'completed'
                  const pillClasses = isCurrent
                    ? 'bg-olive font-medium text-white'
                    : isCompleted
                      ? 'border border-confirmed-border/70 bg-confirmed-bg/75 font-medium text-confirmed-ink'
                      : step.status === 'available'
                        ? 'text-ink-secondary'
                        : 'text-ink-muted'

                  return (
                    <li key={step.id} className="flex items-center gap-1.5">
                      <span
                        data-stage-id={step.id}
                        data-stage-state={step.status}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 ${pillClasses}`}
                      >
                        {isCompleted ? (
                          <Check className="h-3 w-3 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                        ) : (
                          <span className="font-mono-data text-[10.5px]">{step.id}</span>
                        )}
                        <span>{stageLabels[step.id]}</span>
                        <span className="sr-only"> — {statusSrLabels[step.status]}</span>
                      </span>
                      {idx < arr.length - 1 ? (
                        <span
                          className="hidden h-px w-2 bg-border-strong sm:inline-block"
                          aria-hidden="true"
                        />
                      ) : null}
                    </li>
                  )
                })}
              </ol>
              {hasValidAnalysis && analysis ? (
                <p className="hidden shrink-0 text-[12px] font-medium text-ink-muted xl:block">
                  {analysis.projectRequest.projectName}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Mobile & tablet navigation sheet (strictly separated for landing vs workspace) */}
        {mobileMenuOpen ? (
          <nav
            id="mobile-nav-panel"
            aria-label="Mobile navigation"
            className={`border-t border-border bg-white px-4 py-3 shadow-[var(--shadow-popover)] ${
              isLanding
                ? useWideNavBreakpoint
                  ? 'lg:hidden'
                  : 'md:hidden'
                : useWideNavBreakpoint
                  ? 'xl:hidden'
                  : 'lg:hidden'
            }`}
          >
            {isLanding ? (
              <div className="flex flex-col gap-1">
                {PUBLIC_SECTIONS.map((section) => {
                  const isActive = activePublicSection === section.id
                  return (
                    <a
                      key={section.id}
                      href={`#${section.id}`}
                      onClick={(e) => handlePublicSectionClick(e, section.id)}
                      aria-current={isActive ? 'location' : undefined}
                      className={`flex h-11 items-center rounded-[10px] px-3 text-[14px] font-medium ${
                        isActive ? 'bg-forest text-white' : 'text-ink-secondary hover:bg-sage-soft'
                      }`}
                    >
                      {t.nav[section.labelKey]}
                    </a>
                  )
                })}
                <div className="mt-2 border-t border-border pt-2">
                  <Link
                    to="/request"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex h-11 items-center justify-center rounded-full bg-forest px-4 text-[14px] font-medium text-white"
                  >
                    {t.nav.reviewRequestCta}
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <NavLink
                  to="/"
                  onClick={() => {
                    setMobileMenuOpen(false)
                    setLockedNotice(null)
                  }}
                  className={({ isActive }) =>
                    `flex h-11 items-center rounded-[10px] px-3 text-[14px] font-medium ${
                      isActive ? 'bg-forest text-white' : 'text-ink-secondary hover:bg-sage-soft'
                    }`
                  }
                >
                  {t.app.overviewNav}
                </NavLink>
                {WORKFLOW_STAGES.map((stage) => {
                  const access = getRouteAccess(stage.to, hasValidAnalysis, serverCapabilities)
                  const label = navLabels[stage.to] ?? stage.label
                  if (!access.available) {
                    const lockMessage =
                      access.reason === 'feature_disabled'
                        ? t.nav.lockedFeatureDisabled
                        : t.nav.lockedRequiresProject
                    return (
                      <button
                        key={stage.to}
                        type="button"
                        aria-disabled="true"
                        title={lockMessage}
                        data-nav-locked={access.reason}
                        onClick={() => {
                          setLockedNotice({ message: lockMessage, path: stage.to, route: pathname })
                          setMobileMenuOpen(false)
                        }}
                        className="flex h-11 cursor-not-allowed items-center justify-between gap-2.5 rounded-[10px] px-3 text-left text-[14px] font-medium text-ink-muted"
                      >
                        <span className="flex items-center gap-2.5">
                          <span className="font-mono-data text-[12px]">{stage.number}</span>
                          <span>{label}</span>
                        </span>
                      </button>
                    )
                  }
                  return (
                    <NavLink
                      key={stage.to}
                      to={stage.to}
                      onClick={() => {
                        setMobileMenuOpen(false)
                        setLockedNotice(null)
                      }}
                      className={({ isActive }) =>
                        `flex h-11 items-center gap-2.5 rounded-[10px] px-3 text-[14px] font-medium ${
                          isActive ? 'bg-forest text-white' : 'text-ink-secondary hover:bg-sage-soft'
                        }`
                      }
                    >
                      <span className="font-mono-data text-[12px] opacity-70">{stage.number}</span>
                      <span>{label}</span>
                    </NavLink>
                  )
                })}
                {analysis ? (
                  <div className="mt-2 border-t border-border pt-2">
                    <AnalysisModeBadge mode={analysis.mode} />
                  </div>
                ) : null}
              </div>
            )}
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

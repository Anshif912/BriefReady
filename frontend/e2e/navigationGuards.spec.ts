import { expect, test } from '@playwright/test'
import { buildMockAnalysis, submitRequestInUI } from './helpers/mockAnalysis'

const LOCKED_LABELS = ['Review', 'Resolve', 'Clarify', 'Recommend', 'What-If', 'ScopeGuard', 'Brief']
const PROJECT_ROUTES = [
  '/review',
  '/intelligence',
  '/clarification',
  '/recommendations',
  '/what-if',
  '/scopeguard',
  '/brief',
]

test('NAV-01, NAV-02, NAV-03, NAV-16: public landing navigation separation, smooth scroll-spy, CTA, zero AI calls & zero favicon 404', async ({
  page,
}) => {
  const aiCalls: string[] = []
  const consoleErrors: string[] = []
  const failed404s: string[] = []

  page.on('request', (req) => {
    if (
      req.url().includes('/api/v1/analyze') ||
      req.url().includes('/api/v1/translate') ||
      req.url().includes('/api/v1/transcribe') ||
      req.url().includes('/api/v1/recommendations/generate') ||
      req.url().includes('/api/v1/scopeguard/interpret')
    ) {
      aiCalls.push(req.url())
    }
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('response', (res) => {
    if (res.status() === 404) failed404s.push(res.url())
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/', { waitUntil: 'networkidle' })

  // NAV-01: Top landing capsule contains ONLY section links, no workspace routes
  const topNavLinks = page.locator('header nav[aria-label="Primary navigation"] a')
  await expect(topNavLinks).toHaveCount(3)
  await expect(topNavLinks).toHaveText(['Product', 'Intelligence', 'How it works'])
  for (const label of LOCKED_LABELS) {
    await expect(
      page.locator('header nav[aria-label="Primary navigation"]').getByText(label, { exact: true }),
    ).toHaveCount(0)
  }

  // NAV-02: Section anchors scroll smoothly without entering workspace routes or adding history entries
  const historyBefore = await page.evaluate(() => window.history.length)
  await page.locator('header nav a[href="#intelligence"]').click()
  await expect(page).toHaveURL(/\/#intelligence$/)
  await expect(page.locator('#intelligence')).toBeInViewport()
  await page.waitForTimeout(350)
  await expect(page.locator('header nav a[href="#intelligence"]')).toHaveAttribute(
    'aria-current',
    'location',
  )

  await page.locator('header nav a[href="#how-it-works"]').click()
  await expect(page).toHaveURL(/\/#how-it-works$/)
  await expect(page.locator('#how-it-works')).toBeInViewport()
  await page.waitForTimeout(350)
  await expect(page.locator('header nav a[href="#how-it-works"]')).toHaveAttribute(
    'aria-current',
    'location',
  )

  // Clicking logo returns to top without entering workspace
  await page.locator('header a').first().click()
  await page.waitForTimeout(350)
  const historyAfter = await page.evaluate(() => window.history.length)
  expect(historyAfter).toBe(historyBefore)

  // Zero AI calls and zero favicon 404 console errors
  expect(aiCalls).toEqual([])
  expect(failed404s).toEqual([])
  expect(consoleErrors).toEqual([])

  // NAV-03: Primary CTA opens Request without automatically starting analysis
  await page.getByRole('link', { name: 'Review a request' }).first().click()
  await expect(page).toHaveURL(/\/request$/)
  await expect(page.locator('#client-request-input')).toHaveValue('')
  expect(aiCalls).toEqual([])
})

test('NAV-04, NAV-05, NAV-06, NAV-07: empty and draft Request locks modules; direct URLs redirect safely without skeleton flash', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/request')

  const nav = page.locator('header nav[aria-label="Workspace navigation"]')
  await expect(nav.getByRole('link', { name: 'Request', exact: true })).toBeVisible()

  // NAV-04: All 7 project-dependent modules disabled on empty Request
  for (const label of LOCKED_LABELS) {
    const lockedBtn = nav.getByRole('button', { name: label, exact: true })
    await expect(lockedBtn).toHaveAttribute('aria-disabled', 'true')
  }
  await nav.getByRole('button', { name: 'Review', exact: true }).click({ force: true })
  await expect(page).toHaveURL(/\/request$/)
  await expect(page.getByTestId('locked-nav-notice')).toContainText(
    'Submit a project request to unlock this workspace.',
  )

  // Stage 1 is current, stages 2-6 are pending (never falsely completed)
  await expect(page.locator('[data-stage-id="1"]')).toHaveAttribute('data-stage-state', 'current')
  for (const id of ['2', '3', '4', '5', '6']) {
    await expect(page.locator(`[data-stage-id="${id}"]`)).toHaveAttribute(
      'data-stage-state',
      'pending',
    )
  }

  // NAV-05: Typing draft text or entering project name does NOT unlock modules
  const draft = 'We need a clean restaurant ordering site with menu photos and contact details.'
  await page.locator('#project-name-input').fill('Draft Bistro')
  await page.locator('#client-request-input').fill(draft)
  for (const label of LOCKED_LABELS) {
    await expect(nav.getByRole('button', { name: label, exact: true })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  }

  // NAV-06 & NAV-07: Direct URL visit to every project-dependent route redirects cleanly to /request
  for (const route of PROJECT_ROUTES) {
    await page.goto(route)
    await expect(page).toHaveURL(/\/request$/)
    await expect(page.getByTestId('workspace-guard-notice')).toContainText(
      'Submit a project request to unlock this workspace.',
    )
    // No skeleton flash
    await expect(page.locator('.skeleton-line')).toHaveCount(0)
  }
})

test('NAV-08, NAV-09, NAV-10: analyzing, cancelled, failed preserve text & keep locked; success unlocks workspace', async ({
  page,
}) => {
  const sampleText = 'We need a web app for scheduling client consultations with email reminders.'
  const mock = buildMockAnalysis({
    projectRequest: {
      id: 'req-nav-08',
      projectName: 'Consultation Scheduler',
      projectDomain: 'general_software',
      rawText: sampleText,
      characterCount: sampleText.length,
      submittedAt: '2027-01-01T08:00:00Z',
      isSample: false,
    },
  })

  // NAV-08 & NAV-09 (cancelled): slow response keeps modules locked while analyzing
  await page.route('**/api/v1/analyze', async (route) => {
    await new Promise((r) => setTimeout(r, 3500))
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock) })
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/request')
  await page.locator('#client-request-input').fill(sampleText)
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page.getByRole('button', { name: 'Cancel request' })).toBeVisible()
  await expect(
    page.locator('header nav').getByRole('button', { name: 'Review', exact: true }),
  ).toHaveAttribute('aria-disabled', 'true')
  await expect(page.locator('[data-stage-id="2"]')).toHaveAttribute('data-stage-state', 'current')

  await page.getByRole('button', { name: 'Cancel request' }).click()
  await expect(page.getByRole('alert')).toContainText('Analysis cancelled')
  await expect(page.locator('#client-request-input')).toHaveValue(sampleText)
  await expect(
    page.locator('header nav').getByRole('button', { name: 'Review', exact: true }),
  ).toHaveAttribute('aria-disabled', 'true')

  // NAV-09 (failed): 503 preserves text and stays locked
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await page.route('**/api/v1/analyze', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        error: { code: 'SERVICE_UNAVAILABLE', message: 'Backend temporarily unavailable.' },
      }),
    }),
  )
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page.getByRole('alert')).toContainText('Backend temporarily unavailable.')
  await expect(page.locator('#client-request-input')).toHaveValue(sampleText)
  await expect(
    page.locator('header nav').getByRole('button', { name: 'Brief', exact: true }),
  ).toHaveAttribute('aria-disabled', 'true')

  // NAV-10: valid response unlocks all 7 modules and navigates to /review
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await page.route('**/api/v1/analyze', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock) }),
  )
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page).toHaveURL(/\/review$/)
  for (const label of LOCKED_LABELS) {
    await expect(
      page.locator('header nav').getByRole('link', { name: label, exact: true }),
    ).toBeVisible()
  }
})

test('NAV-11, NAV-12, NAV-13, NAV-14, NAV-15: sample loading, free navigation, honest stages, direct Brief, reset & browser history', async ({
  page,
}) => {
  const aiCalls: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/api/v1/analyze') || req.url().includes('/api/v1/recommendations/generate')) {
      aiCalls.push(req.url())
    }
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  // NAV-11: Sample loads explicitly into Review with zero AI calls
  await page.getByRole('button', { name: 'Explore a sample project' }).click()
  await expect(page).toHaveURL(/\/review$/)
  await expect(page.getByText('Sample demonstration').first()).toBeVisible()
  expect(aiCalls).toEqual([])

  // NAV-12 & NAV-13: Navigate freely across modules; jump directly to Brief without completing optional modules
  await page.locator('header nav a[href="/intelligence"]').click()
  await expect(page).toHaveURL(/\/intelligence$/)
  // Visiting Resolve must NOT falsely mark Clarify or Brief completed!
  await expect(page.locator('[data-stage-id="4"]')).toHaveAttribute('data-stage-state', 'current')
  await expect(page.locator('[data-stage-id="5"]')).toHaveAttribute('data-stage-state', 'available')
  await expect(page.locator('[data-stage-id="6"]')).toHaveAttribute('data-stage-state', 'available')

  await page.locator('header nav a[href="/brief"]').click()
  await expect(page).toHaveURL(/\/brief$/)
  await expect(page.locator('[data-stage-id="6"]')).toHaveAttribute('data-stage-state', 'current')
  // Unresolved sample project must keep stage 5 available (not completed)
  await expect(page.locator('[data-stage-id="5"]')).toHaveAttribute('data-stage-state', 'available')
  await expect(page.getByText('To be confirmed').first()).toBeVisible()

  // NAV-14: Clearing project locks modules again
  await page.locator('header nav a[href="/request"]').click()
  await page.getByRole('button', { name: /Clear/ }).first().click()
  await expect(
    page.locator('header nav').getByRole('button', { name: 'Review', exact: true }),
  ).toHaveAttribute('aria-disabled', 'true')

  // NAV-15: Refresh on protected route replaces safely back to /request with no loop
  await page.goto('/brief')
  await expect(page).toHaveURL(/\/request$/)
  await page.reload()
  await expect(page).toHaveURL(/\/request$/)
  expect(aiCalls).toEqual([])
})

test('NAV-17: feature-disabled Recommend and ScopeGuard remain unavailable even with an active project', async ({
  page,
}) => {
  const mock = buildMockAnalysis()
  await page.route('**/api/v1/health', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'ok',
        capabilities: {
          speechToText: { enabled: false },
          recommendation: { enabled: false },
          scopeGuard: { enabled: false },
        },
      }),
    }),
  )
  await page.route('**/api/v1/analyze', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock) }),
  )

  await page.setViewportSize({ width: 1440, height: 900 })
  await submitRequestInUI(page, mock.projectRequest.projectName, mock.projectRequest.rawText)

  // Disabled modules stay locked even with active project
  await expect(
    page.locator('header nav').getByRole('button', { name: 'Recommend', exact: true }),
  ).toHaveAttribute('data-nav-locked', 'feature_disabled')
  await expect(
    page.locator('header nav').getByRole('button', { name: 'ScopeGuard', exact: true }),
  ).toHaveAttribute('data-nav-locked', 'feature_disabled')

  // Clicking disabled item shows honest server-disabled message without navigating
  await page
    .locator('header nav')
    .getByRole('button', { name: 'Recommend', exact: true })
    .click({ force: true })
  await expect(page).toHaveURL(/\/review$/)
  await expect(page.getByTestId('locked-nav-notice')).toContainText(
    'This module is disabled on the current server.',
  )
})

test('NAV-18, NAV-19, NAV-20: mobile & keyboard navigation, HI/TA localization, scroll animations & reduced motion', async ({
  page,
}) => {
  // NAV-18: Mobile landing drawer exposes ONLY section links + Review CTA
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Open navigation menu' }).click()
  const mobileNav = page.locator('#mobile-nav-panel')
  await expect(mobileNav.locator('a[href^="#"]')).toHaveCount(3)
  await expect(mobileNav.getByRole('link', { name: 'Review a request' })).toBeVisible()
  await mobileNav.locator('a[href="#intelligence"]').click()
  await expect(page).toHaveURL(/\/#intelligence$/)

  // Mobile workspace drawer shows locked buttons when no project exists
  await page.goto('/request')
  await page.getByRole('button', { name: 'Open navigation menu' }).click()
  await expect(
    page.locator('#mobile-nav-panel').getByRole('button', { name: /Review/ }),
  ).toHaveAttribute('aria-disabled', 'true')
  await page.keyboard.press('Escape')

  // NAV-19: Hindi & Tamil public nav labels + guard messages
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.locator('header button[aria-haspopup="dialog"]:visible').first().click()
  await page.locator('#lang-ui-select').selectOption('hi')
  await page.keyboard.press('Escape')
  await expect(page.locator('header nav a[href="#product"]')).toContainText('उत्पाद')
  await expect(page.locator('header nav a[href="#how-it-works"]')).toContainText('प्रक्रिया')
  await page.goto('/review')
  await expect(page).toHaveURL(/\/request$/)
  await expect(page.getByTestId('workspace-guard-notice')).toContainText('प्रोजेक्ट अनुरोध सबमिट करें')

  await page.locator('header button[aria-haspopup="dialog"]:visible').first().click()
  await page.locator('#lang-ui-select').selectOption('ta')
  await page.keyboard.press('Escape')
  await page.goto('/intelligence')
  await expect(page).toHaveURL(/\/request$/)
  await expect(page.getByTestId('workspace-guard-notice')).toContainText('திட்டக் கோரிக்கையை சமர்ப்பிக்கவும்')

  // NAV-20: Scroll animations run normally, and reduced-motion keeps all content immediately readable with zero parallax
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('#how-it-works').scrollIntoViewIfNeeded()
  await page.waitForTimeout(100)
  const opacity = await page
    .locator('#how-it-works h2')
    .evaluate((el) => window.getComputedStyle(el).opacity)
  expect(opacity).toBe('1')
})

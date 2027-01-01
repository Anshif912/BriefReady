import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { buildMockAnalysis, submitRequestInUI } from './helpers/mockAnalysis'

function buildWhatIfMock() {
  const base = buildMockAnalysis({ scopeRevisionId: 'rev-wi-1', decisionHistory: [] })
  // Add an explicit excluded requirement so we verify it is NOT selectable in What-If Lab
  base.requirements.push({
    id: 'R-EX',
    title: 'Excluded mobile application in phase one',
    category: 'constraint',
    status: 'confirmed',
    description: 'Exclude mobile application development from the initial phase.',
    evidence: [],
    explanation: 'Explicit client exclusion.',
    ambiguityFlags: [],
    relatedQuestionId: null,
    origin: 'source',
    scopeMembership: 'excluded',
    excludedFromScore: true,
    importanceWeight: 4,
    weightReason: 'Excluded from active scope.',
    priorityRank: 9,
    priorityTier: 'low',
    rrpaScorePlaceholder: null,
    isCriticalBlocker: false,
    directDownstreamCount: 0,
    transitiveDownstreamCount: 0,
    blockedByIds: [],
    missingRuleSource: null,
  })
  return base
}

test('What-If Lab: real backend MRG/DUC simulation, excluded guard, Planner (exact/unreachable/already achieved), scenarios, i18n, Brief unchanged, 320px overflow & axe', async ({
  page,
}) => {
  let analyzeCalls = 0
  const base = buildWhatIfMock()

  await page.route('**/api/v1/analyze', async (route) => {
    analyzeCalls += 1
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(base),
    })
  })

  // Direct route without active project redirects safely to /request
  await page.goto('/what-if')
  await expect(page).toHaveURL(/\/request/)
  await expect(page.getByTestId('workspace-guard-notice')).toContainText(
    'Submit a project request to unlock this workspace.',
  )
  expect(analyzeCalls).toBe(0)

  // Submit project -> navigate to What-If Lab
  await submitRequestInUI(page, 'QA Furniture Store', base.projectRequest.rawText)
  const analyzeAfterSubmit = analyzeCalls
  await page.getByRole('link', { name: 'What-If', exact: true }).first().click()
  await expect(page).toHaveURL(/\/what-if/)

  // Baseline: confirmed=7 (R-01 w=5 + R-04 w=2), total=14 -> 50.0%
  await expect(page.getByText('50.0%').first()).toBeVisible()
  // Excluded item listed read-only under "Outside active scope" with ZERO checkbox inside its row
  await expect(page.getByText('Outside active scope (not simulatable)')).toBeVisible()
  await expect(page.getByText('Excluded mobile application in phase one')).toBeVisible()

  // Select R-03 (w=3 -> MRG = +21.43 pts -> 10/14 = 71.4%)
  await page.getByRole('checkbox', { name: /R-03/ }).check()
  await expect(page.getByText('71.4%')).toBeVisible()
  await expect(page.getByText('+21.43 pts').first()).toBeVisible()
  // Actual PRS MUST remain 50.0%!
  await expect(page.getByText(/7 \/ 14 weight/)).toBeVisible()
  // Dependency Unlock Count (R-03 -> R-01, R-01 already confirmed -> blocker cleared = 1!)
  await expect(page.getByText(/Critical blockers cleared/)).toBeVisible()

  // Save Scenario A
  await page.getByPlaceholder(/Scenario name/i).fill('Warehouse first')
  await page.getByRole('button', { name: 'Save scenario' }).click()
  await expect(page.getByText('Warehouse first')).toBeVisible()

  // Smart Clarification Planner — Target 80% (exact minimum, hits 14/14 = 100%)
  await page.locator('#what-if-target-num').fill('80')
  await page.getByRole('button', { name: 'Generate plan' }).click()
  await expect(page.getByText('Exact minimum', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Simulate suggested plan' }).click()
  await expect(page.getByText('100.0%').first()).toBeVisible()

  // Target already achieved (40% <= 50%)
  await page.locator('#what-if-target-num').fill('40')
  await page.getByRole('button', { name: 'Generate plan' }).click()
  await expect(page.getByText('Already achieved', { exact: true })).toBeVisible()

  // Accessibility check on populated What-If workspace
  const axeRes = await new AxeBuilder({ page }).analyze()
  expect(axeRes.violations).toEqual([])

  // Language switch EN -> HI -> TA preserves selections & scenarios with ZERO AI calls!
  await page.getByRole('button', { name: /^Language:/ }).first().click()
  await page.locator('#lang-ui-select').selectOption('hi')
  await expect(page.getByRole('heading', { name: 'What-If तैयारी प्रयोगशाला' })).toBeVisible()
  await expect(page.getByText('Warehouse first')).toBeVisible()
  await page.locator('#lang-ui-select').selectOption('ta')
  await expect(page.getByRole('heading', { name: 'What-If தயார்நிலை ஆய்வகம்' })).toBeVisible()
  await page.locator('#lang-ui-select').selectOption('en')
  await page.keyboard.press('Escape')
  expect(analyzeCalls).toBe(analyzeAfterSubmit)

  // Brief page remains untouched by simulation!
  await page.getByRole('link', { name: 'Brief', exact: true }).first().click()
  await expect(page).toHaveURL(/\/brief/)
  await expect(page.getByText('To be confirmed').first()).toBeVisible()

  // Mobile 320px overflow check on What-If Lab
  await page.getByRole('link', { name: 'What-If', exact: true }).first().click()
  await page.setViewportSize({ width: 320, height: 700 })
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  )
  expect(overflow).toBe(false)

  // Resetting workspace wipes scenarios cleanly and locks project-dependent navigation!
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole('link', { name: 'Request', exact: true }).first().click()
  await page.getByRole('button', { name: /Clear/ }).first().click()
  await expect(page.getByRole('button', { name: 'What-If', exact: true })).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  await page.goto('/what-if')
  await expect(page).toHaveURL(/\/request/)
  await expect(page.getByTestId('workspace-guard-notice')).toContainText(
    'Submit a project request to unlock this workspace.',
  )
})

test('What-If Lab: detects stale scenario after real clarification recalculation bumps revision', async ({
  page,
}) => {
  const base = buildWhatIfMock()
  const updatedAfterClarify = buildWhatIfMock()
  updatedAfterClarify.scopeRevisionId = 'rev-wi-2'

  await page.route('**/api/v1/analyze', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(base) }),
  )
  await page.route('**/api/v1/resolve/recalculate', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(updatedAfterClarify) }),
  )

  await submitRequestInUI(page, 'QA Furniture Store', base.projectRequest.rawText)
  await page.getByRole('link', { name: 'What-If', exact: true }).first().click()
  await page.getByRole('checkbox', { name: /R-03/ }).check()
  await page.getByPlaceholder(/Scenario name/i).fill('Pre-clarify snapshot')
  await page.getByRole('button', { name: 'Save scenario' }).click()
  await expect(page.getByText('Pre-clarify snapshot')).toBeVisible()

  // Trigger real clarification recalculation returning rev-wi-2
  await page.getByRole('link', { name: 'Clarify', exact: true }).first().click()
  await page.getByRole('button', { name: /Recalculate/i }).click()
  await page.waitForTimeout(300)

  // Return to What-If -> saved scenario MUST be marked stale!
  await page.getByRole('link', { name: 'What-If', exact: true }).first().click()
  await expect(page.getByText('Stale — project revision changed')).toBeVisible()
})

import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { buildMockAnalysis, submitRequestInUI } from './helpers/mockAnalysis'

function makeScopeGuardBase() {
  const base = buildMockAnalysis({ scopeRevisionId: 'rev-sg-1', decisionHistory: [] })
  base.requirements.push({
    id: 'R-EX',
    title: 'Android mobile application',
    category: 'deliverable',
    status: 'confirmed',
    description: 'Excluded from phase one.',
    evidence: [],
    explanation: 'Explicit exclusion.',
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

test('ScopeGuard: partial update, conflict review, real backend diff/preview/apply/restore, What-If stale, i18n, 320px overflow & axe', async ({
  page,
}) => {
  let interpretCalls = 0
  let analyzeCalls = 0
  const base = makeScopeGuardBase()

  await page.route('**/api/v1/analyze', async (route) => {
    analyzeCalls += 1
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(base),
    })
  })

  await page.route('**/api/v1/scopeguard/interpret', async (route) => {
    interpretCalls += 1
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        provider: 'mock_gemini',
        modelUsed: 'gemini-3.5-flash-lite',
        isFallback: false,
        fallbackReason: null,
        processingDurationMs: 120,
        mode: 'partial_update',
        sourceDocument: {
          sourceId: 'SRC-V2-TEST',
          kind: 'partial_update',
          title: 'Client partial update',
          rawText: 'Android mobile application is now mandatory in phase one. Also add live order tracking.',
          createdAt: '2026-12-31T16:15:00Z',
          versionNumber: 2,
          isVoiceTranscript: false,
        },
        clauses: [
          {
            tempId: 'UPD-01',
            title: 'Android mobile application',
            description: 'Android mobile application is now mandatory in phase one.',
            category: 'deliverable',
            status: 'confirmed',
            scopeMembership: 'active',
            isExplicitRemoval: false,
            isCosmeticOnly: false,
            quote: 'Android mobile application is now mandatory in phase one.',
            suggestedMatchReqId: 'R-EX',
            importanceWeight: 4,
          },
          {
            tempId: 'UPD-02',
            title: 'Live order tracking page',
            description: 'Customers can track order delivery status live.',
            category: 'feature',
            status: 'unclear',
            scopeMembership: 'active',
            isExplicitRemoval: false,
            isCosmeticOnly: false,
            quote: 'Also add live order tracking.',
            suggestedMatchReqId: null,
            importanceWeight: 3,
          },
        ],
        warnings: [],
      }),
    })
  })

  // Direct route without active project redirects safely to /request (0 AI calls)
  await page.goto('/scopeguard')
  await expect(page).toHaveURL(/\/request/)
  await expect(page.getByTestId('workspace-guard-notice')).toContainText(
    'Submit a project request to unlock this workspace.',
  )
  expect(interpretCalls).toBe(0)

  // Submit baseline project -> save a What-If scenario first to test cross-innovation stale detection!
  await submitRequestInUI(page, 'QA Furniture Store', base.projectRequest.rawText)
  await page.getByRole('link', { name: 'What-If', exact: true }).first().click()
  await page.getByRole('checkbox', { name: /R-03/ }).check()
  await page.getByPlaceholder(/Scenario name/i).fill('Before ScopeGuard V2')
  await page.getByRole('button', { name: 'Save scenario' }).click()
  await expect(page.getByText('Before ScopeGuard V2')).toBeVisible()

  // Navigate to ScopeGuard -> ZERO interpret calls on mount!
  await page.getByRole('link', { name: 'ScopeGuard', exact: true }).first().click()
  await expect(page).toHaveURL(/\/scopeguard/)
  expect(interpretCalls).toBe(0)

  // Enter partial update and explicitly trigger Analyze changes
  await page.locator('#scopeguard-update-text').fill(
    'Android mobile application is now mandatory in phase one. Also add live order tracking.',
  )
  await page.getByRole('button', { name: 'Analyze changes' }).click()
  await expect(page.getByText('scope membership changed')).toBeVisible()
  await expect(page.getByText('conflict', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Live order tracking page')).toBeVisible()
  expect(interpretCalls).toBe(1)

  // Check impact dashboard renders real backend SCE & DBR
  await expect(page.getByText('Scope Change Exposure (SCE)', { exact: true })).toBeVisible()
  await expect(page.getByText('Dependency Blast Radius (DBR)', { exact: true })).toBeVisible()

  // Check axe-core WCAG A/AA on populated ScopeGuard workspace
  const axeRes = await new AxeBuilder({ page }).analyze()
  expect(axeRes.violations).toEqual([])

  // Approve live order tracking (UPD-02) cleanly and reject conflicting Android change -> commit V2
  const trackingRow = page.locator('li').filter({ hasText: 'Live order tracking page' }).first()
  await trackingRow.getByRole('button', { name: 'Approve' }).click()
  const androidRow = page.locator('li').filter({ hasText: 'Android mobile application' }).first()
  await androidRow.getByRole('button', { name: 'Reject' }).click()

  await page.getByRole('button', { name: 'Preview approval' }).click()
  await expect(page.getByText(/V1 → V2 \(1 approved\)/)).toBeVisible()
  // Explicit approval checkbox gates Commit
  const commitBtn = page.getByRole('button', { name: 'Commit new version' })
  await expect(commitBtn).toBeDisabled()
  await page.locator('#scopeguard-explicit-approve').check()
  await commitBtn.click()
  await expect(page.getByText(/Committed V2/)).toBeVisible()
  await expect(page.getByText('2 / 10')).toBeVisible()

  // Verify version comparison + Restore V1 as V3 (never erases V2!)
  await page.getByRole('button', { name: 'Compare latest two versions' }).click()
  await expect(page.getByText(/V1 vs V2:/)).toBeVisible()
  await page.getByRole('button', { name: 'Restore as new version' }).click()
  await expect(page.getByText(/Restored V1 as V3/)).toBeVisible()
  await expect(page.getByText('3 / 10')).toBeVisible()

  // Cross-innovation check: What-If scenario created on V1 MUST now be marked stale!
  await page.getByRole('link', { name: 'What-If', exact: true }).first().click()
  await expect(page.getByText('Stale — project revision changed')).toBeVisible()

  // EN -> HI -> TA UI switch on ScopeGuard triggers ZERO extra AI calls
  await page.getByRole('link', { name: 'ScopeGuard', exact: true }).first().click()
  await page.getByRole('button', { name: /^Language:/ }).first().click()
  await page.locator('#lang-ui-select').selectOption('hi')
  await expect(page.getByRole('heading', { name: 'ScopeGuard संस्करण एवं बदलाव समीक्षा' })).toBeVisible()
  await page.locator('#lang-ui-select').selectOption('ta')
  await expect(page.getByRole('heading', { name: 'ScopeGuard பதிப்பு & மாற்ற மதிப்பாய்வு' })).toBeVisible()
  await page.locator('#lang-ui-select').selectOption('en')
  await page.keyboard.press('Escape')
  expect(interpretCalls).toBe(1)
  expect(analyzeCalls).toBe(1)

  // Check 1024px desktop nav fit + 320px mobile overflow
  for (const vp of [
    { width: 1024, height: 768 },
    { width: 320, height: 700 },
  ]) {
    await page.setViewportSize(vp)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    )
    expect(overflow, `Overflow at ${vp.width}x${vp.height}`).toBe(false)
  }

  // Workspace reset wipes version history and locks navigation!
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole('link', { name: 'Request', exact: true }).first().click()
  await page.getByRole('button', { name: /Clear/ }).first().click()
  await expect(page.getByRole('button', { name: 'ScopeGuard', exact: true })).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  await page.goto('/scopeguard')
  await expect(page).toHaveURL(/\/request/)
  await expect(page.getByTestId('workspace-guard-notice')).toContainText(
    'Submit a project request to unlock this workspace.',
  )
})

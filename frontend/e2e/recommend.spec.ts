import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { buildMockAnalysis, submitRequestInUI } from './helpers/mockAnalysis'

function makeRec(id: string, title: string, score: number, weight = 3, relatedIds: string[] = ['R-01']) {
  return {
    id,
    projectRevisionId: 'rev-1',
    title,
    description: `Optional capability: ${title} to reduce post-launch rework.`,
    category: 'feature',
    rationale: 'Supports reliability for guest shoppers without adding accounts.',
    relatedRequirementIds: relatedIds,
    expectedBenefit: 'Fewer failed orders and support inquiries.',
    potentialDisadvantages: 'Adds QA effort during checkout testing.',
    relativeComplexity: 'low',
    effortCategory: 'low',
    budgetImpact: 'low',
    timelineImpact: 'low',
    proposedWeight: weight,
    proposedDependencies: [],
    uncertaintyNote: 'Preliminary estimate — confirm effort, budget, and timeline impact with the client.',
    factorExplanations: {},
    rerpa: {
      formulaId: 'rerpa_v1',
      rawScore: score,
      displayScore: Math.round(score * 10) / 10,
      factors: {
        value: 0.85,
        scopeRelevance: 0.9,
        riskReduction: 0.8,
        dependencyCompatibility: 0.9,
        effort: 0.25,
      },
      weightedValue: 25.5,
      weightedRelevance: 22.5,
      weightedRisk: 16.0,
      weightedCompatibility: 13.5,
      weightedEffortBenefit: 7.5,
      explanation: `ReRPA = 100 × (0.30×0.85 + 0.25×0.90 + 0.20×0.80 + 0.15×0.90 + 0.10×(1−0.25)) = ${score.toFixed(1)}.`,
    },
    origin: 'ai_recommendation',
    provider: 'groq',
    modelUsed: 'openai/gpt-oss-20b',
    decisionState: 'pending',
    approvalActor: 'none',
    isConfirmedDetail: false,
    appliedRequirementId: null,
    contextOnlyNote:
      'Related client requirements provide relevance context only — they do not indicate the client requested this addition.',
  }
}

test('BriefReady Recommend: explicit generate, ReRPA breakdown, accept keeps PRS unchanged, real backend preview/apply/withdraw, brief provenance, reset & i18n', async ({
  page,
}) => {
  let generateCalls = 0
  let analyzeCalls = 0
  const baseAnalysis = buildMockAnalysis({ scopeRevisionId: 'rev-1', decisionHistory: [] })

  await page.route('**/api/v1/analyze', async (route) => {
    analyzeCalls += 1
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(baseAnalysis),
    })
  })

  await page.route('**/api/v1/recommendations/generate', async (route) => {
    generateCalls += 1
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        projectRevisionId: 'rev-1',
        provider: 'groq',
        modelUsed: 'openai/gpt-oss-20b',
        credentialSource: 'dedicated_task_credential',
        isFallback: false,
        fallbackReason: null,
        processingDurationMs: 410,
        generatedCandidateCount: 3,
        validatedCount: 2,
        filteredOutCount: 1,
        filteredReasons: [
          { title: 'Native mobile app', reason: 'Rejected: conflicts with explicit exclusion (mobile_app).' },
        ],
        recommendations: [
          makeRec('REC-01', 'Payment failure retry and recovery flow', 85.0, 3, ['R-01']),
          makeRec('REC-02', 'Order status lookup page', 76.2, 2, ['R-01']),
        ],
        notice: 'AI-generated optional suggestions ranked deterministically with ReRPA.',
      }),
    })
  })

  // Direct route without active project redirects safely to /request (0 AI calls)
  await page.goto('/recommendations')
  await expect(page).toHaveURL(/\/request/)
  await expect(page.getByTestId('workspace-guard-notice')).toContainText(
    'Submit a project request to unlock this workspace.',
  )
  expect(generateCalls).toBe(0)

  // Submit request -> navigate to Recommend
  await submitRequestInUI(page, 'QA Furniture Store', baseAnalysis.projectRequest.rawText)
  await page.getByRole('link', { name: 'Recommend' }).first().click()
  await expect(page).toHaveURL(/\/recommendations/)
  // Must NEVER auto-call generation on mount!
  await expect(page.getByText('Current PRS: 50%')).toBeVisible()
  expect(generateCalls).toBe(0)

  // User clicks Generate recommendations
  await page.getByRole('button', { name: 'Generate recommendations' }).click()
  await expect(page.getByRole('heading', { name: 'Payment failure retry and recovery flow' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Order status lookup page' })).toBeVisible()
  expect(generateCalls).toBe(1)

  // Progressive disclosure ReRPA breakdown
  await page.getByRole('button', { name: 'Show ReRPA breakdown' }).first().click()
  await expect(page.getByText('V=0.85')).toBeVisible()

  // Accessibility check on populated Recommend screen
  const axeRes = await new AxeBuilder({ page }).analyze()
  expect(axeRes.violations).toEqual([])

  // Accept REC-01 and Defer REC-02 -> PRS MUST remain unchanged at 50%!
  const firstCard = page.locator('article').filter({ hasText: 'Payment failure retry and recovery flow' })
  const secondCard = page.locator('article').filter({ hasText: 'Order status lookup page' })
  await firstCard.getByRole('button', { name: 'Accept' }).click()
  await secondCard.getByRole('button', { name: 'Defer' }).click()
  await expect(page.getByText('Current PRS: 50%')).toBeVisible()
  await expect(page.getByText('Proposed scope additions (1)')).toBeVisible()

  // Undo test on second card
  await secondCard.getByRole('button', { name: 'Undo' }).click()
  await expect(secondCard.getByText('Pending')).toBeVisible()

  // Verify Brief page displays unapproved suggestion strictly outside approved scope
  await page.getByRole('link', { name: 'Brief', exact: true }).first().click()
  await expect(page).toHaveURL(/\/brief/)
  await expect(page.getByText('Suggested additions — not approved scope')).toBeVisible()
  await expect(page.getByText('Accepted (unapproved)')).toBeVisible()

  // Go back to Recommend & run REAL backend preview-scope + apply-scope (zero extra AI calls!)
  await page.getByRole('link', { name: 'Recommend', exact: true }).first().click()
  const analyzeBefore = analyzeCalls
  const genBefore = generateCalls
  await page.getByRole('button', { name: 'Preview scope impact' }).click()
  await expect(page.getByText('PRS: 50% → 41%')).toBeVisible() // 7 / (14 + 3) = 41%
  await expect(page.getByText('Total weight: 14 → 17')).toBeVisible()

  // Explicit approval checkbox gates Apply button
  const applyBtn = page.getByRole('button', { name: 'Apply approved scope' })
  await expect(applyBtn).toBeDisabled()
  await page.locator('#recommend-explicit-approve').check()
  await expect(applyBtn).toBeEnabled()
  await applyBtn.click()

  // Applied! PRS deterministically updates to 41% (unresolved addition increases denominator)
  await expect(page.getByText('Current PRS: 41%')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Withdraw addition' })).toBeVisible()
  expect(analyzeCalls).toBe(analyzeBefore)
  expect(generateCalls).toBe(genBefore)

  // Language switch triggers ZERO extra AI calls
  await page.getByRole('button', { name: /^Language:/ }).first().click()
  await page.locator('#lang-ui-select').selectOption('hi')
  await expect(page.getByRole('heading', { name: 'आवश्यकता सुझाव' })).toBeVisible()
  await page.locator('#lang-ui-select').selectOption('ta')
  await expect(page.getByRole('heading', { name: 'தேவைப் பரிந்துரைகள்' })).toBeVisible()
  await page.locator('#lang-ui-select').selectOption('en')
  await page.keyboard.press('Escape')
  expect(analyzeCalls).toBe(analyzeBefore)
  expect(generateCalls).toBe(genBefore)

  // Withdraw restores original 50% PRS deterministically
  await page.getByRole('button', { name: 'Withdraw addition' }).click()
  await expect(page.getByText('Current PRS: 50%')).toBeVisible()

  // Mobile 320px horizontal overflow check
  await page.setViewportSize({ width: 320, height: 700 })
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  )
  expect(overflow).toBe(false)

  // Resetting workspace clears recommendations and locks project-dependent navigation again!
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole('link', { name: 'Request', exact: true }).first().click()
  await expect(page).toHaveURL(/\/request/)
  await page.getByRole('button', { name: /Clear/ }).first().click()
  await expect(page.getByRole('button', { name: 'Recommend', exact: true })).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  await page.goto('/recommendations')
  await expect(page).toHaveURL(/\/request/)
  await expect(page.getByTestId('workspace-guard-notice')).toContainText(
    'Submit a project request to unlock this workspace.',
  )
})

test('BriefReady Recommend: provider failure shows honest error without mutating scope or PRS', async ({
  page,
}) => {
  const baseAnalysis = buildMockAnalysis({ scopeRevisionId: 'rev-1', decisionHistory: [] })
  await page.route('**/api/v1/analyze', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(baseAnalysis),
    }),
  )
  await page.route('**/api/v1/recommendations/generate', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'PROVIDER_UNAVAILABLE', message: 'Recommendation service unavailable.' } }),
    }),
  )

  await submitRequestInUI(page, 'QA Furniture Store', baseAnalysis.projectRequest.rawText)
  await page.getByRole('link', { name: 'Recommend' }).first().click()
  await page.getByRole('button', { name: 'Generate recommendations' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByText('Current PRS: 50%')).toBeVisible()
})

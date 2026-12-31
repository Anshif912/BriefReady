import { expect, test } from '@playwright/test'

test('adaptive clarification torture flow: vague -> unconfirmed -> verified -> reprioritised -> zero AI calls on recalc', async ({ page }) => {
  let analyzeCalls = 0
  let recalcCalls = 0
  const raw =
    'We need an e-commerce bakery store with a product catalogue, prices, and online pre-order form for pickup. Make it modern and simple. Target launch ASAP.'

  page.on('request', (req) => {
    if (req.url().endsWith('/api/v1/analyze')) analyzeCalls += 1
    if (req.url().endsWith('/api/v1/resolve/recalculate')) recalcCalls += 1
  })

  // Route analyze to a deterministic local fallback payload via real backend? No — run against REAL backend rule fallback
  // by intercepting only to inspect real backend without burning live Gemini quota!
  await page.route('**/api/v1/analyze', async (route) => {
    const res = await route.fetch({
      url: 'http://127.0.0.1:8000/api/v1/resolve/recalculate',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      postData: JSON.stringify({
        analysis: {
          schemaVersion: '1.2.0-stage4',
          analysisId: 'torture-01',
          mode: 'rule_based',
          provider: 'deterministic_rules',
          degradedReason: 'Controlled QA torture fixture (zero live quota used).',
          generatedAt: '2026-12-31T09:00:00Z',
          warnings: [],
          projectRequest: {
            id: 'req-torture-01',
            projectName: 'Torture Bakery',
            projectDomain: 'ecommerce',
            rawText: raw,
            characterCount: raw.length,
            submittedAt: '2026-12-31T09:00:00Z',
            isSample: false,
          },
          requirements: [
            { id: 'R-01', title: 'Product catalogue and pickup pre-order form', category: 'deliverable', status: 'confirmed', description: 'Catalogue and pickup pre-order form.', evidence: [], explanation: 'Confirmed', ambiguityFlags: [], relatedQuestionId: null, origin: 'source', importanceWeight: 4, priorityRank: 3, priorityTier: 'low', rrpaScorePlaceholder: 0, isCriticalBlocker: false, missingRuleSource: null },
            { id: 'R-02', title: 'Payment collection method', category: 'commercial', status: 'missing', description: 'Payment method omitted.', evidence: [], explanation: 'Missing payment gate', ambiguityFlags: [], relatedQuestionId: 'Q-R-02', origin: 'domain_rule', importanceWeight: 5, priorityRank: 1, priorityTier: 'critical', rrpaScorePlaceholder: 85, isCriticalBlocker: true, missingRuleSource: 'E-Commerce' },
            { id: 'R-03', title: 'Fulfilment rules and slot capacity', category: 'operations', status: 'missing', description: 'Pickup limits omitted.', evidence: [], explanation: 'Missing fulfilment gate', ambiguityFlags: [], relatedQuestionId: 'Q-R-03', origin: 'domain_rule', importanceWeight: 5, priorityRank: 2, priorityTier: 'critical', rrpaScorePlaceholder: 80, isCriticalBlocker: true, missingRuleSource: 'E-Commerce' },
          ],
          dependencies: [],
          questions: [
            { id: 'Q-R-02', priorityRank: 1, priorityTier: 'critical', requirementId: 'R-02', question: 'Which payment method?', whyItMatters: 'Blocks checkout.', affectedRequirementIds: [], resolutionStatus: 'unanswered', clientAnswer: '', updatedAt: null },
            { id: 'Q-R-03', priorityRank: 2, priorityTier: 'critical', requirementId: 'R-03', question: 'What pickup slot limits apply?', whyItMatters: 'Prevents overbooking.', affectedRequirementIds: [], resolutionStatus: 'unanswered', clientAnswer: '', updatedAt: null },
          ],
          readiness: {
            score: 29, maxScore: 100, status: 'ready', isProvisional: false, assessment: 'Blocked by critical requirement(s)',
            readyAllowed: false, formulaId: 'proposal_prs_v1', formulaNote: 'Slide 6', totalWeight: 14,
            weightedConfirmed: 4, weightedUnclear: 0, weightedMissing: 10, criticalBlockerCount: 2,
            counts: { confirmed: 1, unclear: 0, missing: 2, total: 3 }, criticalBlockerIds: ['R-02', 'R-03'],
            categoryBreakdown: [], categoryScores: [], disclaimer: 'Clarity only',
          },
          brief: {
            projectTitle: 'Torture Bakery', generatedAt: '2026-12-31T09:00:00Z', analysisMode: 'rule_based',
            overview: { id: 'o', label: 'Overview', value: 'Bakery site', defaultValue: 'Bakery site', isConfirmed: true, isUserEdited: false, sourceRequirementIds: ['R-01'] },
            objectives: [], timeline: { id: 't', label: 'Timeline', value: 'To be confirmed', defaultValue: 'To be confirmed', isConfirmed: false, isUserEdited: false, sourceRequirementIds: [] },
            confirmedScope: [], deliverables: [], functionalRequirements: [], constraints: [], responsibilities: [], unresolvedDetails: [], deliverablesChecklist: [],
          },
        },
        answerUpdates: [],
      }),
    })
    await route.fulfill({ response: res })
  })

  await page.goto('/request')
  await page.locator('#project-name-input').fill('Torture Bakery')
  await page.locator('#client-request-input').fill(raw)
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page).toHaveURL(/\/review/)
  expect(analyzeCalls).toBe(1)

  await page.locator('header nav a[href="/clarification"]').first().click()
  await expect(page).toHaveURL(/\/clarification/)

  // Step 1: Vague answer + checked confirmation -> MUST remain unresolved!
  // Note: Server deliberately ignores untrusted client-supplied weight (R-01=4) and
  // recomputes domain weights (R-01=5, R-02=5, R-03=5 -> 5/15 = 33.3% -> 33%).
  await page.locator('#answer-Q-R-02').fill('Not sure yet')
  await page.locator('#Q-R-02 input[type="checkbox"]').check()
  await page.getByRole('button', { name: 'Recalculate readiness' }).click()
  await expect(page.getByText(/Readiness: 33%/).first()).toBeVisible()
  await expect(page.locator('#Q-R-02')).toBeVisible()

  // Step 2: Specific answer WITHOUT human confirmation -> MUST NOT become confirmed!
  await page.locator('#answer-Q-R-02').fill('Pay in person on pickup only; no online payment gateway for launch.')
  await page.getByRole('button', { name: 'Recalculate readiness' }).click()
  await expect(page.getByText(/Readiness: 33%/).first()).toBeVisible()
  await expect(page.locator('#Q-R-02')).toBeVisible()

  // Step 3: Specific answer WITH human confirmation -> MUST resolve R-02 (10/15 = 66.7% -> 67%) and KEEP Q-R-03 stable!
  await page.locator('#answer-Q-R-02').fill('Pay in person on pickup only; no online payment gateway for launch.')
  await page.locator('#Q-R-02 input[type="checkbox"]').check()
  await page.getByRole('button', { name: 'Recalculate readiness' }).click()
  await expect(page.getByText(/Readiness: 67%/).first()).toBeVisible()
  await expect(page.locator('#Q-R-02')).toHaveCount(0)
  // Q-R-03 stays anchored to R-03 (never shifted to Q-R-02!)
  await expect(page.locator('#Q-R-03')).toBeVisible()

  // Recalculation NEVER triggers extra /api/v1/analyze calls!
  expect(analyzeCalls).toBe(1)
  expect(recalcCalls).toBe(3)
})

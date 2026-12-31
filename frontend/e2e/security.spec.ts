import { expect, test } from '@playwright/test'
import { buildMockAnalysis, submitRequestInUI } from './helpers/mockAnalysis'

test('renders script/HTML-like content strictly as inert plain text with zero XSS execution', async ({ page }) => {
  let alertFired = false
  page.on('dialog', async (d) => {
    alertFired = true
    await d.dismiss()
  })

  const malicious =
    'We need a <script>window.__xss=1;alert(1)</script> <img src=x onerror="alert(2)"> simple portfolio with contact form.'
  const mock = buildMockAnalysis({
    projectRequest: {
      id: 'req-xss',
      projectName: '<b>Unsafe Title</b>',
      projectDomain: 'portfolio',
      rawText: malicious,
      characterCount: malicious.length,
      submittedAt: '2026-12-31T09:00:00Z',
      isSample: false,
    },
    requirements: [
      {
        id: 'R-01',
        title: '<script>alert(3)</script> Portfolio site',
        category: 'deliverable',
        status: 'confirmed',
        description: 'Portfolio with <img src=x onerror=alert(4)> contact form.',
        evidence: [],
        explanation: 'Verified text',
        ambiguityFlags: [],
        relatedQuestionId: null,
        origin: 'source',
        priorityRank: 1,
        priorityTier: 'low',
        rrpaScorePlaceholder: 0,
        isCriticalBlocker: false,
        missingRuleSource: null,
      },
    ],
  })

  await page.route('**/api/v1/analyze', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock) }),
  )

  await submitRequestInUI(page, mock.projectRequest.projectName, malicious)
  await expect(page.locator('main')).toContainText('<script>alert(3)</script>')
  const xssFlag = await page.evaluate(() => (window as unknown as Record<string, unknown>).__xss)
  expect(xssFlag).toBeUndefined()
  expect(alertFired).toBe(false)
})

test('does not leak previous project state into a brand-new analysis', async ({ page }) => {
  const first = buildMockAnalysis({
    analysisId: 'proj-alpha',
    projectRequest: {
      id: 'a',
      projectName: 'Alpha Furniture Only',
      projectDomain: 'ecommerce',
      rawText: 'We need an Alpha furniture online store with guest checkout.',
      characterCount: 60,
      submittedAt: '2026-12-31T09:00:00Z',
      isSample: false,
    },
    brief: {
      ...buildMockAnalysis().brief,
      projectTitle: 'Alpha Furniture Only',
    },
  })
  const second = buildMockAnalysis({
    analysisId: 'proj-beta',
    projectRequest: {
      id: 'b',
      projectName: 'Beta Library Site',
      projectDomain: 'general_software',
      rawText: 'We need a Beta library public hours and events page.',
      characterCount: 52,
      submittedAt: '2026-12-31T09:05:00Z',
      isSample: false,
    },
    requirements: [],
    questions: [],
    dependencies: [],
    brief: {
      ...buildMockAnalysis().brief,
      projectTitle: 'Beta Library Site',
    },
  })

  let call = 0
  await page.route('**/api/v1/analyze', (route) => {
    call += 1
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(call === 1 ? first : second),
    })
  })

  await submitRequestInUI(page, 'Alpha Furniture Only', first.projectRequest.rawText)
  await page.locator('header nav a[href="/brief"]').first().click()
  await expect(page.locator('#brief-title-input')).toHaveValue('Alpha Furniture Only')

  await page.locator('header nav a[href="/request"]').first().click()
  await expect(page).toHaveURL(/\/request/)
  await page.getByRole('button', { name: 'Clear request' }).click()
  await submitRequestInUI(page, 'Beta Library Site', second.projectRequest.rawText)
  await page.locator('header nav a[href="/brief"]').first().click()
  await expect(page.locator('#brief-title-input')).toHaveValue('Beta Library Site')
  await expect(page.getByText('Alpha Furniture Only')).toHaveCount(0)
})

import { expect, test } from '@playwright/test'
import { buildMockAnalysis } from './helpers/mockAnalysis'

const sampleText = 'We need a web app for scheduling appointments with automated email reminders.'

test('handles HTTP 429, 500, 503, network interruption, and preserves original text without bakery fallback', async ({ page }) => {
  for (const scenario of [
    { status: 429, code: 'RATE_LIMITED', message: 'Too many analysis requests from this client.' },
    { status: 500, code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' },
    { status: 503, code: 'SERVICE_UNAVAILABLE', message: 'The AI provider service is temporarily unavailable.' },
  ]) {
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await page.route('**/api/v1/analyze', (route) =>
      route.fulfill({
        status: scenario.status,
        contentType: 'application/json',
        body: JSON.stringify({ error: { code: scenario.code, message: scenario.message, recoverable: true } }),
      }),
    )

    await page.goto('/request')
    await page.locator('#client-request-input').fill(sampleText)
    await page.getByRole('button', { name: 'Analyse request' }).click()

    await expect(page).toHaveURL(/\/request/)
    await expect(page.getByRole('alert')).toContainText(scenario.message)
    await expect(page.locator('#client-request-input')).toHaveValue(sampleText)
    // Ensure no sample bakery data replaced the alert or user editor text (ignore static right-rail explanatory copy).
    await expect(page.getByRole('alert')).not.toContainText('Briar & Crumb')
    await expect(page.locator('form')).not.toContainText('Briar & Crumb')
  }

  // Interrupted network
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await page.route('**/api/v1/analyze', (route) => route.abort('failed'))
  await page.goto('/request')
  await page.locator('#client-request-input').fill(sampleText)
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page.getByRole('alert')).toContainText('Could not reach the BriefReady analysis backend')
  await expect(page.locator('#client-request-input')).toHaveValue(sampleText)
})

test('supports user cancellation during slow request and honest fallback badge on rule_based mode', async ({ page }) => {
  await page.route('**/api/v1/analyze', async (route) => {
    await new Promise((r) => setTimeout(r, 4000))
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(buildMockAnalysis({ mode: 'rule_based', provider: 'deterministic_rules' })),
    })
  })

  await page.goto('/request')
  await page.locator('#client-request-input').fill(sampleText)
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page.getByRole('button', { name: 'Cancel request' })).toBeVisible()
  await page.getByRole('button', { name: 'Cancel request' }).click()
  await expect(page.getByRole('alert')).toContainText('Analysis cancelled')
  await expect(page.locator('#client-request-input')).toHaveValue(sampleText)

  // Honest rule-based fallback label
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await page.route('**/api/v1/analyze', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(buildMockAnalysis({ mode: 'rule_based', provider: 'deterministic_rules', degradedReason: 'Providers unavailable.' })),
    }),
  )
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page).toHaveURL(/\/review/)
  await expect(page.getByText('Limited rule-based analysis').first()).toBeVisible()
})

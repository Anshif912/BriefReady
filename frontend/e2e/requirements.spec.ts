import { expect, test } from '@playwright/test'
import { buildMockAnalysis, submitRequestInUI } from './helpers/mockAnalysis'

test('renders extracted requirements, exact highlights, filters, and zero fabricated missing quotes', async ({ page }) => {
  const mock = buildMockAnalysis()
  await page.route('**/api/v1/analyze', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock) }),
  )

  await submitRequestInUI(page, mock.projectRequest.projectName, mock.projectRequest.rawText)
  await expect(page.getByText('Live AI analysis').first()).toBeVisible()
  await expect(page.getByText('All (4)')).toBeVisible()

  // Missing item R-03 must never fabricate evidence
  await page.getByRole('button', { name: 'Missing (1)' }).click()
  await expect(page.getByText('No supporting evidence in request.')).toBeVisible()
  await expect(page.getByText('Guest checkout flow')).toHaveCount(0)

  // Reset & highlight unclear R-02 quote verbatim
  await page.getByRole('button', { name: 'All (4)' }).click()
  await page.getByRole('button', { name: 'Visual design direction' }).click()
  const activeSpan = page.locator('[data-requirement-id="R-02"][data-active="true"]')
  await expect(activeSpan).toBeVisible()
  await expect(activeSpan).toHaveText('Premium and simple design')

  // Category filter works cleanly
  await page.locator('#category-filter-select').selectOption('design')
  await expect(page.getByText('Visual design direction')).toBeVisible()
  await expect(page.getByText('Guest checkout flow')).toHaveCount(0)
})

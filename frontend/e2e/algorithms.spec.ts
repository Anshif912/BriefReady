import { expect, test } from '@playwright/test'
import { buildMockAnalysis, submitRequestInUI } from './helpers/mockAnalysis'

test('displays exact Slide-6 PRS score, blocker override, and RRPA factors', async ({ page }) => {
  // Independent oracle: (5 + 2) / (5 + 4 + 3 + 2) = 7 / 14 = 50%
  const mock = buildMockAnalysis()
  await page.route('**/api/v1/analyze', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock) }),
  )

  await submitRequestInUI(page, mock.projectRequest.projectName, mock.projectRequest.rawText)
  await page.locator('header nav a[href="/intelligence"]').first().click()
  await expect(page).toHaveURL(/\/intelligence/)

  await expect(page.getByText('50', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Blocked by critical requirement(s)')).toBeVisible()
  await expect(page.getByText('75.5')).toBeVisible()
  await expect(page.getByText('Critical development blockers (1)')).toBeVisible()

  // Toggle accessible readable list alternative and inspect provenance
  await page.getByRole('button', { name: 'Readable list' }).click()
  await expect(page.getByRole('table').first()).toBeVisible()
  await expect(page.getByText('Confirmed dependency').first()).toBeVisible()
})

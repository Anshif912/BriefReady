import { expect, test } from '@playwright/test'

test('verifies full navigation, back/forward, direct route refresh, opt-in draft save/delete', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Review a project request' }).click()
  await expect(page).toHaveURL(/\/request/)

  // Opt-in draft persistence
  const draftText = 'We need a simple school event landing page with registration form and schedule.'
  await page.locator('#project-name-input').fill('School Event Draft')
  await page.locator('#client-request-input').fill(draftText)
  await page.getByLabel(/Save draft locally in this browser/).check()
  await page.waitForTimeout(450)

  // Reload and verify draft survived opt-in persistence
  await page.reload()
  await expect(page.locator('#client-request-input')).toHaveValue(draftText)

  // Remove saved draft explicitly
  await page.getByRole('button', { name: 'Remove saved draft' }).click()
  await page.getByRole('button', { name: 'Confirm delete' }).click()
  await page.reload()
  await expect(page.locator('#client-request-input')).toHaveValue('')

  // Direct route navigation without active project redirects safely to /request (replace, no loop)
  await page.goto('/intelligence')
  await expect(page).toHaveURL(/\/request/)
  await expect(page.getByTestId('workspace-guard-notice')).toContainText(
    'Submit a project request to unlock this workspace.',
  )
  await page.goBack()
  await expect(page).toHaveURL(/\/request/)
})

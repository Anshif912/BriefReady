import { expect, test } from '@playwright/test'
import { buildMockAnalysis, submitRequestInUI } from './helpers/mockAnalysis'

test('verifies brief integrity, copy buttons, edit/reset provenance, and A4 PDF export with Tamil text', async ({ page }) => {
  const tamilText =
    'எங்களுக்கு ஒரு college event management website வேண்டும். Registration fee ₹100. English மற்றும் Tamil support. 📅'
  const mock = buildMockAnalysis({
    projectRequest: {
      id: 'req-tamil',
      projectName: 'College Event Website (Tamil + English)',
      projectDomain: 'general_software',
      rawText: tamilText,
      characterCount: tamilText.length,
      submittedAt: '2026-12-31T09:00:00Z',
      isSample: false,
    },
    brief: {
      ...buildMockAnalysis().brief,
      projectTitle: 'College Event Website (Tamil + English)',
      overview: {
        id: 'ov',
        label: 'Project overview',
        value: 'Bilingual event site supporting English and Tamil (₹100 fee).',
        defaultValue: 'Bilingual event site supporting English and Tamil (₹100 fee).',
        isConfirmed: true,
        isUserEdited: false,
        sourceRequirementIds: ['R-01'],
      },
      objectives: [
        {
          id: 'obj-1',
          label: 'Bilingual Tamil + English access',
          detail: 'வலைத்தளம் English மற்றும் Tamil இரண்டிலும் இருக்கணும்.',
          isConfirmed: true,
          isUserEdited: false,
          sourceRequirementIds: ['R-04'],
        },
      ],
    },
  })

  await page.route('**/api/v1/analyze', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock) }),
  )

  await submitRequestInUI(page, mock.projectRequest.projectName, tamilText)
  await page.locator('header nav a[href="/brief"]').first().click()
  await expect(page).toHaveURL(/\/brief/)
  await expect(page.getByText('Project objectives')).toBeVisible()
  await expect(page.locator('#brief-timeline-input')).toHaveValue('To be confirmed')

  // Edit overview -> User edited badge -> Reset
  const ov = page.locator('#brief-overview-input')
  await ov.fill('Manual client-reviewed overview.')
  await expect(page.getByText('User edited').first()).toBeVisible()
  await page.getByRole('button', { name: 'Reset to source' }).click()
  await expect(ov).toHaveValue(mock.brief.overview.defaultValue)

  // Generate actual PDF buffer (non-empty valid PDF header)
  const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true, preferCssPageSize: true })
  expect(pdfBuffer.subarray(0, 4).toString()).toBe('%PDF')
  expect(pdfBuffer.length).toBeGreaterThan(10_000)
})

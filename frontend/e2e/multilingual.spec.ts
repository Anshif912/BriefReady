import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { buildMockAnalysis } from './helpers/mockAnalysis'

const OVERFLOW_VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 320, height: 640 },
]

test('switches interface language across EN/HI/TA without triggering AI calls', async ({ page }) => {
  const aiCalls: string[] = []
  page.on('request', (req) => {
    if (req.url().includes('/api/v1/analyze') || req.url().includes('/api/v1/translate')) {
      aiCalls.push(req.url())
    }
  })

  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  // Switch to Hindi
  await page.locator('header button[aria-haspopup="dialog"]:visible').first().click()
  await page.locator('#lang-ui-select').selectOption('hi')
  await page.keyboard.press('Escape')
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('स्पष्ट प्रोजेक्ट ब्रीफ')

  // Switch to Tamil
  await page.locator('header button[aria-haspopup="dialog"]:visible').first().click()
  await page.locator('#lang-ui-select').selectOption('ta')
  await page.keyboard.press('Escape')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('திட்ட சுருக்கங்களுக்கு')

  expect(aiCalls).toEqual([])
})

test('verifies Hindi & Tamil layouts have zero horizontal overflow and zero serious axe violations', async ({
  page,
}) => {
  test.setTimeout(90_000)

  const openSpaRoute = async (route: string) => {
    if (route === '/') {
      await page.locator('header a[href="/"]').first().click()
    } else {
      const link = page.locator(`header nav a[href="${route}"]`)
      if ((await link.count()) > 0 && (await link.first().isVisible())) {
        await link.first().click()
      } else {
        // On mobile/tablet viewports, open the menu drawer for client-side navigation so sample stays loaded
        const menuBtn = page.locator('header button[aria-controls="mobile-nav-panel"]')
        if ((await menuBtn.count()) > 0 && (await menuBtn.first().isVisible())) {
          await menuBtn.first().click()
          await page.locator(`#mobile-nav-panel a[href="${route}"]`).first().click()
        } else {
          await page.goto(route)
        }
      }
    }
    await page.waitForSelector('main')
    await page.waitForTimeout(80)
  }

  await page.goto('/')
  await page.getByRole('button', { name: 'Explore a sample project' }).click()
  await expect(page).toHaveURL(/\/review/)

  for (const lang of ['hi', 'ta'] as const) {
    await page.locator('header button[aria-haspopup="dialog"]:visible').first().click()
    await page.locator('#lang-ui-select').selectOption(lang)
    await page.keyboard.press('Escape')

    for (const route of ['/request', '/review', '/intelligence', '/clarification', '/brief', '/']) {
      await openSpaRoute(route)
      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
      const serious = axe.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
      expect(
        serious,
        `axe violation in ${lang} on ${route}: ${JSON.stringify(serious.map((v) => v.id))}`,
      ).toEqual([])
      // Return to workspace after checking landing page
      if (route === '/') {
        await page.locator('header a[href="/request"]').first().click()
        await expect(page).toHaveURL(/\/request/)
      }
    }

    for (const vp of OVERFLOW_VIEWPORTS) {
      await page.setViewportSize(vp)
      for (const route of ['/request', '/review', '/brief', '/']) {
        await openSpaRoute(route)
        const { sw, iw } = await page.evaluate(() => ({
          sw: document.documentElement.scrollWidth,
          iw: window.innerWidth,
        }))
        expect(
          sw,
          `Overflow in ${lang} on ${route} at ${vp.width}x${vp.height}: ${sw} > ${iw}`,
        ).toBeLessThanOrEqual(iw + 1)
        if (route === '/') {
          // Return cleanly to /request via menu or CTA so next viewport keeps sample alive
          const cta = page.locator('header a[href="/request"]')
          if ((await cta.count()) > 0 && (await cta.first().isVisible())) {
            await cta.first().click()
          } else {
            await page.locator('header button[aria-controls="mobile-nav-panel"]').click()
            await page.locator('#mobile-nav-panel a[href="/request"]').first().click()
          }
          await expect(page).toHaveURL(/\/request/)
        }
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 })
  }
})

test('forwards inputLanguage hint, keeps verbatim non-English appendix ON, and handles translate fallback', async ({
  page,
}) => {
  const hindiText =
    'हमें पाँच विभागों वाले क्लिनिक के लिए अपॉइंटमेंट बुकिंग वेबसाइट चाहिए। पंजीकरण शुल्क ₹100 है।'
  let capturedBody: Record<string, unknown> = {}

  const mock = buildMockAnalysis({
    projectRequest: {
      id: 'req-hi',
      projectName: 'Clinic Booking (Hindi)',
      projectDomain: 'general_software',
      rawText: hindiText,
      characterCount: hindiText.length,
      submittedAt: '2026-12-31T10:00:00Z',
      isSample: false,
    },
  })

  await page.route('**/api/v1/analyze', async (route) => {
    capturedBody = route.request().postDataJSON() as Record<string, unknown>
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock) })
  })
  await page.route('**/api/v1/translate', async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        targetLanguage: body.targetLanguage,
        provider: 'none_fallback',
        modelUsed: null,
        isFallback: true,
        notice: 'Fallback test notice — original canonical text preserved.',
        projectTitle: body.projectTitle,
        overview: body.overview,
        timeline: body.timeline,
        requirements: body.requirements,
        questions: body.questions,
        excludedItems: body.excludedItems,
      }),
    })
  })

  await page.goto('/request')
  await page.locator('#request-input-lang').selectOption('hi')
  await page.locator('#project-name-input').fill('Clinic Booking (Hindi)')
  await page.locator('#client-request-input').fill(hindiText)
  await page.getByRole('button', { name: 'Analyse request' }).click()
  await expect(page).toHaveURL(/\/review/)
  expect(capturedBody.inputLanguage).toBe('hi')

  await page.locator('header nav a[href="/brief"]').first().click()
  await expect(page).toHaveURL(/\/brief/)
  await expect(page.getByText('Original client request (verbatim source)')).toBeVisible()
  await expect(page.locator('article')).toContainText(hindiText)

  // Trigger translation fallback cleanly
  await page.locator('#brief-output-lang').selectOption('hi')
  await page.getByRole('button', { name: 'Translate brief' }).click()
  await expect(page.getByText('Fallback test notice')).toBeVisible()
})

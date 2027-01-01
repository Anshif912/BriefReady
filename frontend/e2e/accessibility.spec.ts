import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 375, height: 812 },
  { width: 320, height: 640 },
]

async function openSpaRoute(page: import('@playwright/test').Page, route: string) {
  if (route === '/') {
    await page.locator('header a[href="/"]').first().click()
  } else {
    const link = page.locator(`header nav a[href="${route}"]`)
    if ((await link.count()) > 0 && (await link.first().isVisible())) {
      await link.first().click()
    } else {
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

test('runs axe-core WCAG A/AA audit across primary routes', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore a sample project' }).click()
  await expect(page).toHaveURL(/\/review/)

  for (const route of ['/request', '/review', '/intelligence', '/clarification', '/brief', '/']) {
    await openSpaRoute(page, route)
    await page.waitForLoadState('networkidle')
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    const serious = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
    expect(
      serious,
      `axe serious/critical violations on ${route}: ${JSON.stringify(serious.map((v) => ({ id: v.id, help: v.help, nodes: v.nodes.length })))}`,
    ).toEqual([])
    if (route === '/') {
      await page.locator('header a[href="/request"]').first().click()
      await expect(page).toHaveURL(/\/request/)
    }
  }
})

test('verifies zero horizontal overflow across all 7 responsive viewports', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore a sample project' }).click()
  await expect(page).toHaveURL(/\/review/)

  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp)
    for (const route of ['/request', '/review', '/intelligence', '/clarification', '/brief', '/']) {
      await openSpaRoute(page, route)
      const { sw, iw } = await page.evaluate(() => ({
        sw: document.documentElement.scrollWidth,
        iw: window.innerWidth,
      }))
      expect(sw, `Overflow on ${route} at ${vp.width}x${vp.height}: ${sw} > ${iw}`).toBeLessThanOrEqual(iw + 1)
      if (route === '/') {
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
})

test('respects reduced motion and keeps keyboard skip link usable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.keyboard.press('Tab')
  await expect(page.locator('a.skip-link')).toBeFocused()
})

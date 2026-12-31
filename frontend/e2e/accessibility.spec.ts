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

test('runs axe-core WCAG A/AA audit across primary routes', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Explore a sample project' }).click()
  await expect(page).toHaveURL(/\/review/)

  for (const route of ['/', '/request', '/review', '/intelligence', '/clarification', '/brief']) {
    await page.goto(route)
    await page.waitForLoadState('networkidle')
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
    const serious = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
    expect(
      serious,
      `axe serious/critical violations on ${route}: ${JSON.stringify(serious.map((v) => ({ id: v.id, help: v.help, nodes: v.nodes.length })))}`,
    ).toEqual([])
  }
})

test('verifies zero horizontal overflow across all 7 responsive viewports', async ({ page }) => {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp)
    for (const route of ['/', '/request', '/review', '/intelligence', '/clarification', '/brief']) {
      await page.goto(route)
      await page.waitForTimeout(120)
      const { sw, iw } = await page.evaluate(() => ({
        sw: document.documentElement.scrollWidth,
        iw: window.innerWidth,
      }))
      expect(sw, `Overflow on ${route} at ${vp.width}x${vp.height}: ${sw} > ${iw}`).toBeLessThanOrEqual(iw + 1)
    }
  }
})

test('respects reduced motion and keeps keyboard skip link usable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.keyboard.press('Tab')
  await expect(page.locator('a.skip-link')).toBeFocused()
})

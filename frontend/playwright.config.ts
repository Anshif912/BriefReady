import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: '../docs/qa/playwright-report' }]],
  use: {
    baseURL: 'http://localhost:5173',
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium-chrome',
      use: { browserName: 'chromium', channel: 'chrome' },
    },
    {
      name: 'chromium-edge',
      use: { browserName: 'chromium', channel: 'msedge' },
    },
  ],
})

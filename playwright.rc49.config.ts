import { defineConfig, devices } from '@playwright/test'
import config from './playwright.config'

// WebKit automation is distinct from validation on a physical iPhone Safari.
export default defineConfig({
  ...config,
  testMatch: ['**/rc49-visual-analysis.spec.ts', '**/rc36-summary-export.spec.ts'],
  timeout: 90_000,
  expect: { timeout: 15_000 },
  outputDir: 'test-results/rc49-webkit',
  projects: [
    { name: 'desktop-webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'] } },
  ],
})

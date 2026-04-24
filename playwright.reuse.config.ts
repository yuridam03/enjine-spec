import { defineConfig } from '@playwright/test'
import baseConfig from './playwright.config'

export default defineConfig({
  ...baseConfig,
  workers: 1,
  timeout: 60_000,
  use: {
    ...baseConfig.use,
    baseURL: 'http://localhost:3001'
  },
  webServer: {
    command: 'NEXT_DIST_DIR=.next-e2e E2E_TEST=true npm run dev -- --port 3001',
    url: 'http://localhost:3001',
    reuseExistingServer: false
  }
})

import { expect } from '@playwright/test'
import { test } from '../fixtures'
import { visit } from '../helpers/navigation'

test.describe('auth login flow', () => {
  test('redirects unauthenticated users from the dashboard to login', async ({ page }) => {
    await visit(page, '/dashboard')

    await expect(page).toHaveURL(/\/auth\/login$/)
  })

  test('redirects fully registered users away from login to the dashboard', async ({
    authenticatedPage
  }) => {
    await visit(authenticatedPage, '/auth/login')

    await expect(authenticatedPage).toHaveURL(/\/dashboard$/, { timeout: 10_000 })
  })
})

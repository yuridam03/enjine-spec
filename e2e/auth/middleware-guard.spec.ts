import { expect, type Page } from '@playwright/test'
import { loginAsNoCompanyUser, loginAsUnverifiedUser } from '../helpers/auth'
import { test } from '../fixtures'
import { visit } from '../helpers/navigation'

const protectedRoutes = [
  '/company',
  '/messages',
  '/notifications',
  '/profile',
  '/search',
  '/settings/notifications'
]

const noCompanyBlockedRoutes = protectedRoutes.filter((route) => route !== '/search')
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function expectRedirect(page: Page, route: string, destination: string): Promise<void> {
  await visit(page, route)
  await expect(page).toHaveURL(new RegExp(`${escapeRegExp(destination)}$`))
}

test.describe('middleware auth guards', () => {
  test('redirects unauthenticated users on protected routes to login', async ({ page }) => {
    for (const route of protectedRoutes) {
      await expectRedirect(page, route, '/auth/login')
    }
  })

  test('redirects SMS-unverified users on protected routes to registration', async ({ page }) => {
    await loginAsUnverifiedUser(page)

    for (const route of protectedRoutes) {
      await expectRedirect(page, route, '/auth/register')
    }
  })

  test('allows company-less users to access search but blocks other protected routes', async ({
    page
  }) => {
    await loginAsNoCompanyUser(page)

    await visit(page, '/search')
    await expect(page).toHaveURL(/\/search$/)
    await expect(page.getByRole('heading', { name: '企業を探す' })).toBeVisible()

    for (const route of noCompanyBlockedRoutes) {
      await expectRedirect(page, route, '/auth/register')
    }
  })

  test('allows fully registered users to access protected routes', async ({ authenticatedPage }) => {
    for (const route of protectedRoutes) {
      await visit(authenticatedPage, route)
      await expect(authenticatedPage).toHaveURL(new RegExp(`${escapeRegExp(route)}$`))

      if (route === '/company') {
        await expect(authenticatedPage.getByText('山田建設株式会社')).toBeVisible()
        continue
      }

      if (route === '/profile') {
        await expect(authenticatedPage.getByRole('heading', { name: '山田太郎' })).toBeVisible()
        continue
      }

      const headingName =
        route === '/messages'
          ? 'メッセージ'
          : route === '/notifications'
            ? '通知'
            : route === '/search'
              ? '企業を探す'
              : '通知設定'
      await expect(authenticatedPage.getByRole('heading', { name: headingName })).toBeVisible()
    }
  })
})

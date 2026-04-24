import { test, expect } from '@playwright/test'
import { mkdirSync } from 'fs'
import { resolve } from 'path'
import { createMatchedApplicationFixture, loginAsDatabaseUser } from '../helpers/application-matching'
import { loginAsAdmin } from '../helpers/auth'
import { DatabaseHelper } from '../helpers/db'

const outputDir = resolve(process.cwd(), 'docs/screenshots/2026-03-27_task64_mobile-review')

test.describe('mobile responsive visual review', () => {
  test.skip(({ isMobile }) => !isMobile, 'mobile-only review')

  test.beforeAll(() => {
    mkdirSync(outputDir, { recursive: true })
  })

  test('capture representative mobile screenshots after task64 fixes', async ({ page }) => {
    await loginAsAdmin(page)

    await page.goto('/admin/companies')
    await expect(page.locator('main')).toBeVisible()
    await page.screenshot({
      path: resolve(outputDir, 'admin-companies-mobile.png'),
      fullPage: true,
    })

    await page.getByRole('button', { name: /メニューを開く/ }).click()
    await expect(page.getByTestId('admin-mobile-nav')).toBeVisible()
    await page.screenshot({
      path: resolve(outputDir, 'admin-mobile-nav-open.png'),
      fullPage: true,
    })

    await page.context().clearCookies()

    await page.goto('/projects')
    await expect(page.getByRole('heading', { name: '案件一覧' })).toBeVisible()
    await page.screenshot({
      path: resolve(outputDir, 'public-projects-mobile.png'),
    })

    await page.getByRole('button', { name: /メニューを開く/ }).click()
    await expect(page.getByTestId('mobile-nav')).toBeVisible()
    await page.screenshot({
      path: resolve(outputDir, 'public-mobile-nav-open.png'),
    })

    const db = new DatabaseHelper()
    try {
      const fixture = await createMatchedApplicationFixture(db, 'E2E mobile review')
      await loginAsDatabaseUser(page, fixture.applicantAdmin)

      await page.goto(`/messages/${fixture.chatRoomId}`)
      await expect(page.getByRole('heading', { name: fixture.project.title })).toBeVisible()
      await page.screenshot({
        path: resolve(outputDir, 'messages-thread-mobile.png'),
        fullPage: true,
      })

      await page.getByTitle('参加者').click()
      await expect(page.getByRole('heading', { name: '参加者' })).toBeVisible()
      await page.screenshot({
        path: resolve(outputDir, 'messages-participants-mobile.png'),
        fullPage: true,
      })
    } finally {
      await db.cleanup()
    }
  })
})

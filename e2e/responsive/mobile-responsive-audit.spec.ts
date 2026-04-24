import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  createMatchedApplicationFixture,
  loginAsDatabaseUser,
} from '../helpers/application-matching'
import {
  loginAsAdmin,
  loginAsUser,
} from '../helpers/auth'
import { DatabaseHelper } from '../helpers/db'

test.describe('mobile responsive audit', () => {
  test.skip(({ isMobile }) => !isMobile, 'mobile-only audit')

  async function hasHorizontalOverflow(page: Page): Promise<boolean> {
    return page.evaluate(() => {
      const root = document.scrollingElement ?? document.documentElement
      return root.scrollWidth > root.clientWidth + 1
    })
  }

  async function expectNoHorizontalOverflow(page: Page, label: string) {
    const overflow = await hasHorizontalOverflow(page)
    expect.soft(overflow, `${label} should not force document-level horizontal overflow`).toBe(false)
  }

  async function expectMinTouchTarget(locator: Locator, label: string, minimum = 44) {
    const box = await locator.boundingBox()
    expect.soft(box?.width ?? 0, `${label} width should be at least ${minimum}px`).toBeGreaterThanOrEqual(minimum)
    expect.soft(box?.height ?? 0, `${label} height should be at least ${minimum}px`).toBeGreaterThanOrEqual(minimum)
  }

  test('admin screens remain usable on a mobile viewport', async ({ page }) => {
    await loginAsAdmin(page)

    await page.goto('/admin/companies')
    await expect(page.locator('main')).toBeVisible()

    const sidebarCount = await page.locator('aside').count()
    if (sidebarCount > 0) {
      expect.soft(await page.locator('aside').isVisible(), 'sidebar should not be persistently visible on mobile').toBe(false)
    }

    const menuButton = page.getByRole('button', { name: /メニュー/ })
    const menuButtonCount = await menuButton.count()
    expect.soft(menuButtonCount, 'admin mobile menu trigger should exist').toBeGreaterThan(0)
    if (menuButtonCount > 0) {
      await expectMinTouchTarget(menuButton.first(), 'admin mobile menu trigger')
    }

    const viewport = page.viewportSize()
    const mainBox = await page.locator('main').boundingBox()
    if (viewport && mainBox) {
      expect.soft(
        mainBox.width,
        'admin main content should retain near-full mobile width'
      ).toBeGreaterThanOrEqual(Math.max(280, viewport.width - 32))
    }

    await expectNoHorizontalOverflow(page, '/admin/companies')

    for (const path of ['/admin', '/admin/projects', '/admin/job-postings']) {
      await page.goto(path)
      await expect(page.locator('main')).toBeVisible()
      await expectNoHorizontalOverflow(page, path)
    }
  })

  test('public and onboarding entry points remain mobile-safe', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: '建設業の仲間を、ここで見つけよう' })).toBeVisible()

    const hamburger = page.getByRole('button', { name: 'メニューを開く' })
    await expect(hamburger).toBeVisible()
    await expectMinTouchTarget(hamburger, 'public mobile hamburger')
    await hamburger.click()
    await expect(page.getByTestId('mobile-nav')).toBeVisible()
    await expectNoHorizontalOverflow(page, '/')

    for (const path of ['/companies', '/projects', '/auth/login']) {
      await page.goto(path)
      await expect(page.locator('body')).toBeVisible()
      await expectNoHorizontalOverflow(page, path)
    }
  })

  test('authenticated company pages remain mobile-safe', async ({ page }) => {
    await loginAsUser(page)

    for (const path of ['/company', '/company/badges', '/company/referrals', '/messages', '/notifications']) {
      await page.goto(path)
      await expect(page.locator('body')).toBeVisible()
      await expectNoHorizontalOverflow(page, path)
    }
  })

  test('message detail uses a mobile-friendly participant panel', async ({ page }) => {
    const db = new DatabaseHelper()

    try {
      const fixture = await createMatchedApplicationFixture(db, 'E2E mobile audit')
      await loginAsDatabaseUser(page, fixture.applicantAdmin)

      await page.goto(`/messages/${fixture.chatRoomId}`)
      await expect(page.getByRole('heading', { name: fixture.project.title })).toBeVisible()

      const participantsButton = page.getByTitle('参加者')
      await expect(participantsButton).toBeVisible()
      await expectMinTouchTarget(participantsButton, 'message participant toggle')
      await participantsButton.click()

      await expect(page.getByRole('heading', { name: /参加者 \(/ })).toBeVisible()
      await expectNoHorizontalOverflow(page, '/messages/[chatRoomId]')

      const panel = page.locator('.w-64').last()
      const position = await panel.evaluate((element) => getComputedStyle(element).position)
      expect.soft(
        position === 'fixed' || position === 'absolute',
        'participant panel should overlay on mobile instead of consuming thread width'
      ).toBe(true)
    } finally {
      await db.cleanup()
    }
  })
})

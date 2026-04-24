import { expect, type Page } from '@playwright/test'
import { normalizePhoneNumber } from '../../src/lib/auth/phone'
import { test } from '../fixtures'
import {
  loginAsDatabaseUser,
  postJsonInPage
} from '../helpers/application-matching'
import { visit } from '../helpers/navigation'

function buildUniquePhoneNumber(): string {
  const suffix = `${Date.now()}${Math.floor(Math.random() * 1_000)}`
    .slice(-8)
    .padStart(8, '0')
  return `090${suffix}`
}

function buildUniqueClientIp(): string {
  return [
    10,
    Math.floor(Math.random() * 200) + 1,
    Math.floor(Math.random() * 200) + 1,
    Math.floor(Math.random() * 200) + 1
  ].join('.')
}

async function enterOtpCode(page: Page, code: string): Promise<void> {
  await page.getByRole('textbox', { name: '認証コード 1桁目' }).click()
  await page.keyboard.type(code, { delay: 50 })

  for (const [index, digit] of [...code].entries()) {
    await expect(
      page.getByRole('textbox', { name: `認証コード ${index + 1}桁目` })
    ).toHaveValue(digit)
  }

  await expect(page.getByRole('button', { name: '認証する' })).toBeEnabled()
}

async function waitForSmsCode(
  db: { getLatestSmsVerificationCode(phoneNumber: string): Promise<string | null> },
  phoneNumber: string
): Promise<string> {
  let latestCode: string | null = null

  await expect
    .poll(async () => {
      latestCode = await db.getLatestSmsVerificationCode(phoneNumber)
      return latestCode
    }, {
      timeout: 10_000
    })
    .toMatch(/^\d{6}$/)

  if (!latestCode) {
    throw new Error(`SMS verification code was not created for ${phoneNumber}`)
  }

  return latestCode
}

test.describe('phone change flow', () => {
  test('changing the phone number requires reverification and redirects to /auth/reverify', async ({
    page,
    db
  }) => {
    test.setTimeout(90_000)
    const company = await db.createTestCompany({ status: 'active' })
    const user = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 電話変更管理者'
    })
    const newPhoneNumber = buildUniquePhoneNumber()

    await loginAsDatabaseUser(page, user)
    await page.context().setExtraHTTPHeaders({
      'x-forwarded-for': buildUniqueClientIp()
    })

    const response = await postJsonInPage<{ success: boolean; maskedPhone: string }>(
      page,
      '/api/auth/phone/change',
      { newPhoneNumber }
    )

    expect(response.status).toBe(200)
    await expect
      .poll(async () => {
        const updated = await db.getUserById(user.id)
        return {
          phoneNumber: updated?.phone_number ?? null,
          phoneVerified: updated?.phone_verified ?? null
        }
      })
      .toEqual({
        phoneNumber: normalizePhoneNumber(newPhoneNumber),
        phoneVerified: false
      })

    await visit(page, '/dashboard')
    await expect(page).toHaveURL(/\/auth\/reverify$/)
    await expect(page.getByRole('heading', { name: '電話番号の再認証' })).toBeVisible()
  })

  test('user can verify the changed phone number and regain access to protected pages', async ({
    page,
    db
  }) => {
    test.setTimeout(90_000)
    const company = await db.createTestCompany({ status: 'active' })
    const user = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 電話再認証管理者'
    })
    const newPhoneNumber = buildUniquePhoneNumber()

    await loginAsDatabaseUser(page, user)
    await page.context().setExtraHTTPHeaders({
      'x-forwarded-for': buildUniqueClientIp()
    })

    const changeResponse = await postJsonInPage<{ success: boolean }>(
      page,
      '/api/auth/phone/change',
      { newPhoneNumber }
    )
    expect(changeResponse.status).toBe(200)

    const code = await waitForSmsCode(db, normalizePhoneNumber(newPhoneNumber))

    await visit(page, '/auth/reverify')
    await expect(page.getByRole('heading', { name: '電話番号の再認証' })).toBeVisible()

    await enterOtpCode(page, code)
    await page.getByRole('button', { name: '認証する' }).click()

    await expect
      .poll(async () => (await db.getUserById(user.id))?.phone_verified ?? null)
      .toBe(true)

    await visit(page, '/projects')
    await expect(page).toHaveURL(/\/projects$/)
    await expect(page.getByRole('heading', { name: '案件管理' })).toBeVisible()
  })

  test('old sessions are invalidated immediately after a phone number change', async ({
    browser,
    db
  }) => {
    test.setTimeout(90_000)
    const company = await db.createTestCompany({ status: 'active' })
    const user = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E マルチセッション管理者'
    })
    const newPhoneNumber = buildUniquePhoneNumber()
    const firstContext = await browser.newContext()
    const secondContext = await browser.newContext()
    const firstPage = await firstContext.newPage()
    const secondPage = await secondContext.newPage()

    try {
      await loginAsDatabaseUser(firstPage, user)
      await loginAsDatabaseUser(secondPage, user)
      await firstContext.setExtraHTTPHeaders({
        'x-forwarded-for': buildUniqueClientIp()
      })

      const changeResponse = await postJsonInPage<{ success: boolean }>(
        firstPage,
        '/api/auth/phone/change',
        { newPhoneNumber }
      )
      expect(changeResponse.status).toBe(200)

      await expect
        .poll(async () => (await db.getUserById(user.id))?.phone_verified ?? null)
        .toBe(false)

      await visit(secondPage, '/dashboard')
      await expect(secondPage).toHaveURL(/\/auth\/reverify$/)
      await expect(secondPage.getByRole('heading', { name: '電話番号の再認証' })).toBeVisible()
    } finally {
      await firstContext.close()
      await secondContext.close()
    }
  })
})

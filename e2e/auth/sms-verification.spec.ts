import { expect, type Page } from '@playwright/test'
import type { Database } from '../../src/types/database'
import { normalizePhoneNumber } from '../../src/lib/auth/phone'
import { loginAsUser } from '../helpers/auth'
import { test } from '../fixtures'
import { visit } from '../helpers/navigation'

type UserRow = Database['public']['Tables']['users']['Row']
type UserSessionRole = 'admin' | 'member'

function toUserSessionRole(role: UserRow['role']): UserSessionRole {
  if (role !== 'admin' && role !== 'member') {
    throw new Error(`Unsupported E2E user role: ${role}`)
  }
  return role
}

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

async function loginAsDatabaseUser(page: Page, user: UserRow): Promise<void> {
  await loginAsUser(page, {
    user_id: user.id,
    company_id: user.company_id,
    line_user_id: user.line_user_id,
    role: toUserSessionRole(user.role),
    phone_verified: user.phone_verified,
    phone_verified_at: user.phone_verified_at ? Date.parse(user.phone_verified_at) : null
  })
}

async function enterOtpCode(page: Page, code: string): Promise<void> {
  for (const [index, digit] of [...code].entries()) {
    await page.getByRole('textbox', { name: `認証コード ${index + 1}桁目` }).fill(digit)
  }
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

async function isolateSmsRateLimit(page: Page): Promise<void> {
  await page.context().setExtraHTTPHeaders({
    'x-real-ip': buildUniqueClientIp()
  })
}

async function clickAndWaitForSmsSend(page: Page) {
  const button = page.getByRole('button', { name: '認証コードを送信' })

  for (let attempt = 0; attempt < 3; attempt++) {
    const responsePromise = page
      .waitForResponse((candidate) => candidate.url().includes('/api/auth/sms/send'), {
        timeout: 10_000
      })
      .catch(() => null)

    await button.click()

    const response = await responsePromise
    if (response) {
      return response
    }
  }

  throw new Error('SMS send request was not issued')
}

test.describe('sms verification flow', () => {
  test('sends and verifies an SMS code for a new unverified user', async ({ page, db }) => {
    const user = await db.createTestUser({
      company_id: null,
      phone_number: null,
      phone_verified: false,
      phone_verified_at: null,
      role: 'member'
    })
    const phoneNumber = buildUniquePhoneNumber()

    await isolateSmsRateLimit(page)
    await loginAsDatabaseUser(page, user)
    await visit(page, '/auth/register')

    await page.getByLabel('携帯電話番号').fill(phoneNumber)
    expect((await clickAndWaitForSmsSend(page)).ok()).toBe(true)

    const code = await waitForSmsCode(db, normalizePhoneNumber(phoneNumber))

    await enterOtpCode(page, code)
    await page.getByRole('button', { name: '認証する' }).click()

    await expect(page.getByRole('heading', { name: '企業の設定' })).toBeVisible()
  })

  test('shows an error when an invalid verification code is submitted', async ({ page, db }) => {
    const user = await db.createTestUser({
      company_id: null,
      phone_number: null,
      phone_verified: false,
      phone_verified_at: null,
      role: 'member'
    })
    const phoneNumber = buildUniquePhoneNumber()

    await isolateSmsRateLimit(page)
    await loginAsDatabaseUser(page, user)
    await visit(page, '/auth/register')

    await page.getByLabel('携帯電話番号').fill(phoneNumber)
    expect((await clickAndWaitForSmsSend(page)).ok()).toBe(true)

    const actualCode = await waitForSmsCode(db, normalizePhoneNumber(phoneNumber))
    const invalidCode =
      actualCode === '000000'
        ? '999999'
        : `${actualCode.slice(0, 5)}${actualCode[5] === '9' ? '8' : '9'}`

    await enterOtpCode(page, invalidCode)
    await page.getByRole('button', { name: '認証する' }).click()

    await expect(page.getByText('認証コードが正しくありません')).toBeVisible()
  })

  test('shows an error when the phone number is already registered', async ({ page, db }) => {
    const duplicatePhoneNumber = buildUniquePhoneNumber()
    await db.createTestUser({
      company_id: null,
      phone_number: normalizePhoneNumber(duplicatePhoneNumber),
      phone_verified: true,
      role: 'member'
    })
    const user = await db.createTestUser({
      company_id: null,
      phone_number: null,
      phone_verified: false,
      phone_verified_at: null,
      role: 'member'
    })

    await isolateSmsRateLimit(page)
    await loginAsDatabaseUser(page, user)
    await visit(page, '/auth/register')

    await page.getByLabel('携帯電話番号').fill(duplicatePhoneNumber)
    expect((await clickAndWaitForSmsSend(page)).status()).toBe(409)

    await expect(page.getByText('この電話番号は既に登録されています')).toBeVisible()
  })
})

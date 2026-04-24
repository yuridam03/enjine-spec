import { expect, type Page } from '@playwright/test'
import type { Database } from '../../src/types/database'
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

async function clickAndWaitForResponse(
  page: Page,
  buttonName: string | RegExp,
  pathFragment: string
) {
  const button = page.getByRole('button', { name: buttonName })

  for (let attempt = 0; attempt < 3; attempt++) {
    const responsePromise = page
      .waitForResponse((candidate) => candidate.url().includes(pathFragment), {
        timeout: 10_000
      })
      .catch(() => null)

    await button.click()

    const response = await responsePromise
    if (response) {
      return response
    }
  }

  throw new Error(`Request for ${pathFragment} was not issued`)
}

async function openCompanySetupStep(
  page: Page,
  buttonName: RegExp,
  headingName: string
): Promise<void> {
  const button = page.getByRole('button', { name: buttonName })

  for (let attempt = 0; attempt < 3; attempt++) {
    await button.click()

    try {
      await expect(page.getByRole('heading', { name: headingName })).toBeVisible({
        timeout: 3_000
      })
      return
    } catch {
      // Retry until hydration catches up.
    }
  }

  await expect(page.getByRole('heading', { name: headingName })).toBeVisible({
    timeout: 10_000
  })
}

async function acceptRequiredConsents(page: Page): Promise<void> {
  await page
    .getByRole('checkbox', {
      name: /求人掲載企業・求職者への紹介のために、求職者情報または求人情報を提供すること/
    })
    .check()
  await page
    .getByRole('checkbox', {
      name: /ユーザーの興味のある他社サービスの案内のため、当該サービス提供会社にユーザー情報を提供すること/
    })
    .check()
}

test.describe('company registration flow', () => {
  test('creates a new company for an SMS-verified user without a company', async ({ page, db }) => {
    const user = await db.createTestUser({
      company_id: null,
      phone_verified: true,
      role: 'member'
    })

    await loginAsDatabaseUser(page, user)
    await visit(page, '/auth/register')

    await openCompanySetupStep(page, /^新規企業登録/, '企業情報を入力')
    await page.getByLabel(/企業名/).fill('E2E 新規建設株式会社')
    await page.getByLabel(/所在地/).fill('東京都千代田区1-2-3')
    await page.getByLabel(/連絡先/).fill('03-0000-0000')
    await page.getByLabel(/建設業許可番号/).fill('東京都知事許可 第12345号')
    await acceptRequiredConsents(page)
    expect((await clickAndWaitForResponse(page, '登録する', '/api/companies')).status()).toBe(
      201
    )

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 })
    await expect
      .poll(async () => (await db.getUserById(user.id))?.company_id ?? null, {
        timeout: 10_000
      })
      .not.toBeNull()
  })

  test('joins an existing company with a valid invite code', async ({ page, db }) => {
    const company = await db.createTestCompany({
      name: 'E2E 招待先企業'
    })
    const user = await db.createTestUser({
      company_id: null,
      phone_verified: true,
      role: 'member'
    })

    await loginAsDatabaseUser(page, user)
    await visit(page, '/auth/register')

    await openCompanySetupStep(page, /^既存企業に参加/, '招待コードを入力')
    await page.getByLabel('招待コード').fill(company.referral_code)
    await acceptRequiredConsents(page)
    expect((await clickAndWaitForResponse(page, '参加する', '/api/companies/join')).status()).toBe(
      200
    )

    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 10_000 })
    await expect
      .poll(async () => (await db.getUserById(user.id))?.company_id ?? null, {
        timeout: 10_000
      })
      .toBe(company.id)
  })

  test('shows an error for an invalid invite code', async ({ page, db }) => {
    const user = await db.createTestUser({
      company_id: null,
      phone_verified: true,
      role: 'member'
    })

    await loginAsDatabaseUser(page, user)
    await visit(page, '/auth/register')

    await openCompanySetupStep(page, /^既存企業に参加/, '招待コードを入力')
    await page.getByLabel('招待コード').fill('INVALIDCODE')
    await acceptRequiredConsents(page)
    expect((await clickAndWaitForResponse(page, '参加する', '/api/companies/join')).status()).toBe(
      404
    )

    await expect(page.getByText('招待コードが見つかりません')).toBeVisible()
  })
})

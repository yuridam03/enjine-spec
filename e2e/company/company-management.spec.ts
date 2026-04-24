import { expect, type Page } from '@playwright/test'
import { createAdminClient } from '../../src/lib/supabase/admin'
import type { Database } from '../../src/types/database'
import { test } from '../fixtures'
import { loginAsUser } from '../helpers/auth'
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
  pathFragment: string,
  method: string
) {
  const responsePromise = page.waitForResponse(
    (candidate) =>
      candidate.url().includes(pathFragment) && candidate.request().method() === method,
    { timeout: 30_000 }
  )

  await page.getByRole('button', { name: buttonName }).click({ force: true })
  return responsePromise
}

test.describe('company management flow', () => {
  test('company admin edits company information and sees the updated profile', async ({
    page,
    db
  }) => {
    const admin = createAdminClient()
    const company = await db.createTestCompany({
      name: 'E2E 管理企業 編集前',
      address: '東京都渋谷区編集前1-1-1',
      contact_info: '03-1000-0001',
      status: 'active'
    })
    const adminUser = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 企業管理者'
    })

    await loginAsDatabaseUser(page, adminUser)
    await visit(page, '/company/edit')
    await page.waitForLoadState('load')
    await expect(page.getByRole('heading', { name: '企業情報編集' })).toBeVisible()
    await expect(page.locator('#name')).toHaveValue('E2E 管理企業 編集前')

    const strengthsField = page.locator('#strengths')
    await expect(strengthsField).toHaveValue('')
    await strengthsField.fill('E2E で更新した企業紹介')
    await expect(strengthsField).toHaveValue('E2E で更新した企業紹介')

    expect(
      (await clickAndWaitForResponse(page, '保存', `/api/companies/${company.id}`, 'PATCH')).status()
    ).toBe(200)
    await expect(page.getByText('保存しました')).toBeVisible()

    await expect
      .poll(async () => {
        const { data } = await admin
          .from('companies')
          .select('strengths')
          .eq('id', company.id)
          .maybeSingle()
        return data
      })
      .toMatchObject({
        strengths: 'E2E で更新した企業紹介'
      })

    await visit(page, '/company')
    await expect(page.getByText('E2E で更新した企業紹介')).toBeVisible()
  })

  test('company admin regenerates the invite code and sees the new code', async ({
    page,
    db
  }) => {
    const company = await db.createTestCompany({
      name: 'E2E 招待コード企業',
      status: 'active'
    })
    const adminUser = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 招待コード管理者'
    })

    await loginAsDatabaseUser(page, adminUser)
    await visit(page, '/company/members')
    await expect(page.getByRole('heading', { name: 'メンバー管理' })).toBeVisible()

    const inviteCard = page.getByRole('heading', { name: '招待コード' }).locator('xpath=..')
    const codeInput = inviteCard.locator('input').first()
    const originalCode = await codeInput.inputValue()

    page.once('dialog', async (dialog) => {
      await dialog.accept()
    })

    await page.getByRole('button', { name: 'コードを再生成する' }).scrollIntoViewIfNeeded()
    expect(
      (
        await clickAndWaitForResponse(
          page,
          'コードを再生成する',
          `/api/companies/${company.id}/invite/regenerate`,
          'POST'
        )
      ).status()
    ).toBe(200)

    await expect(codeInput).not.toHaveValue(originalCode)
  })

  test('company admin sees the current member list', async ({ page, db }) => {
    const company = await db.createTestCompany({
      name: 'E2E メンバー一覧企業',
      status: 'active'
    })
    const adminUser = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 管理者メンバー'
    })
    const memberUser = await db.createTestUser({
      company_id: company.id,
      role: 'member',
      display_name: 'E2E 一般メンバー'
    })

    await loginAsDatabaseUser(page, adminUser)
    await visit(page, '/company/members')
    await expect(page.getByRole('heading', { name: 'メンバー管理' })).toBeVisible()

    await expect(page.getByText('メンバー一覧（2名）')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('E2E 管理者メンバー')).toBeVisible()
    await expect(page.getByText('E2E 一般メンバー')).toBeVisible()
    await expect(page.getByText('(自分)')).toBeVisible()
    await expect(page.getByRole('button', { name: '除外' })).toBeVisible()

    void memberUser
  })
})

import { expect } from '@playwright/test'
import { createAdminClient } from '../../src/lib/supabase/admin'
import { test } from '../fixtures'
import { visit } from '../helpers/navigation'

async function countNotifications(userId: string, type: string, referenceId: string): Promise<number> {
  const admin = createAdminClient()
  const { count } = await admin
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('type', type)
    .eq('reference_id', referenceId)

  return count ?? 0
}

test.describe('company approval flow', () => {
  test('admin dashboard lists provisional companies', async ({ adminPage }) => {
    await visit(adminPage, '/admin/companies')

    await expect(adminPage.getByRole('heading', { level: 1, name: '企業管理' })).toBeVisible()
    await expect(adminPage.getByRole('button', { name: '仮登録' })).toBeVisible()
    await expect(adminPage.getByRole('link', { name: '新興建設合同会社' })).toBeVisible()
  })

  test('admin approves a provisional company and creates a notification', async ({
    adminPage,
    db
  }) => {
    const admin = createAdminClient()
    const company = await db.createTestCompany({
      name: 'E2E 承認対象企業',
      status: 'provisional'
    })
    const companyAdmin = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 承認対象管理者'
    })

    await visit(adminPage, `/admin/companies/${company.id}`)
    await expect(
      adminPage.getByRole('heading', { level: 1, name: 'E2E 承認対象企業' })
    ).toBeVisible()

    adminPage.once('dialog', async (dialog) => {
      await dialog.accept()
    })

    const approveButton = adminPage.getByRole('button', { name: '承認する' })
    await approveButton.scrollIntoViewIfNeeded()
    const responsePromise = adminPage.waitForResponse(
      (candidate) =>
        candidate.url().includes(`/api/admin/companies/${company.id}/approve`) &&
        candidate.request().method() === 'POST',
      { timeout: 10_000 }
    )
    await approveButton.click({ force: true })
    expect((await responsePromise).status()).toBe(200)

    await expect(adminPage).toHaveURL(/\/admin\/companies$/)
    await expect
      .poll(async () => {
        const { data } = await admin
          .from('companies')
          .select('status')
          .eq('id', company.id)
          .maybeSingle()
        return data?.status ?? null
      })
      .toBe('active')
    await expect
      .poll(() => countNotifications(companyAdmin.id, 'company_approved', company.id))
      .toBe(1)
  })

  test('admin rejects a provisional company with a reason', async ({ adminPage, db }) => {
    const admin = createAdminClient()
    const company = await db.createTestCompany({
      name: 'E2E 差し戻し対象企業',
      status: 'provisional'
    })
    const companyAdmin = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 差し戻し対象管理者'
    })
    const reason = '必要情報が不足しているため差し戻し'

    await visit(adminPage, `/admin/companies/${company.id}`)
    await expect(
      adminPage.getByRole('heading', { level: 1, name: 'E2E 差し戻し対象企業' })
    ).toBeVisible()

    const openRejectButton = adminPage.getByRole('button', { name: '差し戻す' }).first()
    await openRejectButton.scrollIntoViewIfNeeded()
    await openRejectButton.click({ force: true })
    await adminPage.getByPlaceholder('差し戻し理由を入力してください...').fill(reason)

    const responsePromise = adminPage.waitForResponse(
      (candidate) =>
        candidate.url().includes(`/api/admin/companies/${company.id}/reject`) &&
        candidate.request().method() === 'POST',
      { timeout: 10_000 }
    )
    await adminPage.getByRole('button', { name: '差し戻す' }).last().click({ force: true })
    expect((await responsePromise).status()).toBe(200)

    await expect(adminPage).toHaveURL(/\/admin\/companies$/)
    await expect
      .poll(async () => {
        const { data } = await admin
          .from('companies')
          .select('status, rejection_reason')
          .eq('id', company.id)
          .maybeSingle()
        return data
      })
      .toMatchObject({
        status: 'provisional',
        rejection_reason: reason
      })
    await expect
      .poll(() => countNotifications(companyAdmin.id, 'company_rejected', company.id))
      .toBe(1)
  })
})

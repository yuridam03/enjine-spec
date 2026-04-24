import { expect } from '@playwright/test'
import { createAdminClient } from '../../src/lib/supabase/admin'
import { test } from '../fixtures'
import { visit } from '../helpers/navigation'

test.describe('project approval flow', () => {
  test('admin opens the dashboard and confirms under-review projects in the admin list', async ({
    adminPage,
    db
  }) => {
    const company = await db.createTestCompany({
      name: 'E2E 案件審査企業 一覧',
      status: 'active'
    })
    const user = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 案件審査担当 一覧'
    })
    const project = await db.createTestProject({
      company_id: company.id,
      created_by_user_id: user.id,
      title: `E2E 審査待ち案件 一覧 ${Date.now()}`,
      location: '北海道札幌市中央区1-1-1',
      required_job_categories: ['配管工'],
      status: 'under_review'
    })

    await visit(adminPage, '/admin')
    await expect(adminPage.getByRole('heading', { level: 1, name: 'ダッシュボード' })).toBeVisible()

    await adminPage.getByRole('link', { name: /審査中案件/ }).click({ force: true })
    await expect(adminPage).toHaveURL(/\/admin\/projects$/)
    await expect(adminPage.getByText(project.title)).toBeVisible()
  })

  test('admin approves an under-review project and it becomes searchable', async ({
    adminPage,
    secondCompanyPage,
    db
  }) => {
    const admin = createAdminClient()
    const company = await db.createTestCompany({
      name: 'E2E 案件審査企業 承認',
      status: 'active'
    })
    const user = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 案件審査担当 承認'
    })
    const project = await db.createTestProject({
      company_id: company.id,
      created_by_user_id: user.id,
      title: `E2E 承認案件 ${Date.now()}`,
      location: '福岡県福岡市博多区2-2-2',
      required_job_categories: ['配管工'],
      compensation: '日当28,000円',
      status: 'under_review'
    })

    await visit(adminPage, `/admin/projects/${project.id}`)
    await expect(adminPage.getByRole('heading', { level: 1, name: project.title })).toBeVisible()

    adminPage.once('dialog', async (dialog) => {
      await dialog.accept()
    })

    const approveButton = adminPage.getByRole('button', { name: '承認する' })
    await approveButton.scrollIntoViewIfNeeded()
    const responsePromise = adminPage.waitForResponse(
      (candidate) =>
        candidate.url().includes(`/api/admin/projects/${project.id}/approve`) &&
        candidate.request().method() === 'POST',
      { timeout: 10_000 }
    )
    await approveButton.click({ force: true })
    expect((await responsePromise).status()).toBe(200)

    await expect
      .poll(async () => {
        const { data } = await admin
          .from('projects')
          .select('status')
          .eq('id', project.id)
          .maybeSingle()
        return data?.status ?? null
      })
      .toBe('published')

    await visit(secondCompanyPage, '/projects/search')
    await expect(secondCompanyPage.getByText(project.title)).toBeVisible({ timeout: 10_000 })
  })

  test('admin rejects an under-review project with a reason', async ({ adminPage, db }) => {
    const admin = createAdminClient()
    const company = await db.createTestCompany({
      name: 'E2E 案件審査企業 差し戻し',
      status: 'active'
    })
    const user = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 案件審査担当 差し戻し'
    })
    const project = await db.createTestProject({
      company_id: company.id,
      created_by_user_id: user.id,
      title: `E2E 差し戻し案件 ${Date.now()}`,
      location: '長崎県長崎市3-3-3',
      required_job_categories: ['配管工'],
      status: 'under_review'
    })
    const reason = '作業内容の詳細が不足しているため差し戻し'

    await visit(adminPage, `/admin/projects/${project.id}`)
    await expect(adminPage.getByRole('heading', { level: 1, name: project.title })).toBeVisible()

    const openRejectButton = adminPage.getByRole('button', { name: '差し戻す' }).first()
    await openRejectButton.scrollIntoViewIfNeeded()
    await openRejectButton.click({ force: true })
    await adminPage.getByPlaceholder('差し戻し理由を入力してください...').fill(reason)

    const responsePromise = adminPage.waitForResponse(
      (candidate) =>
        candidate.url().includes(`/api/admin/projects/${project.id}/reject`) &&
        candidate.request().method() === 'POST',
      { timeout: 10_000 }
    )
    await adminPage.getByRole('button', { name: '差し戻す' }).last().click({ force: true })
    expect((await responsePromise).status()).toBe(200)

    await expect
      .poll(async () => {
        const { data } = await admin
          .from('projects')
          .select('status, rejection_reason')
          .eq('id', project.id)
          .maybeSingle()
        return data
      })
      .toMatchObject({
        status: 'rejected',
        rejection_reason: reason
      })
    await expect(adminPage.getByText(reason)).toBeVisible()
    await expect(adminPage.getByText('差し戻し', { exact: true })).toBeVisible()
  })
})

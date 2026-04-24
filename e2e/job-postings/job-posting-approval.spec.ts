import { expect } from '@playwright/test'
import { createAdminClient } from '../../src/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '../../src/lib/id'
import { test } from '../fixtures'
import type { DatabaseHelper } from '../helpers/db'
import { visit } from '../helpers/navigation'

async function createUnderReviewJobPosting(
  db: DatabaseHelper,
  title: string
): Promise<{ id: string; companyId: string }> {
  const admin = createAdminClient()
  const company = await db.createTestCompany({
    name: `E2E 求人審査企業 ${Date.now()}`,
    address: '東京都千代田区1-2-3',
    status: 'active'
  })

  const { data, error } = await admin
    .from('job_postings')
    .insert({
      id: generatePrefixedId(ID_PREFIXES.jobPosting),
      company_id: company.id,
      reference_number: `E2E-REVIEW-${Date.now()}-${Math.floor(Math.random() * 10_000)}`,
      title,
      description: 'E2E の求人審査テストで作成した求人です',
      state: '東京都',
      city: '千代田区丸の内1-1-1',
      station: '東京駅',
      salary: '月給 350,000円〜450,000円',
      job_type: 'full_time',
      benefits: '社会保険完備、交通費支給',
      insurance: '雇用保険、労災保険、健康保険、厚生年金',
      prevent_smoke: '屋内原則禁煙（喫煙室あり）',
      working_hours: '8:00〜17:00（休憩1時間）',
      holiday: '日曜日、祝日',
      contract_period: '期間の定めなし',
      requirements: '普通自動車免許',
      status: 'under_review'
    })
    .select('id, company_id')
    .single()

  if (error || !data) {
    throw new Error(`Failed to create under-review job posting: ${error?.message ?? 'unknown'}`)
  }

  return {
    id: data.id,
    companyId: data.company_id
  }
}

test.describe('job posting approval flow', () => {
  test('admin approves a job posting and sets published_at', async ({ adminPage, db }) => {
    test.setTimeout(90_000)
    const admin = createAdminClient()
    const title = `E2E 求人承認 ${Date.now()}`
    const jobPosting = await createUnderReviewJobPosting(db, title)

    await visit(adminPage, `/admin/job-postings/${jobPosting.id}`)
    await expect(adminPage.getByRole('heading', { name: title })).toBeVisible()
    await expect(adminPage.getByText('審査中', { exact: true })).toBeVisible()

    adminPage.once('dialog', (dialog) => dialog.accept())
    const responsePromise = adminPage.waitForResponse(
      (candidate) =>
        candidate.url().includes(`/api/admin/job-postings/${jobPosting.id}/approve`) &&
        candidate.request().method() === 'POST',
      { timeout: 30_000 }
    )
    await adminPage.getByRole('button', { name: '承認する' }).click()
    expect((await responsePromise).status()).toBe(200)

    await expect
      .poll(async () => {
        const { data } = await admin
          .from('job_postings')
          .select('status, published_at')
          .eq('id', jobPosting.id)
          .maybeSingle()
        return data?.status === 'published' && Boolean(data.published_at)
      })
      .toBe(true)

    await expect(adminPage.getByText('求人を承認しました')).toBeVisible()
    await expect(adminPage.getByText('公開中', { exact: true })).toBeVisible()
  })

  test('admin rejects a job posting with a reason', async ({ adminPage, db }) => {
    test.setTimeout(90_000)
    const admin = createAdminClient()
    const title = `E2E 求人差し戻し ${Date.now()}`
    const rejectionReason = '勤務条件の記載が不足しています'
    const jobPosting = await createUnderReviewJobPosting(db, title)

    await visit(adminPage, `/admin/job-postings/${jobPosting.id}`)
    await expect(adminPage.getByRole('heading', { name: title })).toBeVisible()

    await adminPage.getByRole('button', { name: '差し戻す' }).click()
    await adminPage.getByPlaceholder('差し戻し理由を入力してください...').fill(rejectionReason)

    const responsePromise = adminPage.waitForResponse(
      (candidate) =>
        candidate.url().includes(`/api/admin/job-postings/${jobPosting.id}/reject`) &&
        candidate.request().method() === 'POST',
      { timeout: 30_000 }
    )
    await adminPage.locator('button', { hasText: '差し戻す' }).last().click()
    expect((await responsePromise).status()).toBe(200)

    await expect
      .poll(async () => {
        const { data } = await admin
          .from('job_postings')
          .select('status, rejection_reason')
          .eq('id', jobPosting.id)
          .maybeSingle()
        return data?.status === 'rejected' && data.rejection_reason === rejectionReason
      })
      .toBe(true)

    await expect(adminPage.getByText('求人を差し戻しました')).toBeVisible()
    await expect(adminPage.getByText('差し戻し', { exact: true })).toBeVisible()
    await expect(adminPage.getByText(rejectionReason)).toBeVisible()
  })
})

import { expect, type Page } from '@playwright/test'
import { createAdminClient } from '../../src/lib/supabase/admin'
import { test } from '../fixtures'
import { loginAsDatabaseUser } from '../helpers/application-matching'
import { visit } from '../helpers/navigation'

async function createJobPostingThroughForm(
  page: Page,
  actionName: '下書き保存' | '審査に提出',
  values: {
    title: string
    description?: string
    state?: string
    city?: string
    salary?: string
    jobType?: string
    benefits?: string
    insurance?: string
    preventSmoke?: string
    workingHours?: string
    holiday?: string
    contractPeriod?: string
  }
): Promise<string> {
  const titleField = page.locator('#title')
  const hydrationProbeValue = '__e2e_job_posting_form_ready__'

  await page.waitForLoadState('load')
  await expect(page.getByRole('heading', { name: '求人作成' })).toBeVisible()
  await expect(titleField).toHaveValue('')
  await titleField.fill(hydrationProbeValue)
  await expect(titleField).toHaveValue(hydrationProbeValue)
  await page.waitForTimeout(250)
  await expect(titleField).toHaveValue(hydrationProbeValue)
  await titleField.fill('')
  await expect(titleField).toHaveValue('')

  await titleField.fill(values.title)

  if (values.description !== undefined) {
    await page.locator('#description').fill(values.description)
  }
  if (values.state !== undefined) {
    await page.locator('#state').selectOption(values.state)
  }
  if (values.city !== undefined) {
    await page.locator('#city').fill(values.city)
  }
  if (values.salary !== undefined) {
    await page.locator('#salary').fill(values.salary)
  }
  if (values.jobType !== undefined) {
    await page.locator('#jobType').selectOption(values.jobType)
  }
  if (values.benefits !== undefined) {
    await page.locator('#benefits').fill(values.benefits)
  }
  if (values.insurance !== undefined) {
    await page.locator('#insurance').fill(values.insurance)
  }
  if (values.preventSmoke !== undefined) {
    await page.locator('#preventSmoke').fill(values.preventSmoke)
  }
  if (values.workingHours !== undefined) {
    await page.locator('#workingHours').fill(values.workingHours)
  }
  if (values.holiday !== undefined) {
    await page.locator('#holiday').fill(values.holiday)
  }
  if (values.contractPeriod !== undefined) {
    await page.locator('#contractPeriod').fill(values.contractPeriod)
  }

  const responsePromise = page.waitForResponse(
    (candidate) =>
      candidate.url().includes('/api/job-postings') && candidate.request().method() === 'POST',
    { timeout: 60_000 }
  )
  await page.getByRole('button', { name: actionName }).click()
  const response = await responsePromise
  expect(response.status()).toBe(201)

  const body = (await response.json()) as { jobPosting: { id: string } }
  expect(body.jobPosting.id).toMatch(/^jpst_[A-Za-z0-9]{22}$/)
  return body.jobPosting.id
}

test.describe('job posting CRUD flow', () => {
  test('company admin saves a job posting draft and sees it in the list', async ({ page, db }) => {
    test.setTimeout(90_000)
    const admin = createAdminClient()
    const company = await db.createTestCompany({
      name: 'E2E 求人下書き企業',
      status: 'active'
    })
    const user = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 求人下書き管理者'
    })
    const title = `E2E 求人下書き ${Date.now()}`

    await loginAsDatabaseUser(page, user)
    await visit(page, '/job-postings/new')

    const jobPostingId = await createJobPostingThroughForm(page, '下書き保存', { title })

    await expect
      .poll(async () => {
        const { data } = await admin
          .from('job_postings')
          .select('status')
          .eq('id', jobPostingId)
          .maybeSingle()
        return data?.status ?? null
      })
      .toBe('draft')

    await expect(page).toHaveURL(new RegExp(`/job-postings/${jobPostingId}$`))
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.getByText('下書き', { exact: true })).toBeVisible()

    await visit(page, '/job-postings')
    await expect(page.getByRole('heading', { name: '求人管理' })).toBeVisible()
    await expect(page.getByText(title)).toBeVisible()
  })

  test('company admin submits a job posting for review', async ({ page, db }) => {
    test.setTimeout(90_000)
    const admin = createAdminClient()
    const company = await db.createTestCompany({
      name: 'E2E 求人審査提出企業',
      status: 'active'
    })
    const user = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 求人審査提出管理者'
    })
    const title = `E2E 求人審査提出 ${Date.now()}`

    await loginAsDatabaseUser(page, user)
    await visit(page, '/job-postings/new')

    const jobPostingId = await createJobPostingThroughForm(page, '審査に提出', {
      title,
      description: 'E2E の求人審査提出を確認するテストです',
      state: '東京都',
      city: '新宿区西新宿1-1-1',
      salary: '月給 320,000円〜420,000円',
      jobType: 'full_time',
      benefits: '社会保険完備、交通費支給',
      insurance: '雇用保険、労災保険、健康保険、厚生年金',
      preventSmoke: '屋内原則禁煙（喫煙室あり）',
      workingHours: '8:00〜17:00（休憩1時間）',
      holiday: '日曜日、祝日、GW、年末年始',
      contractPeriod: '期間の定めなし'
    })

    await expect
      .poll(async () => {
        const { data } = await admin
          .from('job_postings')
          .select('status')
          .eq('id', jobPostingId)
          .maybeSingle()
        return data?.status ?? null
      })
      .toBe('under_review')

    await expect(page).toHaveURL(new RegExp(`/job-postings/${jobPostingId}$`))
    await expect(page.getByRole('heading', { name: title })).toBeVisible()
    await expect(page.getByText('審査中', { exact: true })).toBeVisible()
    await expect(
      page.getByText('運営による審査中です。承認後に公開されます。')
    ).toBeVisible()
  })
})

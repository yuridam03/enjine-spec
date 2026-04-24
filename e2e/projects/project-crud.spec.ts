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

async function createProjectThroughForm(
  page: Page,
  actionName: '下書き保存' | '審査に提出',
  values: {
    title: string
    description?: string
    requiredJobCategories?: string
    requiredHeadcount?: string
    location?: string
    startDate?: string
    endDate?: string
    compensation?: string
  }
): Promise<string> {
  const titleField = page.locator('#title')
  const hydrationProbeValue = '__e2e_project_form_ready__'
  const descriptionField = page.locator('#description')

  await page.waitForLoadState('load')
  await expect(page.getByRole('heading', { name: '案件投稿' })).toBeVisible()
  await expect(titleField).toHaveValue('')
  await titleField.fill(hydrationProbeValue)
  await expect(titleField).toHaveValue(hydrationProbeValue)
  await page.waitForTimeout(250)
  await expect(titleField).toHaveValue(hydrationProbeValue)
  await titleField.fill('')
  await expect(titleField).toHaveValue('')

  if (values.description !== undefined) {
    await descriptionField.fill(values.description)
  }
  if (values.requiredJobCategories !== undefined) {
    await page.locator('#requiredJobCategories').fill(values.requiredJobCategories)
  }
  if (values.requiredHeadcount !== undefined) {
    await page.locator('#requiredHeadcount').fill(values.requiredHeadcount)
  }
  if (values.location !== undefined) {
    await page.locator('#location').fill(values.location)
  }
  if (values.startDate !== undefined) {
    await page.locator('#startDate').fill(values.startDate)
  }
  if (values.endDate !== undefined) {
    await page.locator('#endDate').fill(values.endDate)
  }
  if (values.compensation !== undefined) {
    await page.locator('#compensation').fill(values.compensation)
  }

  await expect(titleField).toBeVisible()
  await titleField.fill(values.title)
  await expect(titleField).toHaveValue(values.title)
  if (values.description !== undefined) {
    await descriptionField.fill(values.description)
    await expect(descriptionField).toHaveValue(values.description)
  }

  const responsePromise = page.waitForResponse(
    (candidate) =>
      candidate.url().includes('/api/projects') && candidate.request().method() === 'POST',
    { timeout: 60_000 }
  )
  await page.getByRole('button', { name: actionName }).click()
  const response = await responsePromise
  expect(response.status()).toBe(201)

  const body = (await response.json()) as { project: { id: string } }
  expect(body.project.id).toMatch(/^prj_[A-Za-z0-9]{22}$/)
  return body.project.id
}

test.describe('project CRUD flow', () => {
  test('company admin saves a project draft and sees it in the draft list', async ({
    page,
    db
  }) => {
    test.setTimeout(90_000)
    const admin = createAdminClient()
    const company = await db.createTestCompany({
      name: 'E2E 下書き企業',
      status: 'active'
    })
    const user = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 下書き管理者'
    })
    const title = `E2E 下書き案件 ${Date.now()}`

    await loginAsDatabaseUser(page, user)
    await visit(page, '/projects/new')

    const projectId = await createProjectThroughForm(page, '下書き保存', { title })

    await expect
      .poll(async () => {
        const { data } = await admin
          .from('projects')
          .select('status')
          .eq('id', projectId)
          .maybeSingle()
        return data?.status ?? null
      })
      .toBe('draft')

    await visit(page, `/projects/${projectId}`)
    await expect(page).toHaveURL(new RegExp(`/projects/${projectId}$`))
    await expect(page.getByText(title)).toBeVisible()
    await expect(page.getByText('下書き', { exact: true })).toBeVisible()

    await visit(page, '/projects')
    await page.getByRole('button', { name: /下書き/ }).click()
    await expect(page.getByText(title)).toBeVisible()
  })

  test('company admin submits a project for review', async ({ page, db }) => {
    test.setTimeout(90_000)
    const admin = createAdminClient()
    const company = await db.createTestCompany({
      name: 'E2E 審査提出企業',
      status: 'active'
    })
    const user = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 審査提出管理者'
    })
    const title = `E2E 審査提出案件 ${Date.now()}`

    await loginAsDatabaseUser(page, user)
    await visit(page, '/projects/new')

    const projectId = await createProjectThroughForm(page, '審査に提出', {
      title,
      description: 'E2E の審査提出テスト用案件です',
      requiredJobCategories: '配管工',
      requiredHeadcount: '3',
      location: '福岡県福岡市中央区1-2-3',
      startDate: '2026-05-10',
      endDate: '2026-06-20',
      compensation: '日当22,000円'
    })

    await expect
      .poll(async () => {
        const { data } = await admin
          .from('projects')
          .select('status')
          .eq('id', projectId)
          .maybeSingle()
        return data?.status ?? null
      })
      .toBe('under_review')

    await visit(page, `/projects/${projectId}`)
    await expect(page).toHaveURL(new RegExp(`/projects/${projectId}$`))
    await expect(page.getByText('審査中', { exact: true })).toBeVisible()
    await expect(page.getByText('現在審査中です。運営による確認後、公開または差し戻しされます。')).toBeVisible()
  })

  test('provisional company user cannot open the project creation page', async ({ page, db }) => {
    test.setTimeout(90_000)
    const company = await db.createTestCompany({
      name: 'E2E 仮登録企業',
      status: 'provisional'
    })
    const user = await db.createTestUser({
      company_id: company.id,
      role: 'admin',
      display_name: 'E2E 仮登録管理者'
    })

    await loginAsDatabaseUser(page, user)
    await visit(page, '/projects/new')

    await expect(page).toHaveURL(/\/projects$/)
    await expect(page.getByText('本登録後に案件を投稿できます')).toBeVisible()
  })
})

import { expect } from '@playwright/test'
import { createAdminClient } from '../src/lib/supabase/admin'
import { loginAsNoCompanyUser, loginAsUnverifiedUser } from './helpers/auth'
import { test } from './fixtures'

test('homepage should load', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '今すぐ始めよう' })).toBeVisible()
})

test('authenticatedPage should load the seeded company profile', async ({ authenticatedPage }) => {
  await authenticatedPage.goto('/company')
  await expect(authenticatedPage.getByText('山田建設株式会社')).toBeVisible()
})

test('secondCompanyPage should isolate the user context', async ({ secondCompanyPage }) => {
  await secondCompanyPage.goto('/company')
  await expect(secondCompanyPage.getByText('鈴木電気工事有限会社')).toBeVisible()
})

test('loginAsUnverifiedUser should redirect protected routes to registration', async ({ page }) => {
  await loginAsUnverifiedUser(page)
  await page.goto('/company')
  await expect(page).toHaveURL(/\/auth\/register$/)
})

test('loginAsNoCompanyUser should redirect company routes to registration', async ({ page }) => {
  await loginAsNoCompanyUser(page)
  await page.goto('/company')
  await expect(page).toHaveURL(/\/auth\/register$/)
})

test('adminPage should load the admin dashboard', async ({ adminPage }) => {
  await adminPage.goto('/admin')
  await expect(
    adminPage.getByRole('main').getByRole('heading', {
      level: 1,
      name: 'ダッシュボード'
    })
  ).toBeVisible()
})

test('db fixture should create and cleanup test records', async ({ db }) => {
  const admin = createAdminClient()

  const ownerCompany = await db.createTestCompany({
    name: 'E2E Test Owner Company'
  })
  const ownerUser = await db.createTestUser({
    company_id: ownerCompany.id,
    role: 'admin'
  })
  const applicantCompany = await db.createTestCompany({
    name: 'E2E Test Applicant Company'
  })
  const applicantUser = await db.createTestUser({
    company_id: applicantCompany.id,
    role: 'member'
  })
  const project = await db.createTestProject({
    company_id: ownerCompany.id,
    created_by_user_id: ownerUser.id
  })
  const application = await db.createTestApplication({
    applicant_company_id: applicantCompany.id,
    project_id: project.id,
    assigned_user_ids: [applicantUser.id]
  })

  const { data: insertedApplication } = await admin
    .from('applications')
    .select('id')
    .eq('id', application.id)
    .maybeSingle()

  expect(insertedApplication?.id).toBe(application.id)

  await db.cleanup()

  const [
    { data: removedApplication },
    { data: removedProject },
    { data: removedOwnerUser },
    { data: removedApplicantCompany }
  ] = await Promise.all([
    admin.from('applications').select('id').eq('id', application.id).maybeSingle(),
    admin.from('projects').select('id').eq('id', project.id).maybeSingle(),
    admin.from('users').select('id').eq('id', ownerUser.id).maybeSingle(),
    admin.from('companies').select('id').eq('id', applicantCompany.id).maybeSingle()
  ])

  expect(removedApplication).toBeNull()
  expect(removedProject).toBeNull()
  expect(removedOwnerUser).toBeNull()
  expect(removedApplicantCompany).toBeNull()
})

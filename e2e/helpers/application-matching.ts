import type { Page } from '@playwright/test'
import { createAdminClient } from '../../src/lib/supabase/admin'
import type { Database } from '../../src/types/database'
import { loginAsUser } from './auth'
import type { DatabaseHelper } from './db'

type CompanyRow = Database['public']['Tables']['companies']['Row']
type UserRow = Database['public']['Tables']['users']['Row']
type ProjectRow = Database['public']['Tables']['projects']['Row']
type ApplicationRow = Database['public']['Tables']['applications']['Row']
type UserSessionRole = 'admin' | 'member'

export interface ApplicationSetupFixture {
  postingCompany: CompanyRow
  postingAdmin: UserRow
  applicantCompany: CompanyRow
  applicantAdmin: UserRow
  applicantAssignee: UserRow
  project: ProjectRow
}

export interface ApplicationFixture extends ApplicationSetupFixture {
  application: ApplicationRow
}

export interface MatchedApplicationFixture extends ApplicationFixture {
  chatRoomId: string
}

function toUserSessionRole(role: UserRow['role']): UserSessionRole {
  if (role === 'admin' || role === 'member') {
    return role
  }

  throw new Error(`Unsupported E2E user role: ${role}`)
}

export async function loginAsDatabaseUser(page: Page, user: UserRow): Promise<void> {
  await loginAsUser(page, {
    user_id: user.id,
    company_id: user.company_id,
    line_user_id: user.line_user_id,
    role: toUserSessionRole(user.role),
    phone_verified: user.phone_verified,
    phone_verified_at: user.phone_verified_at ? Date.parse(user.phone_verified_at) : null
  })
}

export async function postJsonInPage<T>(
  page: Page,
  url: string,
  body: unknown
): Promise<{ status: number; data: T | null }> {
  const baseUrl = process.env.E2E_BASE_URL ?? 'http://localhost:3000'
  const targetUrl = new URL(url, baseUrl).toString()
  if (!page.url().startsWith(baseUrl)) {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
  }

  return page.evaluate(async ({ targetUrl, requestBody }) => {
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(requestBody)
    })

    try {
      const data = (await response.json()) as T
      return { status: response.status, data }
    } catch {
      return { status: response.status, data: null }
    }
  }, { targetUrl, requestBody: body })
}

export async function createApplicationFixture(
  db: DatabaseHelper,
  namePrefix: string
): Promise<ApplicationSetupFixture> {
  const postingCompany = await db.createTestCompany({
    name: `${namePrefix} 発注企業`,
    contact_info: '03-5000-0001',
    status: 'active'
  })
  const postingAdmin = await db.createTestUser({
    company_id: postingCompany.id,
    display_name: `${namePrefix} 発注管理者`,
    role: 'admin'
  })

  const applicantCompany = await db.createTestCompany({
    name: `${namePrefix} 応募企業`,
    contact_info: '06-6000-0002',
    status: 'active'
  })
  const applicantAdmin = await db.createTestUser({
    company_id: applicantCompany.id,
    display_name: `${namePrefix} 応募管理者`,
    role: 'admin'
  })
  const applicantAssignee = await db.createTestUser({
    company_id: applicantCompany.id,
    display_name: `${namePrefix} 応募担当`,
    job_category: '配管工',
    qualifications: ['1級配管技能士'],
    role: 'member'
  })

  const project = await db.createTestProject({
    company_id: postingCompany.id,
    compensation: '日当28,000円',
    created_by_user_id: postingAdmin.id,
    description: `${namePrefix} の応募導線を確認する案件です`,
    location: '東京都千代田区1-2-3',
    required_headcount: 2,
    required_job_categories: ['配管工'],
    status: 'published',
    title: `${namePrefix} 公開案件`
  })

  return {
    postingCompany,
    postingAdmin,
    applicantCompany,
    applicantAdmin,
    applicantAssignee,
    project
  }
}

export async function createPendingApplicationFixture(
  db: DatabaseHelper,
  namePrefix: string
): Promise<ApplicationFixture> {
  const fixture = await createApplicationFixture(db, namePrefix)
  const application = await db.createTestApplication({
    applicant_company_id: fixture.applicantCompany.id,
    assigned_user_ids: [fixture.applicantAssignee.id],
    project_id: fixture.project.id,
    status: 'pending'
  })

  return {
    ...fixture,
    application
  }
}

export async function approveApplicationViaRpc(
  applicationId: string,
  approverCompanyId: string
): Promise<string> {
  const admin = createAdminClient()
  const { data, error } = await (admin.rpc as CallableFunction)('approve_application', {
    p_application_id: applicationId,
    p_approver_company_id: approverCompanyId
  }) as {
    data: { chat_room_id: string } | null
    error: { message?: string } | null
  }

  if (error || !data?.chat_room_id) {
    throw new Error(`Failed to approve application in test setup: ${error?.message ?? 'unknown'}`)
  }

  return data.chat_room_id
}

export async function createMatchedApplicationFixture(
  db: DatabaseHelper,
  namePrefix: string
): Promise<MatchedApplicationFixture> {
  const fixture = await createPendingApplicationFixture(db, namePrefix)
  const chatRoomId = await approveApplicationViaRpc(
    fixture.application.id,
    fixture.postingCompany.id
  )

  return {
    ...fixture,
    chatRoomId
  }
}

export async function countNotifications(
  userId: string,
  type: string,
  referenceId: string
): Promise<number> {
  const admin = createAdminClient()
  const { count, error } = await admin
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('reference_id', referenceId)
    .eq('type', type)
    .eq('user_id', userId)

  if (error) {
    throw new Error(`Failed to count notifications: ${error.message}`)
  }

  return count ?? 0
}

export async function getApplicationStatus(applicationId: string): Promise<string | null> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('applications')
    .select('status')
    .eq('id', applicationId)
    .maybeSingle()

  if (error) {
    throw new Error(`Failed to fetch application status: ${error.message}`)
  }

  return data?.status ?? null
}

export async function getChatRoomIdForProject(projectId: string): Promise<string | null> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('chat_rooms')
    .select('id')
    .eq('project_id', projectId)
    .maybeSingle()

  if (error) {
    throw new Error(`Failed to fetch chat room: ${error.message}`)
  }

  return data?.id ?? null
}

export async function getLatestMessageReadByUserIds(chatRoomId: string): Promise<string[]> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('messages')
    .select('read_by_user_ids')
    .eq('chat_room_id', chatRoomId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    throw new Error(`Failed to fetch latest message read state: ${error.message}`)
  }

  return data?.read_by_user_ids ?? []
}

export async function getReviewByProject(
  projectId: string,
  reviewerCompanyId: string
): Promise<{ rating: number; comment: string | null } | null> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('reviews')
    .select('rating, comment')
    .eq('project_id', projectId)
    .eq('reviewer_company_id', reviewerCompanyId)
    .maybeSingle()

  if (error) {
    throw new Error(`Failed to fetch review: ${error.message}`)
  }

  return data
}

export async function getCompanyAverageRating(companyId: string): Promise<number | null> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('companies')
    .select('average_rating')
    .eq('id', companyId)
    .maybeSingle()

  if (error) {
    throw new Error(`Failed to fetch company average rating: ${error.message}`)
  }

  return data?.average_rating ?? null
}

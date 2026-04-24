import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { randomInt } from 'node:crypto'
import { nanoid } from 'nanoid'
import { generatePrefixedId, ID_PREFIXES } from '../../src/lib/id'
import { createAdminClient } from '../../src/lib/supabase/admin'
import type { Database } from '../../src/types/database'
import { loadE2EEnv } from '../env'

loadE2EEnv()

type CompanyRow = Database['public']['Tables']['companies']['Row']
type CompanyInsert = Database['public']['Tables']['companies']['Insert']
type UserRow = Database['public']['Tables']['users']['Row']
type UserInsert = Database['public']['Tables']['users']['Insert']
type ProjectRow = Database['public']['Tables']['projects']['Row']
type ProjectInsert = Database['public']['Tables']['projects']['Insert']
type ApplicationRow = Database['public']['Tables']['applications']['Row']
type ApplicationInsert = Database['public']['Tables']['applications']['Insert']

type RegistryEntry =
  | { kind: 'company'; id: string }
  | { kind: 'user'; id: string; phoneNumber: string | null }
  | { kind: 'project'; id: string }
  | { kind: 'application'; id: string }

type QueryError = { message: string }
type SelectResponse<Row> = { data: Row[] | null; error: QueryError | null }
type DeleteResponse = { error: QueryError | null }

interface QueryClient {
  from(table: string): {
    select(columns: string): {
      in(column: string, values: string[]): Promise<SelectResponse<Record<string, string | null>>>
    }
    delete(): {
      in(column: string, values: string[]): Promise<DeleteResponse>
    }
  }
}

interface TrackedTestData {
  companyIds: Set<string>
  userIds: Set<string>
  phoneNumbers: Set<string>
  projectIds: Set<string>
  applicationIds: Set<string>
}

const REGISTRY_PATH = path.join(process.cwd(), '.tmp', 'e2e-created-records.jsonl')

function createTrackedTestData(): TrackedTestData {
  return {
    companyIds: new Set<string>(),
    userIds: new Set<string>(),
    phoneNumbers: new Set<string>(),
    projectIds: new Set<string>(),
    applicationIds: new Set<string>()
  }
}

function ensureRegistryDirectory() {
  mkdirSync(path.dirname(REGISTRY_PATH), { recursive: true })
}

function registerCreatedRecord(entry: RegistryEntry) {
  ensureRegistryDirectory()
  appendFileSync(REGISTRY_PATH, `${JSON.stringify(entry)}\n`)
}

function readRegistryEntries(): RegistryEntry[] {
  if (!existsSync(REGISTRY_PATH)) {
    return []
  }

  return readFileSync(REGISTRY_PATH, 'utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as RegistryEntry)
}

function accumulateTrackedTestData(entries: RegistryEntry[]): TrackedTestData {
  const tracked = createTrackedTestData()

  for (const entry of entries) {
    if (entry.kind === 'company') {
      tracked.companyIds.add(entry.id)
      continue
    }
    if (entry.kind === 'user') {
      tracked.userIds.add(entry.id)
      if (entry.phoneNumber) {
        tracked.phoneNumbers.add(entry.phoneNumber)
      }
      continue
    }
    if (entry.kind === 'project') {
      tracked.projectIds.add(entry.id)
      continue
    }
    tracked.applicationIds.add(entry.id)
  }

  return tracked
}

function unique(values: Iterable<string>): string[] {
  return [...new Set(values)].filter((value) => value.length > 0)
}

function buildPhoneNumber(): string {
  return `090-9999-${String(randomInt(0, 10_000)).padStart(4, '0')}`
}

function buildLineUserId(): string {
  return `U_test_${nanoid(8)}`
}

function buildReferralCode(): string {
  return `E2E${nanoid(8).toUpperCase()}`
}

export function resetTestDataRegistry(): void {
  ensureRegistryDirectory()
  writeFileSync(REGISTRY_PATH, '')
}

async function selectRelatedIds(
  client: QueryClient,
  table: string,
  column: string,
  values: string[]
): Promise<string[]> {
  if (values.length === 0) {
    return []
  }

  const { data, error } = (await client
    .from(table)
    .select('id')
    .in(column, values)) as SelectResponse<{ id: string | null }>
  if (error) {
    throw new Error(`Failed to query ${table}.${column}: ${error.message}`)
  }

  return (data ?? [])
    .map((row: { id: string | null }) => row.id)
    .filter((id: string | null): id is string => Boolean(id))
}

async function selectUserPhoneNumbers(client: QueryClient, userIds: string[]): Promise<string[]> {
  if (userIds.length === 0) {
    return []
  }

  const { data, error } = (await client
    .from('users')
    .select('phone_number')
    .in('id', userIds)) as SelectResponse<{ phone_number: string | null }>

  if (error) {
    throw new Error(`Failed to query users.phone_number: ${error.message}`)
  }

  return (data ?? [])
    .map((row: { phone_number: string | null }) => row.phone_number)
    .filter((phoneNumber: string | null): phoneNumber is string => Boolean(phoneNumber))
}

async function deleteWhereIn(
  client: QueryClient,
  table: string,
  column: string,
  values: string[]
): Promise<void> {
  if (values.length === 0) {
    return
  }

  const { error } = (await client.from(table).delete().in(column, values)) as DeleteResponse
  if (error) {
    throw new Error(`Failed to delete from ${table}.${column}: ${error.message}`)
  }
}

async function cleanupTrackedTestData(tracked: TrackedTestData): Promise<void> {
  const client = createAdminClient() as unknown as QueryClient
  const companyIds = unique(tracked.companyIds)
  const userIds = unique(tracked.userIds)
  const directProjectIds = unique(tracked.projectIds)
  const directApplicationIds = unique(tracked.applicationIds)
  const phoneNumbers = unique(
    tracked.phoneNumbers.size > 0
      ? tracked.phoneNumbers
      : await selectUserPhoneNumbers(client, userIds)
  )

  const relatedProjectIds = unique([
    ...directProjectIds,
    ...(await selectRelatedIds(client, 'projects', 'company_id', companyIds)),
    ...(await selectRelatedIds(client, 'projects', 'created_by_user_id', userIds))
  ])

  const relatedChatRoomIds = unique(
    await selectRelatedIds(client, 'chat_rooms', 'project_id', relatedProjectIds)
  )

  await deleteWhereIn(client, 'messages', 'chat_room_id', relatedChatRoomIds)
  await deleteWhereIn(client, 'messages', 'sender_user_id', userIds)
  await deleteWhereIn(client, 'chat_room_participants', 'chat_room_id', relatedChatRoomIds)
  await deleteWhereIn(client, 'chat_room_participants', 'user_id', userIds)
  await deleteWhereIn(client, 'chat_rooms', 'id', relatedChatRoomIds)
  await deleteWhereIn(client, 'reviews', 'project_id', relatedProjectIds)
  await deleteWhereIn(client, 'reviews', 'reviewer_company_id', companyIds)
  await deleteWhereIn(client, 'reviews', 'target_company_id', companyIds)
  await deleteWhereIn(client, 'applications', 'id', directApplicationIds)
  await deleteWhereIn(client, 'applications', 'project_id', relatedProjectIds)
  await deleteWhereIn(client, 'applications', 'applicant_company_id', companyIds)
  await deleteWhereIn(client, 'notifications', 'user_id', userIds)
  await deleteWhereIn(client, 'sms_verification_codes', 'phone_number', phoneNumbers)
  await deleteWhereIn(client, 'job_postings', 'company_id', companyIds)
  await deleteWhereIn(client, 'projects', 'id', directProjectIds)
  await deleteWhereIn(client, 'projects', 'company_id', companyIds)
  await deleteWhereIn(client, 'projects', 'created_by_user_id', userIds)
  await deleteWhereIn(client, 'construction_records', 'user_id', userIds)
  await deleteWhereIn(client, 'user_availability', 'user_id', userIds)
  await deleteWhereIn(client, 'referrals', 'referrer_company_id', companyIds)
  await deleteWhereIn(client, 'referrals', 'referred_company_id', companyIds)
  await deleteWhereIn(client, 'anti_social_checks', 'company_id', companyIds)
  await deleteWhereIn(client, 'users', 'id', userIds)
  await deleteWhereIn(client, 'companies', 'id', companyIds)
}

export async function cleanupRegisteredTestData(): Promise<void> {
  const entries = readRegistryEntries()
  if (entries.length === 0) {
    return
  }

  await cleanupTrackedTestData(accumulateTrackedTestData(entries))
}

export function clearTestDataRegistry(): void {
  if (existsSync(REGISTRY_PATH)) {
    rmSync(REGISTRY_PATH, { force: true })
  }
}

export class DatabaseHelper {
  private readonly client = createAdminClient()
  private readonly tracked = createTrackedTestData()

  async getUserById(userId: string): Promise<UserRow | null> {
    const { data, error } = await this.client
      .from('users')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      throw new Error(`Failed to fetch user ${userId}: ${error.message}`)
    }

    return data
  }

  async getLatestSmsVerificationCode(phoneNumber: string): Promise<string | null> {
    const { data, error } = await this.client
      .from('sms_verification_codes')
      .select('code')
      .eq('phone_number', phoneNumber)
      .eq('verified', false)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) {
      throw new Error(
        `Failed to fetch latest SMS verification code for ${phoneNumber}: ${error.message}`
      )
    }

    return data?.code ?? null
  }

  async createTestCompany(overrides: Partial<CompanyInsert> = {}): Promise<CompanyRow> {
    const company: CompanyInsert = {
      id: generatePrefixedId(ID_PREFIXES.company),
      name: `E2E Test Company ${nanoid(6)}`,
      address: '東京都テスト区1-2-3',
      contact_info: '03-9999-0000',
      status: 'active',
      receiving_interest: 'if_timing',
      referral_code: buildReferralCode(),
      ...overrides
    }

    const { data, error } = await this.client.from('companies').insert(company).select('*').single()

    if (error || !data) {
      throw new Error(`Failed to create test company: ${error?.message ?? 'unknown error'}`)
    }

    this.tracked.companyIds.add(data.id)
    registerCreatedRecord({ kind: 'company', id: data.id })

    return data
  }

  async createTestUser(overrides: Partial<UserInsert> = {}): Promise<UserRow> {
    const hasPhoneNumberOverride = Object.prototype.hasOwnProperty.call(overrides, 'phone_number')
    const hasPhoneVerifiedOverride = Object.prototype.hasOwnProperty.call(overrides, 'phone_verified')
    const hasPhoneVerifiedAtOverride = Object.prototype.hasOwnProperty.call(
      overrides,
      'phone_verified_at'
    )
    const phoneNumber = hasPhoneNumberOverride ? (overrides.phone_number ?? null) : buildPhoneNumber()
    const phoneVerified = hasPhoneVerifiedOverride ? Boolean(overrides.phone_verified) : true
    const user: UserInsert = {
      id: generatePrefixedId(ID_PREFIXES.user),
      company_id: overrides.company_id ?? null,
      line_user_id: overrides.line_user_id ?? buildLineUserId(),
      display_name: overrides.display_name ?? `E2E Test User ${nanoid(4)}`,
      phone_number: phoneNumber,
      phone_verified: phoneVerified,
      phone_verified_at: hasPhoneVerifiedAtOverride
        ? (overrides.phone_verified_at ?? null)
        : phoneVerified
          ? new Date().toISOString()
          : null,
      role: overrides.role ?? 'member',
      ...overrides
    }

    const { data, error } = await this.client.from('users').insert(user).select('*').single()

    if (error || !data) {
      throw new Error(`Failed to create test user: ${error?.message ?? 'unknown error'}`)
    }

    this.tracked.userIds.add(data.id)
    if (data.phone_number) {
      this.tracked.phoneNumbers.add(data.phone_number)
    }
    registerCreatedRecord({
      kind: 'user',
      id: data.id,
      phoneNumber: data.phone_number
    })

    return data
  }

  async createTestProject(overrides: Partial<ProjectInsert> = {}): Promise<ProjectRow> {
    const today = new Date()
    const startDate =
      overrides.start_date ??
      new Date(today.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const endDate =
      overrides.end_date ??
      new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

    const project: ProjectInsert = {
      id: generatePrefixedId(ID_PREFIXES.project),
      company_id: overrides.company_id ?? '',
      created_by_user_id: overrides.created_by_user_id ?? '',
      title: overrides.title ?? `E2E Test Project ${nanoid(6)}`,
      description: overrides.description ?? 'E2E test project description',
      required_job_categories: overrides.required_job_categories ?? ['大工'],
      required_headcount: overrides.required_headcount ?? 1,
      location: overrides.location ?? '東京都テスト区4-5-6',
      start_date: startDate,
      end_date: endDate,
      compensation: overrides.compensation ?? '日当25,000円',
      required_qualifications: overrides.required_qualifications ?? [],
      status: overrides.status ?? 'published',
      ...overrides
    }

    const { data, error } = await this.client.from('projects').insert(project).select('*').single()

    if (error || !data) {
      throw new Error(`Failed to create test project: ${error?.message ?? 'unknown error'}`)
    }

    this.tracked.projectIds.add(data.id)
    registerCreatedRecord({ kind: 'project', id: data.id })

    return data
  }

  async createTestApplication(overrides: Partial<ApplicationInsert> = {}): Promise<ApplicationRow> {
    const application: ApplicationInsert = {
      id: generatePrefixedId(ID_PREFIXES.application),
      applicant_company_id: overrides.applicant_company_id ?? '',
      project_id: overrides.project_id ?? '',
      assigned_user_ids: overrides.assigned_user_ids ?? [],
      status: overrides.status ?? 'pending',
      ...overrides
    }

    const { data, error } = await this.client
      .from('applications')
      .insert(application)
      .select('*')
      .single()

    if (error || !data) {
      throw new Error(`Failed to create test application: ${error?.message ?? 'unknown error'}`)
    }

    this.tracked.applicationIds.add(data.id)
    registerCreatedRecord({ kind: 'application', id: data.id })

    return data
  }

  async cleanup(): Promise<void> {
    await cleanupTrackedTestData(this.tracked)
    this.tracked.companyIds.clear()
    this.tracked.userIds.clear()
    this.tracked.phoneNumbers.clear()
    this.tracked.projectIds.clear()
    this.tracked.applicationIds.clear()
  }
}

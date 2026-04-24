import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit, checkRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import {
  generateJobPostingDescriptionDraft,
  isJobPostingAiDraftConfigured,
  type JobPostingDescriptionDraftInput,
} from '@/lib/ai/job-posting-description-draft'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

type DraftRequestBody = Partial<
  Pick<
    JobPostingDescriptionDraftInput,
    | 'title'
    | 'jobType'
    | 'salaryType'
    | 'salaryMinAmount'
    | 'salaryMaxAmount'
    | 'state'
    | 'city'
    | 'station'
    | 'benefits'
    | 'workingHours'
    | 'holiday'
    | 'requirements'
    | 'businessContents'
    | 'jobInformation'
  >
>

function readOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined
  }

  const normalized = value.trim()
  return normalized || undefined
}

function readOptionalNumber(value: unknown): number | null | undefined {
  if (value == null || value === '') {
    return undefined
  }

  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return null
  }

  return value
}

function buildDraftInput(body: DraftRequestBody, companyName: string): JobPostingDescriptionDraftInput | null {
  const title = readOptionalString(body.title)
  if (!title) {
    return null
  }

  const salaryMinAmount = readOptionalNumber(body.salaryMinAmount)
  const salaryMaxAmount = readOptionalNumber(body.salaryMaxAmount)

  if (salaryMinAmount === null || salaryMaxAmount === null) {
    return null
  }

  return {
    companyName,
    title,
    jobType: readOptionalString(body.jobType),
    salaryType: readOptionalString(body.salaryType) ?? null,
    salaryMinAmount,
    salaryMaxAmount,
    state: readOptionalString(body.state),
    city: readOptionalString(body.city),
    station: readOptionalString(body.station),
    benefits: readOptionalString(body.benefits),
    workingHours: readOptionalString(body.workingHours),
    holiday: readOptionalString(body.holiday),
    requirements: readOptionalString(body.requirements),
    businessContents: readOptionalString(body.businessContents),
    jobInformation: readOptionalString(body.jobInformation),
  }
}

export async function POST(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }

  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }
  if (!isJobPostingAiDraftConfigured()) {
    return NextResponse.json({ error: 'AI下書き生成は現在利用できません' }, { status: 503 })
  }

  let body: DraftRequestBody
  try {
    body = (await request.json()) as DraftRequestBody
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('name, status')
    .eq('id', user.company_id)
    .single()

  if (companyError || !company) {
    console.error('Job posting AI draft company lookup failed:', companyError)
    return NextResponse.json({ error: 'Failed to verify company status' }, { status: 500 })
  }
  if (company.status !== 'active') {
    return NextResponse.json({ error: '本登録企業のみAI下書きを利用できます' }, { status: 403 })
  }

  if (!checkRateLimit(`job-posting-ai-draft:${user.company_id}`, 20, 24 * 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'AI下書き生成は1日20回までです。しばらく待ってから再度お試しください' },
      { status: 429 },
    )
  }

  const input = buildDraftInput(body, company.name ?? '')
  if (!input) {
    return NextResponse.json({ error: '募集職種と入力内容を確認してください' }, { status: 400 })
  }

  try {
    const description = await generateJobPostingDescriptionDraft(input)
    return NextResponse.json({ description })
  } catch (error) {
    console.error('Job posting AI draft failed:', error)
    return NextResponse.json({ error: 'AI下書きの生成に失敗しました' }, { status: 502 })
  }
}

import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit, checkRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import {
  generateJobPostingTitleDraft,
  isJobPostingTitleDraftConfigured,
  type JobPostingTitleDraftInput,
} from '@/lib/ai/job-posting-title-draft'
import { createAdminClient } from '@/lib/supabase/admin'

export const runtime = 'nodejs'

type DraftRequestBody = Partial<
  Pick<JobPostingTitleDraftInput, 'jobType' | 'businessContents' | 'jobInformation' | 'description'>
>

function readOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined
  }

  const normalized = value.trim()
  return normalized || undefined
}

function buildDraftInput(body: DraftRequestBody, companyName: string): JobPostingTitleDraftInput | null {
  const jobType = readOptionalString(body.jobType)
  const businessContents = readOptionalString(body.businessContents)
  const jobInformation = readOptionalString(body.jobInformation)
  const description = readOptionalString(body.description)

  if (!jobType && !businessContents && !jobInformation && !description) {
    return null
  }

  return {
    companyName,
    jobType,
    businessContents,
    jobInformation,
    description,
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
  if (!isJobPostingTitleDraftConfigured()) {
    return NextResponse.json({ error: 'AIタイトル生成は現在利用できません' }, { status: 503 })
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
    console.error('Job posting AI title company lookup failed:', companyError)
    return NextResponse.json({ error: 'Failed to verify company status' }, { status: 500 })
  }
  if (company.status !== 'active') {
    return NextResponse.json({ error: '本登録企業のみAIタイトル生成を利用できます' }, { status: 403 })
  }

  if (!checkRateLimit(`job-posting-ai-title:${user.company_id}`, 20, 24 * 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'AIタイトル生成は1日20回までです。しばらく待ってから再度お試しください' },
      { status: 429 },
    )
  }

  const input = buildDraftInput(body, company.name ?? '')
  if (!input) {
    return NextResponse.json(
      { error: '仕事内容・事業内容・職場情報のいずれかを入力してください' },
      { status: 400 },
    )
  }

  try {
    const title = await generateJobPostingTitleDraft(input)
    return NextResponse.json({ title })
  } catch (error) {
    console.error('Job posting AI title failed:', error)
    return NextResponse.json({ error: 'AIタイトル案の生成に失敗しました' }, { status: 502 })
  }
}

import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit, checkRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import {
  generateProjectDescriptionDraft,
  isAdminProjectAiDraftConfigured,
} from '@/lib/ai/admin-project-ai'

export const runtime = 'nodejs'

function readOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const n = value.trim()
  return n || undefined
}

export async function POST(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) return rateLimitResponse

  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!isAdminProjectAiDraftConfigured()) {
    return NextResponse.json({ error: 'AI案の生成は現在利用できません' }, { status: 503 })
  }

  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const companyName = readOptionalString(body.companyName)
  if (!companyName) {
    return NextResponse.json({ error: 'companyName is required' }, { status: 400 })
  }

  if (!checkRateLimit(`admin-project-ai-desc:${admin.admin_id}`, 20, 24 * 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'AI案の生成は1日20回までです。しばらく待ってから再度お試しください' },
      { status: 429 },
    )
  }

  const title = readOptionalString(body.title)
  const jobCats = readOptionalString(body.requiredJobCategories)
  if (!title && !jobCats && !readOptionalString(body.location) && !readOptionalString(body.compensation)) {
    return NextResponse.json(
      { error: '案件名・職種・所在地・報酬条件のいずれかを入力してから利用してください' },
      { status: 400 },
    )
  }

  const constructionNewOrPublicNotes = [
    readOptionalString(body.constructionScopeNewOrRenovation),
    readOptionalString(body.constructionScopePrivateOrPublic),
  ]
    .filter(Boolean)
    .join(' / ')

  try {
    const description = await generateProjectDescriptionDraft({
      companyName,
      title: readOptionalString(body.title),
      location: readOptionalString(body.location),
      requiredJobCategoriesText: readOptionalString(body.requiredJobCategories),
      buildingType: readOptionalString(body.buildingType),
      compensation: readOptionalString(body.compensation),
      startDate: readOptionalString(body.startDate),
      endDate: readOptionalString(body.endDate),
      recruitmentDeadline: readOptionalString(body.recruitmentDeadline),
      paymentSchedule: readOptionalString(body.paymentSchedule),
      requiredQualificationsText: readOptionalString(body.requiredQualifications),
      requiredExperienceYears: readOptionalString(body.requiredExperienceYears),
      constructionNewOrPublicNotes: constructionNewOrPublicNotes || undefined,
    })
    return NextResponse.json({ description })
  } catch (error) {
    console.error('Admin project AI description failed:', error)
    return NextResponse.json({ error: 'AI作業内容案の生成に失敗しました' }, { status: 502 })
  }
}

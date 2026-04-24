import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit, checkRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import {
  generateProjectTitleDraft,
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

  if (!checkRateLimit(`admin-project-ai-title:${admin.admin_id}`, 20, 24 * 60 * 60 * 1000)) {
    return NextResponse.json(
      { error: 'AI案の生成は1日20回までです。しばらく待ってから再度お試しください' },
      { status: 429 },
    )
  }

  try {
    const title = await generateProjectTitleDraft({
      companyName,
      location: readOptionalString(body.location),
      requiredJobCategoriesText: readOptionalString(body.requiredJobCategories),
      buildingType: readOptionalString(body.buildingType),
      compensation: readOptionalString(body.compensation),
      startDate: readOptionalString(body.startDate),
      endDate: readOptionalString(body.endDate),
    })
    return NextResponse.json({ title })
  } catch (error) {
    console.error('Admin project AI title failed:', error)
    return NextResponse.json({ error: 'AI案件名案の生成に失敗しました' }, { status: 502 })
  }
}

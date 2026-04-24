import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { logAdminProxyCreateAction, parseAdminProxyCreateStatus } from '@/lib/admin/proxy-create'
import { createAdminClient } from '@/lib/supabase/admin'
import { adminJobPostingDetailToResponse } from '@/lib/admin/job-postings/helpers'
import type { AdminJobPostingDetailRow, AdminJobPostingCompanyRow } from '@/lib/admin/job-postings/helpers'
import type { UpdateJobPostingInput } from '@/lib/job-postings/validation'
import { validateUpdateJobPostingInput } from '@/lib/job-postings/validation'
import {
  buildJobPostingUpdateData,
  getMergedJobPostingForReview,
  validateJobPostingForReviewTransition,
} from '@/lib/job-postings/review-transition'
import { jobPostingRowToResponse, type JobPostingRow } from '@/lib/job-postings/helpers'
import { adminRouteIdSchema } from '@/lib/validations/admin'
import { parseRouteParams } from '@/lib/validations/common'

const ADMIN_JOB_POSTING_RECOMMENDED_POINTS_MAX = 3
const ADMIN_JOB_POSTING_RECOMMENDED_POINT_MAX_LENGTH = 80
const ADMIN_JOB_POSTING_EDITABLE_METADATA_STATUSES = new Set(['draft', 'under_review', 'published'])

type AdminJobPostingMetadataUpdate = {
  isFeatured?: boolean
  recommendedPoints?: string[]
}

function parseAdminJobPostingMetadataUpdate(payload: Record<string, unknown>):
  | { kind: 'none' }
  | { kind: 'mixed' }
  | { kind: 'invalid'; error: string }
  | { kind: 'metadata-only'; data: AdminJobPostingMetadataUpdate } {
  const metadataKeys = ['isFeatured', 'recommendedPoints'] as const
  const hasMetadata = metadataKeys.some((key) => Object.prototype.hasOwnProperty.call(payload, key))

  if (!hasMetadata) {
    return { kind: 'none' }
  }

  const nonMetadataKeys = Object.keys(payload).filter(
    (key) => !metadataKeys.includes(key as (typeof metadataKeys)[number]),
  )
  if (nonMetadataKeys.length > 0) {
    return { kind: 'mixed' }
  }

  const data: AdminJobPostingMetadataUpdate = {}

  if (Object.prototype.hasOwnProperty.call(payload, 'isFeatured')) {
    if (typeof payload.isFeatured !== 'boolean') {
      return { kind: 'invalid', error: '注目求人フラグは true / false で指定してください' }
    }
    data.isFeatured = payload.isFeatured
  }

  if (Object.prototype.hasOwnProperty.call(payload, 'recommendedPoints')) {
    if (!Array.isArray(payload.recommendedPoints)) {
      return { kind: 'invalid', error: 'おすすめポイントは配列で指定してください' }
    }

    const normalizedPoints = payload.recommendedPoints
      .map((value) => (typeof value === 'string' ? value.trim() : ''))
      .filter((value) => value.length > 0)

    if (normalizedPoints.length > ADMIN_JOB_POSTING_RECOMMENDED_POINTS_MAX) {
      return {
        kind: 'invalid',
        error: `おすすめポイントは最大${ADMIN_JOB_POSTING_RECOMMENDED_POINTS_MAX}件までです`,
      }
    }

    const overLimitPoint = normalizedPoints.find(
      (value) => [...value].length > ADMIN_JOB_POSTING_RECOMMENDED_POINT_MAX_LENGTH,
    )
    if (overLimitPoint) {
      return {
        kind: 'invalid',
        error: `おすすめポイントは各${ADMIN_JOB_POSTING_RECOMMENDED_POINT_MAX_LENGTH}文字以内で入力してください`,
      }
    }

    data.recommendedPoints = normalizedPoints
  }

  return { kind: 'metadata-only', data }
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'jpst'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  const { id } = parsedParams.data
  const supabase = createAdminClient()

  // Fetch job posting
  const { data: jobPosting, error: jpError } = await supabase
    .from('job_postings')
    .select('*')
    .eq('id', id)
    .single()

  if (jpError || !jobPosting) {
    if (jpError && !jpError.message?.includes('no rows') && !jpError.message?.includes('not found')) {
      console.error('Admin job posting detail fetch failed:', jpError.message)
      return NextResponse.json({ error: 'Failed to fetch job posting' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  // Fetch company
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id, name, address, status, strengths, specialties, business_category_large_codes, business_category_small_codes')
    .eq('id', jobPosting.company_id)
    .single()

  if (companyError || !company) {
    console.error('Admin job posting company fetch failed:', companyError?.message)
    return NextResponse.json({ error: 'Failed to fetch company' }, { status: 500 })
  }

  return NextResponse.json({
    jobPosting: adminJobPostingDetailToResponse(
      jobPosting as unknown as AdminJobPostingDetailRow,
      company as unknown as AdminJobPostingCompanyRow
    ),
  })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsedParams = parseRouteParams(await params, adminRouteIdSchema('id', 'jpst'))
  if (!parsedParams.success) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const rawBody = body as Record<string, unknown>
  const requestedStatus = parseAdminProxyCreateStatus(rawBody.status ?? 'draft')
  if (typeof requestedStatus === 'object') {
    return NextResponse.json({ error: requestedStatus.error }, { status: 400 })
  }

  const { status: _ignoredStatus, companyId: _ignoredCompanyId, ...payload } = rawBody
  const metadataParseResult = parseAdminJobPostingMetadataUpdate(payload)
  if (metadataParseResult.kind === 'invalid') {
    return NextResponse.json({ error: metadataParseResult.error }, { status: 400 })
  }
  if (metadataParseResult.kind === 'mixed') {
    return NextResponse.json(
      { error: '注目求人とおすすめポイントは単独で更新してください' },
      { status: 400 },
    )
  }
  if (
    metadataParseResult.kind === 'metadata-only' &&
    (Object.prototype.hasOwnProperty.call(rawBody, 'status') ||
      Object.prototype.hasOwnProperty.call(rawBody, 'companyId'))
  ) {
    return NextResponse.json(
      { error: '注目求人とおすすめポイントは単独で更新してください' },
      { status: 400 },
    )
  }

  let validated: UpdateJobPostingInput = {}
  if (metadataParseResult.kind === 'none' && Object.keys(payload).length > 0) {
    const validatedPayload = validateUpdateJobPostingInput(payload)
    if ('error' in validatedPayload) {
      return NextResponse.json({ error: validatedPayload.error }, { status: 400 })
    }
    validated = validatedPayload
  }

  const { id } = parsedParams.data
  const supabase = createAdminClient()
  const { data: existing, error: fetchError } = await supabase
    .from('job_postings')
    .select('*')
    .eq('id', id)
    .single()

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'Job posting not found' }, { status: 404 })
  }

  if (metadataParseResult.kind === 'metadata-only') {
    if (!ADMIN_JOB_POSTING_EDITABLE_METADATA_STATUSES.has(existing.status)) {
      return NextResponse.json(
        { error: '注目求人とおすすめポイントは下書き・審査中・公開中の求人のみ更新できます' },
        { status: 400 },
      )
    }

    const existingMetadata = existing as typeof existing & {
      is_featured?: boolean | null
      recommended_points?: string[] | null
    }

    const metadataUpdate = {
      is_featured: metadataParseResult.data.isFeatured ?? existingMetadata.is_featured ?? false,
      recommended_points:
        metadataParseResult.data.recommendedPoints ?? existingMetadata.recommended_points ?? [],
    }

    const { data: updatedMetadata, error: metadataUpdateError } = await supabase
      .from('job_postings')
      .update(metadataUpdate)
      .eq('id', id)
      .select()
      .single()

    if (metadataUpdateError || !updatedMetadata) {
      console.error('Admin job posting highlight update failed:', metadataUpdateError)
      return NextResponse.json(
        { error: '注目求人設定の更新に失敗しました' },
        { status: 500 },
      )
    }

    return NextResponse.json({ jobPosting: jobPostingRowToResponse(updatedMetadata as JobPostingRow) })
  }

  if (existing.status !== 'draft') {
    return NextResponse.json(
      { error: '管理画面の代理作成では下書きのみ更新できます' },
      { status: 400 },
    )
  }

  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('status')
    .eq('id', existing.company_id)
    .single()

  if (companyError || !company) {
    console.error('Admin job posting proxy company fetch failed:', companyError)
    return NextResponse.json({ error: 'Failed to verify company status' }, { status: 500 })
  }

  let built
  try {
    built = buildJobPostingUpdateData(existing as JobPostingRow, validated)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : '給与情報を確認してください' },
      { status: 400 },
    )
  }

  const { updateData } = built

  if (requestedStatus !== 'draft') {
    const validationError = validateJobPostingForReviewTransition(
      getMergedJobPostingForReview(existing as JobPostingRow, updateData),
      company.status,
    )
    if (validationError) {
      return NextResponse.json(
        { error: validationError },
        { status: validationError === '本登録企業のみ求人を提出できます' ? 403 : 400 },
      )
    }
  }

  updateData.status = requestedStatus
  if (requestedStatus === 'published') {
    updateData.published_at = existing.published_at ?? new Date().toISOString()
  }

  const { data: updated, error: updateError } = await supabase
    .from('job_postings')
    .update(updateData)
    .eq('id', id)
    .eq('status', 'draft')
    .select()
    .single()

  if (updateError || !updated) {
    console.error('Admin job posting proxy update failed:', updateError)
    return NextResponse.json(
      { error: 'Failed to update job posting (status may have changed)' },
      { status: 409 },
    )
  }

  logAdminProxyCreateAction({
    admin,
    action: 'job_posting_proxy_finalize',
    entityType: 'job_posting',
    entityId: id,
    targetCompanyId: existing.company_id,
    status: requestedStatus,
  })

  return NextResponse.json({ jobPosting: jobPostingRowToResponse(updated as JobPostingRow) })
}

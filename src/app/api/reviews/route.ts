import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import { validateCreateReviewInput } from '@/lib/reviews/validation'
import { reviewRowToResponse } from '@/lib/reviews/helpers'
import { createNotificationsForCompany } from '@/lib/notifications/service'

export async function POST(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  // 1. 認証チェック
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  // 2. 入力バリデーション
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  const validated = validateCreateReviewInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const supabase = createAdminClient()

  // 3. 案件取得 + ステータス確認
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, company_id, title, status')
    .eq('id', validated.projectId)
    .single()

  if (projectError || !project) {
    if (projectError && !projectError.message?.includes('no rows') && !projectError.message?.includes('not found')) {
      console.error('Project fetch failed:', projectError)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (project.status !== 'closed') {
    return NextResponse.json(
      { error: 'Reviews can only be submitted for closed projects' },
      { status: 400 }
    )
  }

  // 4. 自社レビュー防止
  if (user.company_id === validated.targetCompanyId) {
    return NextResponse.json(
      { error: 'Cannot review your own company' },
      { status: 400 }
    )
  }

  // 5. レビュアー企業の案件関与チェック
  const isProjectOwner = project.company_id === user.company_id
  let isApprovedApplicant = false
  if (!isProjectOwner) {
    const { data: application } = await supabase
      .from('applications')
      .select('id')
      .eq('project_id', validated.projectId)
      .eq('applicant_company_id', user.company_id)
      .eq('status', 'approved')
      .maybeSingle()
    isApprovedApplicant = !!application
  }

  if (!isProjectOwner && !isApprovedApplicant) {
    return NextResponse.json(
      { error: 'Not involved in this project' },
      { status: 403 }
    )
  }

  // 6. ターゲット企業の「対面側」チェック（opposite side rule）
  // 案件投稿企業 → 承認済み応募企業のみレビュー可
  // 承認済み応募企業 → 案件投稿企業のみレビュー可
  if (isProjectOwner) {
    // レビュアーが案件投稿企業 → ターゲットは承認済み応募企業でなければならない
    const { data: targetApp } = await supabase
      .from('applications')
      .select('id')
      .eq('project_id', validated.projectId)
      .eq('applicant_company_id', validated.targetCompanyId)
      .eq('status', 'approved')
      .maybeSingle()
    if (!targetApp) {
      return NextResponse.json(
        { error: 'Target company is not involved in this project' },
        { status: 400 }
      )
    }
  } else {
    // レビュアーが承認済み応募企業 → ターゲットは案件投稿企業でなければならない
    if (validated.targetCompanyId !== project.company_id) {
      return NextResponse.json(
        { error: 'Target company is not involved in this project' },
        { status: 400 }
      )
    }
  }

  // 7. 重複レビューチェック（アプリ層）
  const { data: existingReview } = await supabase
    .from('reviews')
    .select('id')
    .eq('project_id', validated.projectId)
    .eq('reviewer_company_id', user.company_id)
    .maybeSingle()

  if (existingReview) {
    return NextResponse.json(
      { error: 'Already reviewed this project' },
      { status: 409 }
    )
  }

  // 8. DB INSERT
  const { data: review, error: insertError } = await supabase
    .from('reviews')
    .insert({
      id: generatePrefixedId(ID_PREFIXES.review),
      project_id: validated.projectId,
      reviewer_company_id: user.company_id,
      target_company_id: validated.targetCompanyId,
      rating: validated.rating,
      comment: validated.comment,
    })
    .select()
    .single()

  if (insertError || !review) {
    // UNIQUE 制約違反のフォールバック
    if (insertError?.code === '23505') {
      return NextResponse.json(
        { error: 'Already reviewed this project' },
        { status: 409 }
      )
    }
    console.error('Review creation failed:', insertError)
    return NextResponse.json({ error: 'Failed to create review' }, { status: 500 })
  }

  // 9. 通知送信（best-effort）
  createNotificationsForCompany({
    companyId: validated.targetCompanyId,
    type: 'review_received',
    title: 'レビューが投稿されました',
    body: `案件「${project.title}」に関するレビューが投稿されました。`,
    referenceId: review.id,
  }).catch((err) => {
    console.error('Review notification failed:', err)
  })

  return NextResponse.json(
    { review: reviewRowToResponse(review) },
    { status: 201 }
  )
}

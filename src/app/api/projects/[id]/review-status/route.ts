import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  const { id: projectId } = await params
  if (!isValidPrefixedId(projectId, 'prj')) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // 案件取得
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, company_id, status')
    .eq('id', projectId)
    .single()

  if (projectError || !project) {
    if (projectError && !projectError.message?.includes('no rows') && !projectError.message?.includes('not found')) {
      console.error('Project fetch failed:', projectError)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  // 案件関与チェック
  const isProjectOwner = project.company_id === user.company_id
  let isApprovedApplicant = false
  if (!isProjectOwner) {
    const { data: app } = await supabase
      .from('applications')
      .select('id')
      .eq('project_id', projectId)
      .eq('applicant_company_id', user.company_id)
      .eq('status', 'approved')
      .maybeSingle()
    isApprovedApplicant = !!app
  }

  if (!isProjectOwner && !isApprovedApplicant) {
    return NextResponse.json({ error: 'Not involved in this project' }, { status: 403 })
  }

  // 既存レビュー確認
  const { data: existingReview } = await supabase
    .from('reviews')
    .select('*')
    .eq('project_id', projectId)
    .eq('reviewer_company_id', user.company_id)
    .maybeSingle()

  // レビュー可能なターゲット企業一覧
  let eligibleTargets: { id: string; name: string }[] = []

  if (project.status === 'closed' && !existingReview) {
    if (isProjectOwner) {
      // 案件投稿企業 → 承認済み応募企業がターゲット
      const { data: approvedApps } = await supabase
        .from('applications')
        .select('applicant_company_id')
        .eq('project_id', projectId)
        .eq('status', 'approved')

      if (approvedApps && approvedApps.length > 0) {
        const targetIds = approvedApps.map(a => a.applicant_company_id)
        const { data: targetCompanies } = await supabase
          .from('companies')
          .select('id, name')
          .in('id', targetIds)
        eligibleTargets = (targetCompanies ?? []).map(c => ({ id: c.id, name: c.name }))
      }
    } else {
      // 承認済み応募企業 → 案件投稿企業がターゲット
      const { data: ownerCompany } = await supabase
        .from('companies')
        .select('id, name')
        .eq('id', project.company_id)
        .single()
      if (ownerCompany) {
        eligibleTargets = [{ id: ownerCompany.id, name: ownerCompany.name }]
      }
    }
  }

  // ターゲット企業名を取得（既存レビューがある場合）
  let existingReviewResponse = null
  if (existingReview) {
    const { data: targetCompany } = await supabase
      .from('companies')
      .select('name')
      .eq('id', existingReview.target_company_id)
      .single()

    existingReviewResponse = {
      id: existingReview.id,
      targetCompanyId: existingReview.target_company_id,
      targetCompanyName: targetCompany?.name ?? '',
      rating: existingReview.rating,
      comment: existingReview.comment ?? null,
      createdAt: existingReview.created_at,
    }
  }

  return NextResponse.json({
    canReview: project.status === 'closed' && !existingReview && eligibleTargets.length > 0,
    hasReviewed: !!existingReview,
    existingReview: existingReviewResponse,
    eligibleTargets,
    projectStatus: project.status,
  })
}

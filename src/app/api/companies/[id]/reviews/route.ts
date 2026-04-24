import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  const { id: companyId } = await params
  if (!isValidPrefixedId(companyId, 'cmp')) {
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // 企業存在チェック
  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id, average_rating')
    .eq('id', companyId)
    .single()

  if (companyError || !company) {
    if (companyError && !companyError.message?.includes('no rows') && !companyError.message?.includes('not found')) {
      console.error('Company fetch failed:', companyError)
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
    return NextResponse.json({ error: 'Company not found' }, { status: 404 })
  }

  // クエリパラメータ解析
  const url = request.nextUrl
  let limit = parseInt(url.searchParams.get('limit') ?? '20', 10)
  if (isNaN(limit) || limit < 1 || limit > 50) limit = 20
  const cursor = url.searchParams.get('cursor')

  // レビュー取得
  let query = supabase
    .from('reviews')
    .select('*')
    .eq('target_company_id', companyId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1) // nextCursor 判定用に +1

  // カーソルページネーション（不正形式の cursor は無視して先頭から返す）
  if (cursor) {
    const parts = cursor.split('|')
    if (parts.length === 2) {
      const [cursorDate, cursorId] = parts
      // cursorDate は ISO 8601 形式、cursorId はプレフィックス付きID形式のみ許可
      const isoDateRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/
      if (cursorDate && cursorId && isoDateRegex.test(cursorDate) && isValidPrefixedId(cursorId, 'rev')) {
        query = query.or(
          `created_at.lt.${cursorDate},and(created_at.eq.${cursorDate},id.lt.${cursorId})`
        )
      }
    }
  }

  const { data: reviews } = await query

  if (!reviews || reviews.length === 0) {
    return NextResponse.json({
      reviews: [],
      nextCursor: null,
      averageRating: company.average_rating,
      totalReviewCount: 0,
    })
  }

  // nextCursor 判定
  const hasMore = reviews.length > limit
  const sliced = hasMore ? reviews.slice(0, limit) : reviews
  const nextCursor = hasMore
    ? `${sliced[sliced.length - 1].created_at}|${sliced[sliced.length - 1].id}`
    : null

  // レビュアー企業名・ロゴをバッチ取得
  const reviewerCompanyIds = [...new Set(sliced.map(r => r.reviewer_company_id))]
  const { data: reviewerCompanies } = await supabase
    .from('companies')
    .select('id, name, logo_url')
    .in('id', reviewerCompanyIds)
  const companyMap = new Map((reviewerCompanies ?? []).map(c => [c.id, c]))

  // 案件タイトルをバッチ取得
  const projectIds = [...new Set(sliced.map(r => r.project_id))]
  const { data: projects } = await supabase
    .from('projects')
    .select('id, title')
    .in('id', projectIds)
  const projectMap = new Map((projects ?? []).map(p => [p.id, p]))

  // 総レビュー数
  const { count } = await supabase
    .from('reviews')
    .select('*', { count: 'exact', head: true })
    .eq('target_company_id', companyId)

  // レスポンス組み立て
  const result = sliced.map(r => {
    const rc = companyMap.get(r.reviewer_company_id)
    const proj = projectMap.get(r.project_id)
    return {
      id: r.id,
      projectId: r.project_id,
      projectTitle: proj?.title ?? '',
      reviewerCompanyId: r.reviewer_company_id,
      reviewerCompanyName: rc?.name ?? '',
      reviewerCompanyLogoUrl: rc?.logo_url ?? null,
      targetCompanyId: r.target_company_id,
      rating: r.rating,
      comment: r.comment ?? null,
      createdAt: r.created_at,
    }
  })

  return NextResponse.json({
    reviews: result,
    nextCursor,
    averageRating: company.average_rating,
    totalReviewCount: count ?? 0,
  })
}

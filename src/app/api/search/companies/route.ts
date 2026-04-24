import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { validateSearchParams } from '@/lib/search/validation'
import { searchResultToResponse } from '@/lib/search/helpers'

export async function GET(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  // 1. 認証
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  // 2. パラメータバリデーション
  const { searchParams } = new URL(request.url)
  const validated = validateSearchParams(searchParams)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // 3. RPC 呼び出し
  const supabase = createAdminClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)('search_companies_and_users', {
    p_job_category: validated.jobCategory,
    p_qualifications: validated.qualifications,
    p_construction_content: validated.constructionContent,
    p_construction_count_min: null,
    p_construction_experience_min: null,
    p_receiving_interest: validated.receivingInterest,
    p_location: validated.location,
    p_available_from: validated.availableFrom,
    p_available_to: validated.availableTo,
    p_identity_verified: false,
    p_anti_social_checked: false,
    p_has_referral_badge: false,
    p_has_any_badge: validated.verifiedOnly,
    p_badge_types: validated.badgeTypes,
    p_sort: validated.sort,
    p_limit: validated.limit,
    p_offset: (validated.page - 1) * validated.limit,
  })

  if (error) {
    console.error('[search/companies] Search failed:', {
      userId: user.user_id,
      error,
    })
    return NextResponse.json({ error: 'Search failed' }, { status: 500 })
  }

  // 4. レスポンス変換
  const result = searchResultToResponse(data)

  return NextResponse.json({
    companies: result.companies,
    total: result.total,
    page: validated.page,
    limit: validated.limit,
  })
}

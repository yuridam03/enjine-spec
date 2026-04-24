import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { badgeApplicationRowToResponse } from '@/lib/badges/helpers'

// ── GET /api/admin/badge-applications ────────────────────────────────────

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status')
  const badgeType = searchParams.get('badgeType')
  const search = searchParams.get('search')
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10))
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') ?? '20', 10)))
  const offset = (page - 1) * limit

  const supabase = createAdminClient()

  // Build query with company name join
  let query = supabase
    .from('badge_applications')
    .select(`
      *,
      companies!badge_applications_company_id_fkey ( name ),
      users!badge_applications_applicant_user_id_fkey ( display_name )
    `, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (status) {
    query = query.eq('status', status)
  }
  if (badgeType) {
    query = query.eq('badge_type', badgeType)
  }
  if (search) {
    query = query.ilike('companies.name', `%${search}%`)
  }

  const { data: applications, error, count } = await query

  if (error) {
    console.error('Failed to fetch admin badge applications:', error)
    return NextResponse.json({ error: 'Failed to fetch applications' }, { status: 500 })
  }

  const result = (applications ?? []).map((app) => {
    const base = badgeApplicationRowToResponse(app)
    return {
      ...base,
      companyName: (app.companies as { name: string } | null)?.name ?? '',
      applicantName: (app.users as { display_name: string } | null)?.display_name ?? '',
    }
  })

  return NextResponse.json({
    applications: result,
    total: count ?? 0,
    page,
    limit,
  })
}

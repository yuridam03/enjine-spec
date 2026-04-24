import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { applicationListItemToResponse } from '@/lib/applications/helpers'
import { isValidPrefixedId } from '@/lib/id'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

  const { id: projectId } = await params

  if (!isValidPrefixedId(projectId, 'prj')) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // Project existence + ownership check
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, company_id, status')
    .eq('id', projectId)
    .single()

  if (projectError || !project) {
    if (projectError && !projectError.message?.includes('not found')) {
      console.error('Project fetch failed:', projectError)
    }
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (project.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (project.status === 'under_review') {
    return NextResponse.json({ error: 'Project is not accepting application management' }, { status: 400 })
  }

  // Build applications query with optional status filter
  let query = supabase
    .from('applications')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })

  const statusFilter = request.nextUrl.searchParams.get('status')
  const validStatuses = ['pending', 'approved', 'rejected']
  if (statusFilter && validStatuses.includes(statusFilter)) {
    query = query.eq('status', statusFilter)
  }

  const { data: applications } = await query

  if (!applications || applications.length === 0) {
    return NextResponse.json({ applications: [] })
  }

  // Batch-fetch applicant company profiles
  const companyIds = [...new Set(applications.map((a) => a.applicant_company_id))]
  const { data: companies } = await supabase
    .from('companies')
    .select(
      'id, name, address, specialties, strengths, business_category_large_codes, business_category_small_codes, receiving_interest, logo_url, average_rating, identity_verification_status, anti_social_check_status, referral_badge, website_url, capital_amount, instagram_url, facebook_url'
    )
    .in('id', companyIds)

  const companyMap = new Map(
    (companies ?? []).map((c: Record<string, unknown>) => [c.id as string, c])
  )

  // Batch-fetch assigned users
  const allUserIds = applications.flatMap((a) => a.assigned_user_ids ?? [])
  const uniqueUserIds = [...new Set(allUserIds)]

  let userMap = new Map<string, Record<string, unknown>>()
  if (uniqueUserIds.length > 0) {
    const { data: users } = await supabase
      .from('users')
      .select('id, display_name, job_category, qualifications, avatar_url, company_id')
      .in('id', uniqueUserIds)

    userMap = new Map(
      (users ?? []).map((u: Record<string, unknown>) => [u.id as string, u])
    )
  }

  // Assemble response (filter users by company_id to prevent data leak)
  const result = applications.map((app) => {
    const company = companyMap.get(app.applicant_company_id)
    const assignedUsers = (app.assigned_user_ids ?? [])
      .map((uid: string) => userMap.get(uid))
      .filter((u): u is Record<string, unknown> =>
        u != null && u.company_id === app.applicant_company_id
      )

    if (!company) {
      return null
    }

    return applicationListItemToResponse(app, company, assignedUsers)
  }).filter(Boolean)

  return NextResponse.json({ applications: result })
}

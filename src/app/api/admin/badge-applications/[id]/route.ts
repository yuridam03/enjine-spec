import { NextRequest, NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'
import { badgeApplicationRowToResponse } from '@/lib/badges/helpers'

// ── GET /api/admin/badge-applications/[id] ───────────────────────────────

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const supabase = createAdminClient()

  const { data: application, error } = await supabase
    .from('badge_applications')
    .select(`
      *,
      companies!badge_applications_company_id_fkey ( name ),
      users!badge_applications_applicant_user_id_fkey ( display_name )
    `)
    .eq('id', id)
    .single()

  if (error || !application) {
    return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  }

  const base = badgeApplicationRowToResponse(application)
  return NextResponse.json({
    ...base,
    companyName: (application.companies as { name: string } | null)?.name ?? '',
    applicantName: (application.users as { display_name: string } | null)?.display_name ?? '',
  })
}

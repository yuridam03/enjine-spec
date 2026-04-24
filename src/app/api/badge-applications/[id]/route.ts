import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { badgeApplicationRowToResponse } from '@/lib/badges/helpers'

// ── GET /api/badge-applications/[id] ─────────────────────────────────────

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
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

  const { id } = await params
  const supabase = createAdminClient()

  const { data: application, error } = await supabase
    .from('badge_applications')
    .select('*')
    .eq('id', id)
    .eq('company_id', user.company_id)
    .single()

  if (error || !application) {
    return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  }

  return NextResponse.json({
    application: badgeApplicationRowToResponse(application),
  })
}

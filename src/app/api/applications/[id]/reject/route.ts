import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { applicationRowToResponse } from '@/lib/applications/helpers'
import { isValidPrefixedId } from '@/lib/id'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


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

  const { id: applicationId } = await params

  if (!isValidPrefixedId(applicationId, 'apl')) {
    return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // Fetch application (must be pending)
  const { data: application } = await supabase
    .from('applications')
    .select('*')
    .eq('id', applicationId)
    .eq('status', 'pending')
    .single()

  if (!application) {
    return NextResponse.json(
      { error: 'Application not found or already processed' },
      { status: 404 }
    )
  }

  // Fetch project and verify ownership
  const { data: project } = await supabase
    .from('projects')
    .select('id, company_id')
    .eq('id', application.project_id)
    .single()

  if (!project || project.company_id !== user.company_id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Update status (optimistic locking: WHERE status='pending')
  const { data: updated, error: updateError } = await supabase
    .from('applications')
    .update({ status: 'rejected', updated_at: new Date().toISOString() })
    .eq('id', applicationId)
    .eq('status', 'pending')
    .select()
    .single()

  if (updateError || !updated) {
    return NextResponse.json(
      { error: 'Application not found or already processed' },
      { status: 404 }
    )
  }

  return NextResponse.json({
    application: applicationRowToResponse(updated),
  })
}

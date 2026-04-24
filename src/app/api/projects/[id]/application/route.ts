import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { applicationRowToResponse } from '@/lib/applications/helpers'
import { isValidPrefixedId } from '@/lib/id'

export async function GET(
  _request: NextRequest,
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

  // Project existence check
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id')
    .eq('id', projectId)
    .single()

  if (projectError || !project) {
    if (projectError && !projectError.message?.includes('not found')) {
      console.error('Project fetch failed:', projectError)
    }
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }

  // Fetch own company's application
  const { data: application, error: appError } = await supabase
    .from('applications')
    .select('*')
    .eq('project_id', projectId)
    .eq('applicant_company_id', user.company_id)
    .maybeSingle()

  if (appError) {
    console.error('Application fetch failed:', appError)
    return NextResponse.json({ error: 'Failed to fetch application' }, { status: 500 })
  }

  return NextResponse.json({
    application: application ? applicationRowToResponse(application) : null,
  })
}

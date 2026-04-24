import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { applicationDetailToResponse } from '@/lib/applications/helpers'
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

  const { id: applicationId } = await params

  if (!isValidPrefixedId(applicationId, 'apl')) {
    return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  }

  const supabase = createAdminClient()

  // Fetch application
  const { data: application, error: appError } = await supabase
    .from('applications')
    .select('*')
    .eq('id', applicationId)
    .single()

  if (appError || !application) {
    if (appError && !appError.message?.includes('not found')) {
      console.error('Application fetch failed:', appError)
    }
    return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  }

  // Fetch related project
  const { data: project } = await supabase
    .from('projects')
    .select('id, title, description, location, start_date, end_date, compensation, status, company_id')
    .eq('id', application.project_id)
    .single()

  if (!project) {
    return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  }

  // Access control: posting company OR applicant company member
  const isPostingCompany = project.company_id === user.company_id
  const isApplicantCompany = application.applicant_company_id === user.company_id
  if (!isPostingCompany && !isApplicantCompany) {
    return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  }

  // Fetch applicant company profile
  const { data: applicantCompanyData } = await supabase
    .from('companies')
    .select(
      'id, name, address, contact_info, contact_phone, contact_email, contact_person, contact_notes, specialties, strengths, receiving_interest, logo_url, photo_urls, average_rating, identity_verification_status, anti_social_check_status, referral_badge'
    )
    .eq('id', application.applicant_company_id)
    .single()
  const applicantCompany = (applicantCompanyData ?? null) as Record<string, unknown> | null

  // Fetch posting company (for contact info disclosure)
  const { data: postingCompanyData } = await supabase
    .from('companies')
    .select('id, name, contact_info, contact_phone, contact_email, contact_person, contact_notes')
    .eq('id', project.company_id)
    .single()
  const postingCompany = (postingCompanyData ?? null) as Record<string, unknown> | null

  if (!applicantCompany || !postingCompany) {
    return NextResponse.json({ error: 'Application not found' }, { status: 404 })
  }

  // Fetch assigned users with construction records
  const assignedUserIds = application.assigned_user_ids ?? []
  let usersWithRecords: Record<string, unknown>[] = []

  if (assignedUserIds.length > 0) {
    const { data: users } = await supabase
      .from('users')
      .select('id, display_name, job_category, qualifications, avatar_url, company_id')
      .in('id', assignedUserIds)

    if (users && users.length > 0) {
      // Fetch construction records for all users
      const userIds = users.map((u: Record<string, unknown>) => u.id as string)
      const { data: records } = await supabase
        .from('construction_records')
        .select('id, user_id, content, count, years_of_experience')
        .in('user_id', userIds)

      const recordsByUser = new Map<string, Record<string, unknown>[]>()
      for (const r of records ?? []) {
        const userId = r.user_id as string
        if (!recordsByUser.has(userId)) {
          recordsByUser.set(userId, [])
        }
        recordsByUser.get(userId)!.push(r)
      }

      usersWithRecords = users.map((u: Record<string, unknown>) => ({
        ...u,
        construction_records: recordsByUser.get(u.id as string) ?? [],
      }))
    }
  }

  // If approved, find chat room
  let chatRoomId: string | null = null
  if (application.status === 'approved') {
    const { data: chatRoom } = await supabase
      .from('chat_rooms')
      .select('id')
      .eq('project_id', application.project_id)
      .contains('company_ids', [project.company_id, application.applicant_company_id])
      .maybeSingle()

    chatRoomId = chatRoom?.id ?? null
  }

  return NextResponse.json({
    application: applicationDetailToResponse(
      application,
      project,
      applicantCompany,
      postingCompany,
      usersWithRecords,
      chatRoomId
    ),
  })
}

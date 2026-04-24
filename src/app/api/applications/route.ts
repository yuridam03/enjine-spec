import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { validateCreateApplicationInput } from '@/lib/applications/validation'
import { applicationRowToResponse } from '@/lib/applications/helpers'
import { generatePrefixedId, ID_PREFIXES } from '@/lib/id'
import { createNotificationsForCompany } from '@/lib/notifications/service'

export async function POST(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  // 1. Auth check
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json({ error: 'Phone verification required' }, { status: 403 })
  }

  // 2. Company membership check
  if (!user.company_id) {
    return NextResponse.json({ error: 'Company membership required' }, { status: 403 })
  }

  // 3. Company status check (active only)
  const supabase = createAdminClient()
  const { data: company } = await supabase
    .from('companies')
    .select('status')
    .eq('id', user.company_id)
    .single()

  if (!company || company.status !== 'active') {
    return NextResponse.json(
      { error: 'Active company registration required' },
      { status: 403 }
    )
  }

  // 4. Input validation
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }
  const validated = validateCreateApplicationInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  // 5. Project existence & status check
  const { data: project } = await supabase
    .from('projects')
    .select('id, company_id, status')
    .eq('id', validated.projectId)
    .single()

  if (!project) {
    return NextResponse.json({ error: 'Project not found' }, { status: 404 })
  }
  if (project.status !== 'published') {
    return NextResponse.json(
      { error: 'Cannot apply to a project that is not published' },
      { status: 400 }
    )
  }

  // 6. Own project check
  if (project.company_id === user.company_id) {
    return NextResponse.json(
      { error: 'Cannot apply to your own project' },
      { status: 400 }
    )
  }

  // 7. Verify all assignedUserIds belong to applicant company
  const { data: companyUsers } = await supabase
    .from('users')
    .select('id')
    .eq('company_id', user.company_id)
    .in('id', validated.assignedUserIds)

  const foundUserIds = new Set((companyUsers ?? []).map((u: { id: string }) => u.id))
  const invalidUserIds = validated.assignedUserIds.filter((uid) => !foundUserIds.has(uid))
  if (invalidUserIds.length > 0) {
    return NextResponse.json(
      { error: 'Some assigned users do not belong to your company' },
      { status: 400 }
    )
  }

  // 8. Duplicate check (app-level, friendly error)
  const { data: existingApplication } = await supabase
    .from('applications')
    .select('id')
    .eq('project_id', validated.projectId)
    .eq('applicant_company_id', user.company_id)
    .maybeSingle()

  if (existingApplication) {
    return NextResponse.json(
      { error: 'Already applied to this project' },
      { status: 409 }
    )
  }

  const messageTrimmed =
    typeof validated.message === 'string' && validated.message.trim() !== ''
      ? validated.message.trim()
      : null

  // 9. DB INSERT
  const { data: application, error: insertError } = await supabase
    .from('applications')
    .insert({
      id: generatePrefixedId(ID_PREFIXES.application),
      project_id: validated.projectId,
      applicant_company_id: user.company_id,
      assigned_user_ids: validated.assignedUserIds,
      status: 'pending',
      ...(messageTrimmed != null ? { message: messageTrimmed } : {}),
    })
    .select()
    .single()

  if (insertError || !application) {
    if (insertError?.code === '23505') {
      return NextResponse.json(
        { error: 'Already applied to this project' },
        { status: 409 }
      )
    }
    console.error('Application creation failed:', insertError)
    return NextResponse.json({ error: 'Failed to create application' }, { status: 500 })
  }

  try {
    await createNotificationsForCompany({
      companyId: project.company_id,
      type: 'new_application',
      title: '新しいメッセージが届きました',
      body: '案件にメッセージが届きました。応募管理から内容を確認してください。',
      referenceId: validated.projectId,
    })
  } catch (error) {
    console.error('Application notification failed:', error)
  }

  return NextResponse.json(
    { application: applicationRowToResponse(application) },
    { status: 201 }
  )
}

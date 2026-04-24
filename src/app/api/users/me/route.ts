import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { userRowToResponse } from '@/lib/users/helpers'
import { validateUpdateProfileInput } from '@/lib/users/validation'

export async function GET() {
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

  const supabase = createAdminClient()
  const { data: dbUser, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.user_id)
    .single()

  if (error) {
    console.error('Profile fetch failed:', error, { userId: user.user_id })
    return NextResponse.json({ error: 'Failed to fetch profile' }, { status: 500 })
  }
  if (!dbUser) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  return NextResponse.json({ user: userRowToResponse(dbUser) })
}

export async function PATCH(request: NextRequest) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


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
  if (!user.company_id) {
    return NextResponse.json(
      { error: 'Company membership required' },
      { status: 403 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const validated = validateUpdateProfileInput(body)
  if ('error' in validated) {
    return NextResponse.json({ error: validated.error }, { status: 400 })
  }

  const updateData: Record<string, unknown> = {}
  if (validated.displayName !== undefined) updateData.display_name = validated.displayName
  if (validated.jobCategory !== undefined) updateData.job_category = validated.jobCategory
  if (validated.qualifications !== undefined) updateData.qualifications = validated.qualifications

  const supabase = createAdminClient()
  const { data: dbUser, error } = await supabase
    .from('users')
    .update(updateData)
    .eq('id', user.user_id)
    .select()
    .single()

  if (error || !dbUser) {
    console.error('Profile update failed:', error, { userId: user.user_id })
    return NextResponse.json(
      { error: 'Failed to update profile' },
      { status: 500 }
    )
  }

  return NextResponse.json({ user: userRowToResponse(dbUser) })
}

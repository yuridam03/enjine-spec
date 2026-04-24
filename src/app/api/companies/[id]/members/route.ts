import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { memberRowToResponse } from '@/lib/companies/members'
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
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  const { id } = await params
  if (!isValidPrefixedId(id)) {
    return NextResponse.json({ error: 'Invalid company ID' }, { status: 400 })
  }

  // DB-based company membership check (not JWT alone)
  const supabase = createAdminClient()
  const { data: dbUser } = await supabase
    .from('users')
    .select('company_id')
    .eq('id', user.user_id)
    .single()

  if (!dbUser || dbUser.company_id !== id) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: members, error } = await supabase
    .from('users')
    .select('id, display_name, avatar_url, role, job_category, created_at')
    .eq('company_id', id)
    .order('role', { ascending: true })
    .order('created_at', { ascending: true })

  if (error) {
    console.error('Members fetch failed:', error.message)
    return NextResponse.json({ error: 'Failed to fetch members' }, { status: 500 })
  }

  return NextResponse.json({
    members: (members ?? []).map(memberRowToResponse),
  })
}

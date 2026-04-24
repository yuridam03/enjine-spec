import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  userRowToResponse,
  userRowToPublicResponse,
} from '@/lib/users/helpers'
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
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  const { id } = await params

  if (!isValidPrefixedId(id)) {
    return NextResponse.json(
      { error: 'Invalid ID format' },
      { status: 400 }
    )
  }

  const supabase = createAdminClient()
  const { data: targetUser, error } = await supabase
    .from('users')
    .select('*')
    .eq('id', id)
    .single()

  if (error) {
    console.error('User fetch failed:', error, { targetId: id })
    return NextResponse.json({ error: 'Failed to fetch user' }, { status: 500 })
  }
  if (!targetUser) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  // Self: return full profile
  if (user.user_id === targetUser.id) {
    return NextResponse.json({ user: userRowToResponse(targetUser) })
  }

  // Other user: check company status
  if (!targetUser.company_id) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('status')
    .eq('id', targetUser.company_id)
    .single()

  if (companyError) {
    console.error('Company fetch failed:', companyError, { companyId: targetUser.company_id })
    return NextResponse.json({ error: 'Failed to fetch user' }, { status: 500 })
  }
  if (!company || company.status !== 'active') {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  return NextResponse.json({ user: userRowToPublicResponse(targetUser) })
}

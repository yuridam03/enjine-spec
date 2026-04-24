import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  requireCompanyAdminFromDb,
  mapRpcErrorToResponse,
  ForbiddenError,
} from '@/lib/companies/members'
import { isValidPrefixedId } from '@/lib/id'

type RouteParams = { params: Promise<{ id: string; memberId: string }> }

export async function PATCH(request: NextRequest, { params }: RouteParams) {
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

  const { id, memberId } = await params
  if (!isValidPrefixedId(id) || !isValidPrefixedId(memberId)) {
    return NextResponse.json({ error: 'Invalid ID format' }, { status: 400 })
  }

  // DB-based admin verification
  try {
    await requireCompanyAdminFromDb(user, id)
  } catch (e) {
    if (e instanceof ForbiddenError) {
      return NextResponse.json({ error: e.message }, { status: 403 })
    }
    throw e
  }

  // Self-operation check
  if (user.user_id === memberId) {
    return NextResponse.json({ error: 'Cannot change own role' }, { status: 400 })
  }

  // Input validation
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Request body is required' }, { status: 400 })
  }

  const { role } = body as Record<string, unknown>
  if (role !== 'admin' && role !== 'member') {
    return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
  }

  // RPC call
  const supabase = createAdminClient()
  const { error } = await supabase.rpc('change_member_role', {
    p_company_id: id,
    p_target_user_id: memberId,
    p_requesting_user_id: user.user_id,
    p_new_role: role,
  })

  if (error) {
    return mapRpcErrorToResponse(error)
  }

  return NextResponse.json({ userId: memberId, role })
}

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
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

  const { id, memberId } = await params
  if (!isValidPrefixedId(id) || !isValidPrefixedId(memberId)) {
    return NextResponse.json({ error: 'Invalid ID format' }, { status: 400 })
  }

  // DB-based admin verification
  try {
    await requireCompanyAdminFromDb(user, id)
  } catch (e) {
    if (e instanceof ForbiddenError) {
      return NextResponse.json({ error: e.message }, { status: 403 })
    }
    throw e
  }

  // Self-operation check
  if (user.user_id === memberId) {
    return NextResponse.json({ error: 'Cannot remove yourself' }, { status: 400 })
  }

  // RPC call
  const supabase = createAdminClient()
  const { error } = await supabase.rpc('remove_company_member', {
    p_company_id: id,
    p_target_user_id: memberId,
    p_requesting_user_id: user.user_id,
  })

  if (error) {
    return mapRpcErrorToResponse(error)
  }

  return NextResponse.json({ success: true })
}

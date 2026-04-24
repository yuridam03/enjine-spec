import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { signJWT, JWT_COOKIE_NAME, cookieOptions } from '@/lib/auth/jwt'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizeInviteCode, mapRpcErrorToResponse } from '@/lib/companies/members'
import { ATTRIBUTION_COOKIE_NAME } from '@/lib/attribution/constants'
import { linkSignupAttribution } from '@/lib/attribution/registration-link'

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

  // 2. Phone verified check
  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  // 3. Skip JWT-only company_id check — RPC performs authoritative DB check
  //    (JWT company_id may be stale after removal from company)

  // 4. Input validation
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Request body is required' }, { status: 400 })
  }

  const { inviteCode } = body as Record<string, unknown>
  if (!inviteCode || typeof inviteCode !== 'string') {
    return NextResponse.json({ error: 'inviteCode is required' }, { status: 400 })
  }

  // 5. Normalize invite code
  const normalized = normalizeInviteCode(inviteCode)
  if (normalized.length === 0 || normalized.length > 20) {
    return NextResponse.json({ error: 'Invalid invite code format' }, { status: 400 })
  }

  // 6. RPC call
  const supabase = createAdminClient()
  const { data, error } = await supabase.rpc('join_company_by_invite_code', {
    p_invite_code: normalized,
    p_user_id: user.user_id,
  })

  if (error) {
    return mapRpcErrorToResponse(error)
  }

  const result = Array.isArray(data) ? data[0] : data
  if (!result) {
    return NextResponse.json({ error: 'Failed to join company' }, { status: 500 })
  }

  // 7. Reissue JWT with new company_id and role
  const newToken = await signJWT({
    user_id: user.user_id,
    company_id: result.company_id,
    auth_provider: user.auth_provider,
    line_user_id: user.line_user_id,
    role: 'member',
    phone_verified: user.phone_verified,
    phone_verified_at: user.phone_verified_at,
  })

  // 8. Response
  const response = NextResponse.json({
    companyId: result.company_id,
    companyName: result.company_name,
  })
  response.cookies.set(JWT_COOKIE_NAME, newToken, cookieOptions)

  let attributionLinkResult
  try {
    attributionLinkResult = await linkSignupAttribution({
      cookieStore: request.cookies,
      userId: user.user_id,
    })
  } catch (error) {
    attributionLinkResult = {
      status: 'error' as const,
      linkedAttributionId: null,
      shouldClearCookie: false,
      errorForLog: error,
    }
  }

  if (attributionLinkResult.shouldClearCookie) {
    response.cookies.delete(ATTRIBUTION_COOKIE_NAME)
  }

  if (attributionLinkResult.status === 'error') {
    console.error('Signup attribution link failed after company join', {
      userId: user.user_id,
      companyId: result.company_id,
      error: attributionLinkResult.errorForLog,
    })
  }

  return response
}

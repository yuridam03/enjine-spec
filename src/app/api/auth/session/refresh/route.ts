import { NextRequest, NextResponse } from 'next/server'
import {
  clearSessionCookie,
  getCurrentUser,
  getLatestUserRecord,
  signSessionForUser,
  type SessionRefreshSource,
} from '@/lib/auth/session'
import { JWT_COOKIE_NAME, cookieOptions } from '@/lib/auth/jwt'

const ALLOWED_SOURCES = new Set<SessionRefreshSource>([
  'register',
  'reverify',
  'dashboard',
])

function redirectTo(path: string, request: NextRequest): NextResponse {
  return NextResponse.redirect(new URL(path, request.url), { status: 303 })
}

function resolveTarget(
  source: SessionRefreshSource,
  user: Awaited<ReturnType<typeof getLatestUserRecord>>,
): string {
  if (!user) {
    return '/auth/login'
  }

  if (user.phone_verified && user.company_id) {
    return '/dashboard'
  }

  if (source === 'dashboard') {
    return '/auth/register'
  }

  if (!user.phone_verified && user.phone_number) {
    return '/auth/reverify'
  }

  return '/auth/register'
}

export async function GET(request: NextRequest) {
  const source = request.nextUrl.searchParams.get('source')
  const next = request.nextUrl.searchParams.get('next')

  if (!source || !ALLOWED_SOURCES.has(source as SessionRefreshSource)) {
    return NextResponse.json({ error: 'Invalid source' }, { status: 400 })
  }

  if (next !== '/dashboard') {
    return NextResponse.json({ error: 'Invalid next' }, { status: 400 })
  }

  const currentUser = await getCurrentUser()
  if (!currentUser) {
    return clearSessionCookie(redirectTo('/auth/login', request))
  }

  const latestUser = await getLatestUserRecord(currentUser.user_id)
  if (!latestUser) {
    return clearSessionCookie(redirectTo('/auth/login', request))
  }

  const token = await signSessionForUser(currentUser.auth_provider, latestUser)
  const response = redirectTo(resolveTarget(source as SessionRefreshSource, latestUser), request)
  response.cookies.set(JWT_COOKIE_NAME, token, cookieOptions)
  return response
}

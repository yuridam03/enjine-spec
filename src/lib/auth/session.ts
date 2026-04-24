import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  signJWT,
  verifyJWT,
  JWT_COOKIE_NAME,
  cookieOptions,
  type JWTPayload,
} from './jwt'

export { JWT_COOKIE_NAME, cookieOptions }
export type { JWTPayload }

export const SESSION_COOKIE_NAME = JWT_COOKIE_NAME
export const SESSION_COOKIE_OPTIONS = cookieOptions

export type SessionRefreshSource = 'register' | 'reverify' | 'dashboard'

export type LatestUserRecord = {
  id: string
  company_id: string | null
  line_user_id: string | null
  role: 'admin' | 'member'
  phone_verified: boolean
  phone_verified_at: string | null
  phone_number: string | null
  display_name: string
  avatar_url: string | null
}

export async function getCurrentUser(): Promise<JWTPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(JWT_COOKIE_NAME)?.value
  if (!token) return null
  return verifyJWT(token)
}

export async function requireAuth(): Promise<JWTPayload> {
  const user = await getCurrentUser()
  if (!user) {
    throw new Error('Unauthorized')
  }
  return user
}

export async function getLatestUserRecord(
  userId: string,
): Promise<LatestUserRecord | null> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('users')
    .select(
      'id, company_id, line_user_id, role, phone_verified, phone_verified_at, phone_number, display_name, avatar_url',
    )
    .eq('id', userId)
    .single()

  if (error || !data) {
    return null
  }

  return {
    id: data.id,
    company_id: data.company_id ?? null,
    line_user_id: data.line_user_id ?? null,
    role: data.role as 'admin' | 'member',
    phone_verified: data.phone_verified === true,
    phone_verified_at: data.phone_verified_at ?? null,
    phone_number: data.phone_number ?? null,
    display_name: data.display_name ?? '',
    avatar_url: data.avatar_url ?? null,
  }
}

export async function signSessionForUser(
  authProvider: JWTPayload['auth_provider'],
  user: Pick<
    LatestUserRecord,
    'id' | 'company_id' | 'line_user_id' | 'role' | 'phone_verified' | 'phone_verified_at'
  >,
): Promise<string> {
  return signJWT({
    user_id: user.id,
    company_id: user.company_id,
    auth_provider: authProvider,
    line_user_id: user.line_user_id,
    role: user.role,
    phone_verified: user.phone_verified,
    phone_verified_at: user.phone_verified_at
      ? new Date(user.phone_verified_at).getTime()
      : null,
  })
}

export function clearSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(JWT_COOKIE_NAME, '', {
    ...cookieOptions,
    maxAge: 0,
  })
  return response
}

export function buildSessionRefreshPath(source: SessionRefreshSource): string {
  const params = new URLSearchParams({
    source,
    next: '/dashboard',
  })

  return `/api/auth/session/refresh?${params.toString()}`
}

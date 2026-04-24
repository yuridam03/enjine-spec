import { SignJWT, jwtVerify } from 'jose'

export interface JWTPayload {
  user_id: string
  company_id: string | null
  auth_provider: 'line' | 'google' | 'apple'
  line_user_id: string | null
  role: 'admin' | 'member'
  phone_verified: boolean
  phone_verified_at: number | null
  iat: number
  exp: number
}

export const JWT_COOKIE_NAME = 'enjine_session'
export const JWT_MAX_AGE = 60 * 60 * 24 * 7 // 7 days

export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: JWT_MAX_AGE,
}

/**
 * OAuth callback responses arrive from a cross-site navigation.
 * Some browsers are stricter about persisting Lax cookies on those
 * bounce flows, so social-login session issuance uses SameSite=None
 * in production while keeping local development workable.
 */
export const socialCallbackCookieOptions = {
  ...cookieOptions,
  secure: process.env.NODE_ENV === 'production' ? true : cookieOptions.secure,
  sameSite:
    process.env.NODE_ENV === 'production'
      ? ('none' as const)
      : cookieOptions.sameSite,
}

function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not set')
  }
  return new TextEncoder().encode(secret)
}

export async function signJWT(
  payload: Omit<JWTPayload, 'iat' | 'exp'>,
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${JWT_MAX_AGE}s`)
    .sign(getSecret())
}

export async function verifyJWT(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret())
    const result = payload as unknown as JWTPayload
    // 後方互換: 既存JWTに auth_provider がない場合は 'line' とみなす
    if (!result.auth_provider) {
      result.auth_provider = 'line'
    }
    return result
  } catch {
    return null
  }
}

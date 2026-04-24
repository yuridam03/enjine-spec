import { SignJWT, jwtVerify } from 'jose'

export interface AdminJWTPayload {
  admin_id: string
  email: string
  display_name: string
  admin_role: 'super_admin' | 'operator'
  iat: number
  exp: number
}

export const ADMIN_JWT_COOKIE_NAME = 'enjine_admin_session'
export const ADMIN_JWT_MAX_AGE = 60 * 60 * 24 // 24 hours

export const adminCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  maxAge: ADMIN_JWT_MAX_AGE,
}

function getAdminSecret(): Uint8Array {
  const secret = process.env.ADMIN_JWT_SECRET
  if (!secret) {
    throw new Error('ADMIN_JWT_SECRET environment variable is not set')
  }
  return new TextEncoder().encode(secret)
}

export async function signAdminJWT(
  payload: Omit<AdminJWTPayload, 'iat' | 'exp'>,
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${ADMIN_JWT_MAX_AGE}s`)
    .sign(getAdminSecret())
}

export async function verifyAdminJWT(token: string): Promise<AdminJWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAdminSecret())
    return payload as unknown as AdminJWTPayload
  } catch {
    return null
  }
}

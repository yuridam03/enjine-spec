import { cookies } from 'next/headers'
import { verifyAdminJWT, ADMIN_JWT_COOKIE_NAME, type AdminJWTPayload } from './admin-jwt'

export async function getCurrentAdmin(): Promise<AdminJWTPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(ADMIN_JWT_COOKIE_NAME)?.value
  if (!token) return null
  return verifyAdminJWT(token)
}

export async function requireAdmin(): Promise<AdminJWTPayload> {
  const admin = await getCurrentAdmin()
  if (!admin) {
    throw new Error('Unauthorized')
  }
  return admin
}

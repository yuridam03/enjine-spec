import { NextResponse } from 'next/server'
import { ADMIN_JWT_COOKIE_NAME } from '@/lib/auth/admin-jwt'

export async function POST() {
  const response = NextResponse.json({ success: true })
  response.cookies.set(ADMIN_JWT_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
  return response
}

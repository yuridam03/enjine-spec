import { NextResponse } from 'next/server'
import { JWT_COOKIE_NAME } from '@/lib/auth/jwt'

export async function POST() {
  const response = NextResponse.json({ success: true })
  response.cookies.set(JWT_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
  return response
}

import { NextRequest, NextResponse } from 'next/server'
import { generateGoogleAuthUrl } from '@/lib/auth/google'
import { setOAuthCookies } from '@/lib/auth/social-common'
import { checkRateLimit } from '@/lib/auth/rate-limit'

export async function GET(request: NextRequest) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null

  if (ip && !checkRateLimit(ip)) {
    return NextResponse.json(
      { error: 'Too many requests' },
      { status: 429 },
    )
  }

  const state = crypto.randomUUID()
  const nonce = crypto.randomUUID()
  const authUrl = generateGoogleAuthUrl(state, nonce)

  const response = NextResponse.redirect(authUrl)
  setOAuthCookies(response, state, nonce, 'google')

  return response
}

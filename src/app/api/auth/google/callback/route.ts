import { NextRequest, NextResponse } from 'next/server'
import { exchangeGoogleCode, verifyGoogleIdToken } from '@/lib/auth/google'
import {
  clearOAuthCookies,
  validateOAuthState,
} from '@/lib/auth/social-common'
import {
  signJWT,
  JWT_COOKIE_NAME,
  socialCallbackCookieOptions,
} from '@/lib/auth/jwt'
import type {
  AuthProviderRpcUserRow,
  AuthProviderUpsertPayload,
  GoogleAuthProviderMetadata,
} from '@/lib/auth/social-rpc'
import { getRpcUserRow } from '@/lib/auth/social-rpc'
import { checkRateLimit } from '@/lib/auth/rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'

function getClientIp(request: NextRequest): string | null {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null
}

function errorRedirect(appUrl: string, errorType: string): NextResponse {
  return NextResponse.redirect(`${appUrl}/auth/login?error=${errorType}`, {
    status: 303,
  })
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request)

  if (ip && !checkRateLimit(ip)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  const { searchParams } = request.nextUrl
  const code = searchParams.get('code')
  const errorParam = searchParams.get('error')
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'

  // User cancelled or Google returned an error
  if (errorParam) {
    const response = errorRedirect(appUrl, 'google_denied')
    clearOAuthCookies(response, 'google')
    return response
  }

  // Validate state (CSRF protection)
  let nonce: string
  try {
    const result = validateOAuthState(request, 'google')
    nonce = result.nonce
  } catch {
    const response = NextResponse.json(
      { error: 'Invalid state parameter' },
      { status: 400 },
    )
    clearOAuthCookies(response, 'google')
    return response
  }

  try {
    // Exchange code for tokens
    if (!code) {
      const response = NextResponse.json(
        { error: 'Missing authorization code' },
        { status: 400 },
      )
      clearOAuthCookies(response, 'google')
      return response
    }

    const tokenResponse = await exchangeGoogleCode(code)

    // Verify id_token (OIDC / JWKS)
    let claims
    try {
      claims = await verifyGoogleIdToken(tokenResponse.id_token, nonce)
    } catch (err) {
      console.error('Google id_token verification failed:', err)
      const errorType =
        err instanceof Error && err.message.includes('nonce')
          ? 'oidc_nonce_mismatch'
          : 'oidc_verification_failed'
      const response = errorRedirect(appUrl, errorType)
      clearOAuthCookies(response, 'google')
      return response
    }

    // Upsert user via RPC
    const verifiedEmail = claims.email_verified && claims.email ? claims.email : null
    const rpcPayload: AuthProviderUpsertPayload<GoogleAuthProviderMetadata> = {
      p_provider: 'google',
      p_provider_user_id: claims.sub,
      p_email: verifiedEmail,
      p_email_verified: verifiedEmail !== null,
      p_display_name: claims.name ?? null,
      p_avatar_url: claims.picture ?? null,
      p_metadata: {
        email_verified: claims.email_verified,
        name: claims.name ?? null,
        picture: claims.picture ?? null,
      },
    }
    const supabase = createAdminClient()
    const { data, error: dbError } = await supabase.rpc(
      'upsert_auth_provider_user' as never,
      rpcPayload as never,
    )
    const user = getRpcUserRow<AuthProviderRpcUserRow>(data)

    if (dbError || !user) {
      console.error(
        'User UPSERT failed:',
        dbError,
        'google_sub:',
        claims.sub,
      )
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 },
      )
    }

    // Issue JWT
    const token = await signJWT({
      user_id: user.id,
      company_id: user.company_id,
      auth_provider: 'google',
      line_user_id: user.line_user_id ?? null,
      role: user.role as 'admin' | 'member',
      phone_verified: user.phone_verified,
      phone_verified_at: user.phone_verified_at
        ? new Date(user.phone_verified_at).getTime()
        : null,
    })

    // Determine redirect
    const redirectPath =
      !user.phone_verified || !user.company_id
        ? '/auth/register'
        : '/dashboard'

    const response = NextResponse.redirect(`${appUrl}${redirectPath}`, {
      status: 303,
    })
    response.cookies.set(JWT_COOKIE_NAME, token, socialCallbackCookieOptions)
    clearOAuthCookies(response, 'google')

    return response
  } catch (err) {
    console.error('Google callback error:', err)
    const response = errorRedirect(appUrl, 'google_auth_failed')
    clearOAuthCookies(response, 'google')
    return response
  }
}

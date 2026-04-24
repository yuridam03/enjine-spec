import { NextRequest, NextResponse } from 'next/server'
import {
  verifyAppleIdToken,
  isEmailVerified,
  parseAppleUserParam,
} from '@/lib/auth/apple'
import {
  clearOAuthCookies,
  validateOAuthStateFromBody,
} from '@/lib/auth/social-common'
import {
  signJWT,
  JWT_COOKIE_NAME,
  socialCallbackCookieOptions,
} from '@/lib/auth/jwt'
import type {
  AppleAuthProviderMetadata,
  AuthProviderRpcUserRow,
  AuthProviderUpsertPayload,
} from '@/lib/auth/social-rpc'
import { getRpcUserRow } from '@/lib/auth/social-rpc'
import { checkRateLimit } from '@/lib/auth/rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'

const APPLE_RELAY_EMAIL_DOMAIN = '@privaterelay.appleid.com'

function getClientIp(request: NextRequest): string | null {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null
}

function errorRedirect(appUrl: string, errorType: string): NextResponse {
  return NextResponse.redirect(`${appUrl}/auth/login?error=${errorType}`, {
    status: 303,
  })
}

function isAppleRelayEmail(email: string | null): boolean {
  return email?.toLowerCase().endsWith(APPLE_RELAY_EMAIL_DOMAIN) ?? false
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request)

  if (ip && !checkRateLimit(ip)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'

  // Parse form_post body
  const formData = await request.formData()
  const errorParam = formData.get('error') as string | null
  const state = formData.get('state') as string | null
  const idTokenRaw = formData.get('id_token') as string | null
  const userParam = formData.get('user') as string | null

  // Handle Apple error (user cancelled or denied)
  if (errorParam) {
    const response = errorRedirect(appUrl, 'apple_denied')
    clearOAuthCookies(response, 'apple')
    return response
  }

  // Validate state (CSRF protection)
  let nonce: string
  try {
    const result = validateOAuthStateFromBody(request, state, 'apple')
    nonce = result.nonce
  } catch {
    const response = errorRedirect(appUrl, 'apple_auth_failed')
    clearOAuthCookies(response, 'apple')
    return response
  }

  try {
    // Verify id_token from form_post (Apple-signed, directly verifiable)
    if (!idTokenRaw) {
      const response = errorRedirect(appUrl, 'apple_auth_failed')
      clearOAuthCookies(response, 'apple')
      return response
    }

    let claims
    try {
      claims = await verifyAppleIdToken(idTokenRaw, nonce)
    } catch (err) {
      console.error('Apple id_token verification failed:', err)
      const errorType =
        err instanceof Error && err.message.includes('nonce')
          ? 'oidc_nonce_mismatch'
          : 'oidc_verification_failed'
      const response = errorRedirect(appUrl, errorType)
      clearOAuthCookies(response, 'apple')
      return response
    }

    // Parse user parameter (first auth only, JSON string)
    const userInfo = parseAppleUserParam(userParam)

    // Determine email (verified only)
    const emailVerified = isEmailVerified(claims.email_verified)
    const email =
      emailVerified && claims.email
        ? claims.email
        : userInfo?.email && emailVerified
          ? userInfo.email
          : null
    const providerEmailVerified = email !== null

    // Determine display name
    let displayName: string | null = null
    let nameSource: AppleAuthProviderMetadata['name_source'] = 'fallback'
    if (userInfo?.name) {
      const parts = [userInfo.name.firstName, userInfo.name.lastName].filter(
        Boolean,
      )
      if (parts.length > 0) {
        displayName = parts.join(' ')
        nameSource = 'user_param'
      }
    }

    // Upsert user via RPC
    const rpcPayload: AuthProviderUpsertPayload<AppleAuthProviderMetadata> = {
      p_provider: 'apple',
      p_provider_user_id: claims.sub,
      p_email: email,
      p_email_verified: providerEmailVerified,
      p_display_name: displayName,
      p_avatar_url: null,
      p_metadata: {
        email_verified: claims.email_verified ?? null,
        is_private_email: claims.is_private_email ?? null,
        relay_email: isAppleRelayEmail(email),
        name_source: nameSource,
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
        'apple_sub:',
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
      auth_provider: 'apple',
      line_user_id: user.line_user_id ?? null,
      role: user.role as 'admin' | 'member',
      phone_verified: user.phone_verified,
      phone_verified_at: user.phone_verified_at
        ? new Date(user.phone_verified_at).getTime()
        : null,
    })

    // Determine redirect (303 See Other for POST → GET conversion)
    const redirectPath =
      !user.phone_verified || !user.company_id
        ? '/auth/register'
        : '/dashboard'

    const response = NextResponse.redirect(`${appUrl}${redirectPath}`, {
      status: 303,
    })
    response.cookies.set(JWT_COOKIE_NAME, token, socialCallbackCookieOptions)
    clearOAuthCookies(response, 'apple')

    return response
  } catch (err) {
    console.error('Apple callback error:', err)
    const response = errorRedirect(appUrl, 'apple_auth_failed')
    clearOAuthCookies(response, 'apple')
    return response
  }
}

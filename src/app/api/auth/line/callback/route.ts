import { NextRequest, NextResponse } from 'next/server'
import {
  exchangeCodeForToken,
  fetchLineAuthProviderUserId,
  hasLineAuthProviderMirrorDrift,
  verifyIdToken,
  getProfile,
  deauthorizeLineApp,
  verifyLineLinkContext,
  verifyLineUnlinkContext,
  type LineIdTokenPayload,
  type LineLinkContext,
  type LineProfile,
  type LineUnlinkContext,
} from '@/lib/auth/line'
import {
  signJWT,
  JWT_COOKIE_NAME,
  cookieOptions,
  socialCallbackCookieOptions,
} from '@/lib/auth/jwt'
import type {
  AuthProviderRpcUserRow,
  AuthProviderUpsertPayload,
} from '@/lib/auth/social-rpc'
import { getRpcUserRow } from '@/lib/auth/social-rpc'
import { checkRateLimit, getClientIp } from '@/lib/auth/rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'

const LINE_OAUTH_INTENT_COOKIE = 'line_oauth_intent'
const LINE_OAUTH_LINK_CONTEXT_COOKIE = 'line_oauth_link_context'
const LINE_OAUTH_UNLINK_CONTEXT_COOKIE = 'line_oauth_unlink_context'

function errorRedirect(
  appUrl: string,
  errorType: string,
): NextResponse {
  const response = NextResponse.redirect(
    `${appUrl}/auth/login?error=${errorType}`,
    { status: 303 },
  )
  clearLineOAuthCookies(response)
  return response
}

function clearLineOAuthCookies(response: NextResponse): void {
  response.cookies.delete('line_oauth_state')
  response.cookies.delete('line_oauth_nonce')
  response.cookies.delete(LINE_OAUTH_INTENT_COOKIE)
  response.cookies.delete(LINE_OAUTH_LINK_CONTEXT_COOKIE)
  response.cookies.delete(LINE_OAUTH_UNLINK_CONTEXT_COOKIE)
}

function clearAppSession(response: NextResponse): void {
  response.cookies.set(JWT_COOKIE_NAME, '', {
    ...cookieOptions,
    maxAge: 0,
  })
}

function buildUnlinkRedirectUrl(
  appUrl: string,
  context: LineUnlinkContext,
  type: 'notice' | 'error',
): string {
  const path = context.returnTo === 'login' ? '/auth/login' : '/profile'
  const query =
    type === 'notice'
      ? 'notice=line_unlinked'
      : 'error=line_unlink_failed'
  return `${appUrl}${path}?${query}`
}

function redirectToUnlinkResult(
  appUrl: string,
  context: LineUnlinkContext,
  type: 'notice' | 'error',
): NextResponse {
  const response = NextResponse.redirect(
    buildUnlinkRedirectUrl(appUrl, context, type),
    { status: 303 },
  )
  clearLineOAuthCookies(response)

  if (context.authProvider === 'line') {
    clearAppSession(response)
  }

  return response
}

function redirectToLinkResult(
  appUrl: string,
  type: 'notice' | 'error',
  code: 'line_linked' | 'line_link_failed' | 'line_already_linked_to_other',
): NextResponse {
  const key = type === 'notice' ? 'notice' : 'error'
  const response = NextResponse.redirect(`${appUrl}/profile?${key}=${code}`, {
    status: 303,
  })
  clearLineOAuthCookies(response)
  return response
}

function getReturnedLineUserId(
  claims: LineIdTokenPayload,
  profile: LineProfile,
): string {
  if (claims.sub !== profile.userId) {
    throw new Error('LINE user id mismatch between id_token and profile')
  }

  return profile.userId
}

async function handleLineUnlink(
  appUrl: string,
  unlinkContext: LineUnlinkContext,
  tokenResponse: { access_token: string },
  claims: LineIdTokenPayload,
  profile: LineProfile,
): Promise<NextResponse> {
  const returnedLineUserId = getReturnedLineUserId(claims, profile)
  if (returnedLineUserId !== unlinkContext.expectedLineUserId) {
    throw new Error('Returned LINE user does not match unlink target')
  }

  const supabase = createAdminClient()
  const { data: dbUser, error: userError } = await supabase
    .from('users')
    .select('line_user_id')
    .eq('id', unlinkContext.userId)
    .single()

  if (userError) {
    throw new Error('Failed to load unlink target')
  }

  const providerLineUserId = await fetchLineAuthProviderUserId(
    supabase,
    unlinkContext.userId,
  )
  const mirrorState = {
    userLineUserId: dbUser?.line_user_id ?? null,
    providerLineUserId,
  }

  if (!mirrorState.userLineUserId && !mirrorState.providerLineUserId) {
    throw new Error('Failed to load unlink target')
  }

  if (hasLineAuthProviderMirrorDrift(mirrorState)) {
    throw new Error('Stored LINE mirror does not match auth provider row')
  }

  if (mirrorState.userLineUserId !== unlinkContext.expectedLineUserId) {
    throw new Error('Stored LINE user does not match unlink target')
  }

  await deauthorizeLineApp(tokenResponse.access_token)

  const { error: updateError } = await supabase
    .from('users')
    .update({ line_notification_enabled: false })
    .eq('id', unlinkContext.userId)

  if (updateError) {
    throw new Error('Failed to disable LINE notifications')
  }

  return redirectToUnlinkResult(appUrl, unlinkContext, 'notice')
}

async function handleLineLink(
  appUrl: string,
  linkContext: LineLinkContext,
  claims: LineIdTokenPayload,
  profile: LineProfile,
): Promise<NextResponse> {
  const returnedLineUserId = getReturnedLineUserId(claims, profile)
  const supabase = createAdminClient()
  const { data: targetUser, error: targetUserError } = await supabase
    .from('users')
    .select(
      'id, company_id, line_user_id, role, phone_verified, phone_verified_at',
    )
    .eq('id', linkContext.userId)
    .single()

  if (targetUserError || !targetUser) {
    throw new Error('Failed to load link target')
  }

  const providerLineUserId = await fetchLineAuthProviderUserId(
    supabase,
    linkContext.userId,
  )

  if (
    (targetUser.line_user_id &&
      targetUser.line_user_id !== returnedLineUserId) ||
    (providerLineUserId && providerLineUserId !== returnedLineUserId)
  ) {
    throw new Error('Stored LINE user does not match link target')
  }

  const { data: existingUser, error: existingUserError } = await supabase
    .from('users')
    .select('id')
    .eq('line_user_id', returnedLineUserId)
    .maybeSingle()

  if (existingUserError) {
    throw new Error('Failed to check existing LINE user')
  }

  if (existingUser && existingUser.id !== linkContext.userId) {
    return redirectToLinkResult(
      appUrl,
      'error',
      'line_already_linked_to_other',
    )
  }

  const { data: existingProvider, error: existingProviderError } =
    await supabase
      .from('user_auth_providers')
      .select('user_id')
      .eq('provider', 'line')
      .eq('provider_user_id', returnedLineUserId)
      .maybeSingle()

  if (existingProviderError) {
    throw new Error('Failed to check existing LINE auth provider')
  }

  if (existingProvider && existingProvider.user_id !== linkContext.userId) {
    return redirectToLinkResult(
      appUrl,
      'error',
      'line_already_linked_to_other',
    )
  }

  const { error: updateUserError } = await supabase
    .from('users')
    .update({ line_user_id: returnedLineUserId })
    .eq('id', linkContext.userId)

  if (updateUserError) {
    throw new Error('Failed to update link target user')
  }

  const { error: providerUpsertError } = await supabase
    .from('user_auth_providers')
    .upsert(
      {
        user_id: linkContext.userId,
        provider: 'line',
        provider_user_id: returnedLineUserId,
        display_name: profile.displayName,
        avatar_url: profile.pictureUrl ?? null,
        metadata: {},
        last_used_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,provider' },
    )

  if (providerUpsertError) {
    throw new Error('Failed to upsert LINE auth provider')
  }

  const { data: linkedUser, error: linkedUserError } = await supabase
    .from('users')
    .select(
      'id, company_id, line_user_id, role, phone_verified, phone_verified_at',
    )
    .eq('id', linkContext.userId)
    .single()

  if (linkedUserError || !linkedUser || !linkedUser.line_user_id) {
    throw new Error('Failed to reload linked user')
  }

  const token = await signJWT({
    user_id: linkedUser.id,
    company_id: linkedUser.company_id,
    auth_provider: linkContext.authProvider,
    line_user_id: linkedUser.line_user_id,
    role: linkedUser.role as 'admin' | 'member',
    phone_verified: linkedUser.phone_verified,
    phone_verified_at: linkedUser.phone_verified_at
      ? new Date(linkedUser.phone_verified_at).getTime()
      : null,
  })

  const response = redirectToLinkResult(appUrl, 'notice', 'line_linked')
  response.cookies.set(JWT_COOKIE_NAME, token, socialCallbackCookieOptions)
  return response
}

export async function GET(request: NextRequest) {
  const ip = getClientIp(request)

  if (!checkRateLimit(ip)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  }

  const { searchParams } = request.nextUrl
  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const errorParam = searchParams.get('error')
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
  const intent = request.cookies.get(LINE_OAUTH_INTENT_COOKIE)?.value
  const linkContext =
    intent === 'link'
      ? await verifyLineLinkContext(
          request.cookies.get(LINE_OAUTH_LINK_CONTEXT_COOKIE)?.value ?? '',
        )
      : null
  const unlinkContext =
    intent === 'unlink'
      ? await verifyLineUnlinkContext(
          request.cookies.get(LINE_OAUTH_UNLINK_CONTEXT_COOKIE)?.value ?? '',
        )
      : null

  if (intent === 'link' && !linkContext) {
    const response = NextResponse.json(
      { error: 'Invalid link context' },
      { status: 400 },
    )
    clearLineOAuthCookies(response)
    return response
  }

  if (intent === 'unlink' && !unlinkContext) {
    const response = NextResponse.json(
      { error: 'Invalid unlink context' },
      { status: 400 },
    )
    clearLineOAuthCookies(response)
    return response
  }

  // User cancelled or LINE returned an error
  if (errorParam) {
    if (linkContext) {
      return redirectToLinkResult(appUrl, 'error', 'line_link_failed')
    }
    if (unlinkContext) {
      return redirectToUnlinkResult(appUrl, unlinkContext, 'error')
    }
    return errorRedirect(appUrl, 'line_denied')
  }

  // Validate state (CSRF protection)
  const storedState = request.cookies.get('line_oauth_state')?.value
  const storedNonce = request.cookies.get('line_oauth_nonce')?.value

  if (!code || !state || !storedState || state !== storedState) {
    const response = NextResponse.json(
      { error: 'Invalid state parameter' },
      { status: 400 },
    )
    clearLineOAuthCookies(response)
    return response
  }

  if (!storedNonce) {
    const response = NextResponse.json(
      { error: 'Missing nonce' },
      { status: 400 },
    )
    clearLineOAuthCookies(response)
    return response
  }

  try {
    // Exchange code for tokens
    const tokenResponse = await exchangeCodeForToken(code)

    // Verify id_token (OIDC)
    let claims
    try {
      claims = await verifyIdToken(tokenResponse.id_token, storedNonce)
    } catch (err) {
      console.error('id_token verification failed:', err)
      if (linkContext) {
        return redirectToLinkResult(appUrl, 'error', 'line_link_failed')
      }
      if (unlinkContext) {
        return redirectToUnlinkResult(appUrl, unlinkContext, 'error')
      }
      return errorRedirect(
        appUrl,
        err instanceof Error && err.message.includes('nonce')
          ? 'oidc_nonce_mismatch'
          : 'oidc_verification_failed',
      )
    }

    // Get LINE profile
    let profile
    try {
      profile = await getProfile(tokenResponse.access_token)
    } catch (err) {
      console.error('LINE profile fetch failed:', err)
      if (linkContext) {
        return redirectToLinkResult(appUrl, 'error', 'line_link_failed')
      }
      if (unlinkContext) {
        return redirectToUnlinkResult(appUrl, unlinkContext, 'error')
      }
      return errorRedirect(appUrl, 'line_profile_failed')
    }

    if (linkContext) {
      try {
        return await handleLineLink(appUrl, linkContext, claims, profile)
      } catch (err) {
        console.error('LINE link callback error:', err)
        return redirectToLinkResult(appUrl, 'error', 'line_link_failed')
      }
    }

    if (unlinkContext) {
      try {
        return await handleLineUnlink(
          appUrl,
          unlinkContext,
          tokenResponse,
          claims,
          profile,
        )
      } catch (err) {
        console.error('LINE unlink callback error:', err)
        return redirectToUnlinkResult(appUrl, unlinkContext, 'error')
      }
    }

    // Use the provider RPC so LINE auth stays aligned with user_auth_providers
    // while preserving existing role / phone_verified state for returning users.
    const supabase = createAdminClient()
    const rpcPayload: AuthProviderUpsertPayload<Record<string, never>> = {
      p_provider: 'line',
      p_provider_user_id: profile.userId,
      p_email: null,
      p_email_verified: false,
      p_display_name: profile.displayName,
      p_avatar_url: profile.pictureUrl ?? null,
      p_metadata: {},
    }
    const { data, error: dbError } = await supabase.rpc(
      'upsert_auth_provider_user' as never,
      rpcPayload as never,
    )
    const user = getRpcUserRow<AuthProviderRpcUserRow>(data)

    if (dbError || !user) {
      console.error(
        'User UPSERT failed:',
        dbError,
        'line_user_id:',
        profile.userId,
      )
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 },
      )
    }

    const userData = user as {
      id: string
      company_id: string | null
      line_user_id: string
      role: string
      phone_verified: boolean
      phone_verified_at: string | null
    }

    // Issue JWT
    const token = await signJWT({
      user_id: userData.id,
      company_id: userData.company_id,
      auth_provider: 'line',
      line_user_id: userData.line_user_id,
      role: userData.role as 'admin' | 'member',
      phone_verified: userData.phone_verified,
      phone_verified_at: userData.phone_verified_at
        ? new Date(userData.phone_verified_at).getTime()
        : null,
    })

    // Determine redirect
    const redirectPath =
      !userData.phone_verified || !userData.company_id
        ? '/auth/register'
        : '/dashboard'

    const response = NextResponse.redirect(`${appUrl}${redirectPath}`, {
      status: 303,
    })
    response.cookies.set(JWT_COOKIE_NAME, token, socialCallbackCookieOptions)
    clearLineOAuthCookies(response)

    return response
  } catch (err) {
    console.error('LINE callback error:', err)
    if (unlinkContext) {
      return redirectToUnlinkResult(appUrl, unlinkContext, 'error')
    }
    return errorRedirect(appUrl, 'line_auth_failed')
  }
}

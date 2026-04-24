import { NextRequest, NextResponse } from 'next/server'
import {
  fetchLineAuthProviderUserId,
  generateAuthUrl,
  hasLineAuthProviderMirrorDrift,
  signLineLinkContext,
  signLineUnlinkContext,
} from '@/lib/auth/line'
import { checkRateLimit, getClientIp } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'

const LINE_OAUTH_INTENT_COOKIE = 'line_oauth_intent'
const LINE_OAUTH_LINK_CONTEXT_COOKIE = 'line_oauth_link_context'
const LINE_OAUTH_UNLINK_CONTEXT_COOKIE = 'line_oauth_unlink_context'

export async function GET(request: NextRequest) {
  const ip = getClientIp(request)
  const intent = request.nextUrl.searchParams.get('intent')

  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: 'Too many requests' },
      { status: 429 },
    )
  }

  if (intent === 'unlink') {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = createAdminClient()
    const { data: dbUser, error } = await supabase
      .from('users')
      .select('line_user_id')
      .eq('id', user.user_id)
      .single()

    if (error) {
      console.error('Failed to fetch LINE unlink target user:', error)
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 },
      )
    }

    let providerLineUserId: string | null
    try {
      providerLineUserId = await fetchLineAuthProviderUserId(
        supabase,
        user.user_id,
      )
    } catch (providerError) {
      console.error(
        'Failed to fetch LINE auth provider for unlink target user:',
        providerError,
      )
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 },
      )
    }

    const mirrorState = {
      userLineUserId: dbUser?.line_user_id ?? null,
      providerLineUserId,
    }

    if (!mirrorState.userLineUserId && !mirrorState.providerLineUserId) {
      return NextResponse.json(
        { error: 'LINE account is not linked' },
        { status: 409 },
      )
    }

    if (hasLineAuthProviderMirrorDrift(mirrorState)) {
      console.error('LINE provider mirror mismatch detected at unlink start:', {
        userId: user.user_id,
        userLineUserId: mirrorState.userLineUserId,
        providerLineUserId: mirrorState.providerLineUserId,
      })
      return NextResponse.json(
        { error: 'LINE provider link is inconsistent' },
        { status: 409 },
      )
    }

    const linkedLineUserId = mirrorState.userLineUserId
    if (!linkedLineUserId) {
      return NextResponse.json(
        { error: 'LINE provider link is inconsistent' },
        { status: 409 },
      )
    }

    const state = crypto.randomUUID()
    const nonce = crypto.randomUUID()
    const authUrl = generateAuthUrl(state, nonce)

    const isProduction = process.env.NODE_ENV === 'production'
    const cookieOptions = {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax' as const,
      path: '/',
      maxAge: 600,
    }

    const authProvider = user.auth_provider
    const returnTo = authProvider === 'line' ? 'login' : 'profile'
    const unlinkContext = await signLineUnlinkContext({
      userId: user.user_id,
      expectedLineUserId: linkedLineUserId,
      authProvider,
      returnTo,
    })
    const response = NextResponse.redirect(authUrl)
    response.cookies.set('line_oauth_state', state, cookieOptions)
    response.cookies.set('line_oauth_nonce', nonce, cookieOptions)
    response.cookies.set(LINE_OAUTH_INTENT_COOKIE, 'unlink', cookieOptions)
    response.cookies.set(
      LINE_OAUTH_UNLINK_CONTEXT_COOKIE,
      unlinkContext,
      cookieOptions,
    )

    return response
  }

  if (intent === 'link') {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = createAdminClient()
    const { data: dbUser, error } = await supabase
      .from('users')
      .select('line_user_id')
      .eq('id', user.user_id)
      .single()

    if (error) {
      console.error('Failed to fetch LINE link target user:', error)
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 },
      )
    }

    let providerLineUserId: string | null
    try {
      providerLineUserId = await fetchLineAuthProviderUserId(
        supabase,
        user.user_id,
      )
    } catch (providerError) {
      console.error(
        'Failed to fetch LINE auth provider for link target user:',
        providerError,
      )
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 },
      )
    }

    const mirrorState = {
      userLineUserId: dbUser?.line_user_id ?? null,
      providerLineUserId,
    }

    if (hasLineAuthProviderMirrorDrift(mirrorState)) {
      console.error('LINE provider mirror mismatch detected at link start:', {
        userId: user.user_id,
        userLineUserId: mirrorState.userLineUserId,
        providerLineUserId: mirrorState.providerLineUserId,
      })
      return NextResponse.json(
        { error: 'LINE provider link is inconsistent' },
        { status: 409 },
      )
    }

    if (mirrorState.userLineUserId || mirrorState.providerLineUserId) {
      return NextResponse.json(
        { error: 'LINE account is already linked' },
        { status: 409 },
      )
    }

    const state = crypto.randomUUID()
    const nonce = crypto.randomUUID()
    const authUrl = generateAuthUrl(state, nonce)

    const isProduction = process.env.NODE_ENV === 'production'
    const cookieOptions = {
      httpOnly: true,
      secure: isProduction,
      sameSite: 'lax' as const,
      path: '/',
      maxAge: 600,
    }

    const linkContext = await signLineLinkContext({
      userId: user.user_id,
      authProvider: user.auth_provider,
    })

    const response = NextResponse.redirect(authUrl)
    response.cookies.set('line_oauth_state', state, cookieOptions)
    response.cookies.set('line_oauth_nonce', nonce, cookieOptions)
    response.cookies.set(LINE_OAUTH_INTENT_COOKIE, 'link', cookieOptions)
    response.cookies.set(
      LINE_OAUTH_LINK_CONTEXT_COOKIE,
      linkContext,
      cookieOptions,
    )

    return response
  }

  const state = crypto.randomUUID()
  const nonce = crypto.randomUUID()
  const authUrl = generateAuthUrl(state, nonce)

  const isProduction = process.env.NODE_ENV === 'production'
  const cookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 600, // 10 minutes
  }

  const response = NextResponse.redirect(authUrl)
  response.cookies.set('line_oauth_state', state, cookieOptions)
  response.cookies.set('line_oauth_nonce', nonce, cookieOptions)

  return response
}

import { NextRequest, NextResponse } from 'next/server'

export { fetchWithRetry } from './line'

export function generateStateAndNonce(): { state: string; nonce: string } {
  return {
    state: crypto.randomUUID(),
    nonce: crypto.randomUUID(),
  }
}

export function setOAuthCookies(
  response: NextResponse,
  state: string,
  nonce: string,
  provider: string,
): void {
  const isProduction = process.env.NODE_ENV === 'production'

  // Apple uses form_post (cross-site POST from appleid.apple.com),
  // requiring SameSite=None + Secure in ALL environments.
  // SameSite=Lax would block cookies on cross-site POST.
  // Chrome treats localhost as secure context, so Secure=true works in dev.
  const isApple = provider === 'apple'

  const cookieOptions = {
    httpOnly: true,
    secure: isApple ? true : isProduction,
    sameSite: isApple ? ('none' as const) : ('lax' as const),
    path: '/',
    maxAge: 600, // 10 minutes
  }

  response.cookies.set(`${provider}_oauth_state`, state, cookieOptions)
  response.cookies.set(`${provider}_oauth_nonce`, nonce, cookieOptions)
}

export function clearOAuthCookies(
  response: NextResponse,
  provider: string,
): void {
  response.cookies.delete(`${provider}_oauth_state`)
  response.cookies.delete(`${provider}_oauth_nonce`)
}

export function validateOAuthState(
  request: NextRequest,
  provider: string,
): { nonce: string } {
  const { searchParams } = request.nextUrl
  const state = searchParams.get('state')
  const storedState = request.cookies.get(`${provider}_oauth_state`)?.value
  const storedNonce = request.cookies.get(`${provider}_oauth_nonce`)?.value

  if (!state || !storedState || state !== storedState) {
    throw new Error('Invalid state parameter')
  }

  if (!storedNonce) {
    throw new Error('Missing nonce')
  }

  return { nonce: storedNonce }
}

export function validateOAuthStateFromBody(
  request: NextRequest,
  state: string | null,
  provider: string,
): { nonce: string } {
  const storedState = request.cookies.get(`${provider}_oauth_state`)?.value
  const storedNonce = request.cookies.get(`${provider}_oauth_nonce`)?.value

  if (!state || !storedState || state !== storedState) {
    throw new Error('Invalid state parameter')
  }

  if (!storedNonce) {
    throw new Error('Missing nonce')
  }

  return { nonce: storedNonce }
}

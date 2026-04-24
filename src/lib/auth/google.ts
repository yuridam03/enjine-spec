import { createRemoteJWKSet, jwtVerify } from 'jose'
import { fetchWithRetry } from './social-common'

// === Type Definitions ===

export interface GoogleTokenResponse {
  access_token: string
  id_token: string
  expires_in: number
  token_type: string
  scope: string
  refresh_token?: string
}

export interface GoogleIdTokenPayload {
  iss: string
  sub: string
  aud: string
  exp: number
  iat: number
  nonce: string
  email: string
  email_verified: boolean
  name?: string
  picture?: string
}

// === Environment Helpers ===

function getClientId(): string {
  const id = process.env.GOOGLE_CLIENT_ID
  if (!id) throw new Error('GOOGLE_CLIENT_ID is not set')
  return id
}

function getClientSecret(): string {
  const secret = process.env.GOOGLE_CLIENT_SECRET
  if (!secret) throw new Error('GOOGLE_CLIENT_SECRET is not set')
  return secret
}

function getCallbackUrl(): string {
  const url = process.env.GOOGLE_CALLBACK_URL
  if (!url) throw new Error('GOOGLE_CALLBACK_URL is not set')
  return url
}

// === JWKS ===

const GOOGLE_JWKS_URI = 'https://www.googleapis.com/oauth2/v3/certs'
const googleJWKS = createRemoteJWKSet(new URL(GOOGLE_JWKS_URI))

// === Authorization URL ===

export function generateGoogleAuthUrl(state: string, nonce: string): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: getClientId(),
    redirect_uri: getCallbackUrl(),
    state,
    scope: 'openid email profile',
    nonce,
  })

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
}

// === Token Exchange ===

export async function exchangeGoogleCode(
  code: string,
): Promise<GoogleTokenResponse> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: getCallbackUrl(),
    client_id: getClientId(),
    client_secret: getClientSecret(),
  })

  const response = await fetchWithRetry(
    'https://oauth2.googleapis.com/token',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    },
  )

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(
      `Google token exchange failed: ${response.status} ${response.statusText} - ${errorText}`,
    )
  }

  return response.json()
}

// === id_token Verification (JWKS / RS256) ===

export async function verifyGoogleIdToken(
  idToken: string,
  expectedNonce: string,
): Promise<GoogleIdTokenPayload> {
  const { payload } = await jwtVerify(idToken, googleJWKS, {
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: getClientId(),
    clockTolerance: 30,
  })

  const claims = payload as unknown as GoogleIdTokenPayload

  if (!claims.nonce || claims.nonce !== expectedNonce) {
    throw new Error(
      `id_token nonce mismatch: expected ${expectedNonce}, got ${claims.nonce}`,
    )
  }

  return claims
}

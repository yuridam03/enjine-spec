import { SignJWT, createRemoteJWKSet, importPKCS8, jwtVerify } from 'jose'
import { fetchWithRetry } from './social-common'

// === Type Definitions ===

export interface AppleTokenResponse {
  access_token: string
  id_token: string
  expires_in: number
  token_type: string
  refresh_token?: string
}

export interface AppleIdTokenPayload {
  iss: string
  sub: string
  aud: string
  exp: number
  iat: number
  nonce: string // SHA-256 hashed by Apple
  nonce_supported: boolean
  email?: string
  email_verified?: boolean | string // Apple may return "true" as string
  is_private_email?: boolean | string
}

export interface AppleUserInfo {
  name?: { firstName?: string; lastName?: string }
  email?: string
}

// === Environment Helpers ===

function getClientId(): string {
  const id = process.env.APPLE_CLIENT_ID
  if (!id) throw new Error('APPLE_CLIENT_ID is not set')
  return id
}

function getTeamId(): string {
  const id = process.env.APPLE_TEAM_ID
  if (!id) throw new Error('APPLE_TEAM_ID is not set')
  return id
}

function getKeyId(): string {
  const id = process.env.APPLE_KEY_ID
  if (!id) throw new Error('APPLE_KEY_ID is not set')
  return id
}

function getPrivateKey(): string {
  const key = process.env.APPLE_PRIVATE_KEY
  if (!key) throw new Error('APPLE_PRIVATE_KEY is not set')
  return key
}

function getCallbackUrl(): string {
  const url = process.env.APPLE_CALLBACK_URL
  if (!url) throw new Error('APPLE_CALLBACK_URL is not set')
  return url
}

// === JWKS ===

const APPLE_JWKS_URI = 'https://appleid.apple.com/auth/keys'
const appleJWKS = createRemoteJWKSet(new URL(APPLE_JWKS_URI))

// === Client Secret Generation (ES256 JWT) ===

export async function generateAppleClientSecret(): Promise<string> {
  const teamId = getTeamId()
  const keyId = getKeyId()
  const privateKeyPem = getPrivateKey()
  const clientId = getClientId()

  const privateKey = await importPKCS8(privateKeyPem, 'ES256')

  const sixMonths = 6 * 30 * 24 * 60 * 60 // ~6 months in seconds

  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: keyId })
    .setIssuer(teamId)
    .setAudience('https://appleid.apple.com')
    .setSubject(clientId)
    .setIssuedAt()
    .setExpirationTime(`${sixMonths}s`)
    .sign(privateKey)
}

// === Authorization URL ===

export function generateAppleAuthUrl(state: string, nonce: string): string {
  const params = new URLSearchParams({
    response_type: 'code id_token',
    response_mode: 'form_post',
    client_id: getClientId(),
    redirect_uri: getCallbackUrl(),
    state,
    scope: 'name email',
    nonce, // Apple receives raw nonce, hashes it in id_token
  })

  return `https://appleid.apple.com/auth/authorize?${params.toString()}`
}

// === Token Exchange ===

export async function exchangeAppleCode(
  code: string,
): Promise<AppleTokenResponse> {
  const clientSecret = await generateAppleClientSecret()

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: getCallbackUrl(),
    client_id: getClientId(),
    client_secret: clientSecret,
  })

  const response = await fetchWithRetry(
    'https://appleid.apple.com/auth/token',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    },
  )

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(
      `Apple token exchange failed: ${response.status} ${response.statusText} - ${errorText}`,
    )
  }

  return response.json()
}

// === Nonce SHA-256 Hashing ===

async function sha256Hash(input: string): Promise<string> {
  const hashBuffer = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(input),
  )
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

// === id_token Verification (JWKS / RS256) ===

export async function verifyAppleIdToken(
  idToken: string,
  expectedNonce: string,
): Promise<AppleIdTokenPayload> {
  const { payload } = await jwtVerify(idToken, appleJWKS, {
    issuer: 'https://appleid.apple.com',
    audience: getClientId(),
    clockTolerance: 30,
  })

  const claims = payload as unknown as AppleIdTokenPayload

  // Accept both raw and SHA-256 nonce forms.
  // Test env logs have shown Apple returning the raw nonce value,
  // while older tests in this repo assumed a SHA-256 hex digest.
  const expectedHash = await sha256Hash(expectedNonce)
  if (
    !claims.nonce ||
    (claims.nonce !== expectedNonce && claims.nonce !== expectedHash)
  ) {
    throw new Error(
      `id_token nonce mismatch: expected raw=${expectedNonce} or sha256=${expectedHash}, got ${claims.nonce}`,
    )
  }

  return claims
}

// === Helper: email_verified check (handles string "true") ===

export function isEmailVerified(
  value: boolean | string | undefined,
): boolean {
  return String(value) === 'true'
}

// === Helper: Parse Apple user parameter (JSON, first auth only) ===

export function parseAppleUserParam(
  userParam: string | null | undefined,
): AppleUserInfo | null {
  if (!userParam) return null
  try {
    return JSON.parse(userParam) as AppleUserInfo
  } catch {
    return null
  }
}

import { SignJWT, jwtVerify } from 'jose'

// === Type Definitions ===

export interface LineTokenResponse {
  access_token: string
  token_type: string
  refresh_token: string
  expires_in: number
  scope: string
  id_token: string
}

export interface LineIdTokenPayload {
  iss: string
  sub: string
  aud: string
  exp: number
  iat: number
  nonce: string
  name?: string
  picture?: string
}

export interface LineProfile {
  userId: string
  displayName: string
  pictureUrl?: string
  statusMessage?: string
}

export interface LineChannelAccessTokenResponse {
  access_token: string
  token_type: string
  expires_in: number
}

export interface LineUnlinkContext {
  userId: string
  expectedLineUserId: string
  authProvider: 'line' | 'google' | 'apple'
  returnTo: 'login' | 'profile'
}

export interface LineLinkContext {
  userId: string
  authProvider: 'line' | 'google' | 'apple'
}

export interface LineAuthProviderMirrorState {
  userLineUserId: string | null
  providerLineUserId: string | null
}

// === Environment Helpers ===

function getChannelId(): string {
  const id = process.env.LINE_CHANNEL_ID
  if (!id) throw new Error('LINE_CHANNEL_ID is not set')
  return id
}

function getChannelSecret(): string {
  const secret = process.env.LINE_CHANNEL_SECRET
  if (!secret) throw new Error('LINE_CHANNEL_SECRET is not set')
  return secret
}

function getCallbackUrl(): string {
  const url = process.env.LINE_CALLBACK_URL
  if (!url) throw new Error('LINE_CALLBACK_URL is not set')
  return url
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not set')
  }
  return new TextEncoder().encode(secret)
}

function isValidLineUnlinkContext(
  value: Partial<LineUnlinkContext>,
): value is LineUnlinkContext {
  if (
    typeof value.userId !== 'string' ||
    typeof value.expectedLineUserId !== 'string' ||
    (value.authProvider !== 'line' &&
      value.authProvider !== 'google' &&
      value.authProvider !== 'apple') ||
    (value.returnTo !== 'login' && value.returnTo !== 'profile')
  ) {
    return false
  }

  if (
    (value.authProvider === 'line' && value.returnTo !== 'login') ||
    (value.authProvider !== 'line' && value.returnTo !== 'profile')
  ) {
    return false
  }

  return true
}

function isValidLineLinkContext(
  value: Partial<LineLinkContext>,
): value is LineLinkContext {
  return (
    typeof value.userId === 'string' &&
    (value.authProvider === 'line' ||
      value.authProvider === 'google' ||
      value.authProvider === 'apple')
  )
}

export function hasLineAuthProviderMirrorDrift(
  state: LineAuthProviderMirrorState,
): boolean {
  return state.userLineUserId !== state.providerLineUserId
}

export async function fetchLineAuthProviderUserId(
  supabase: { from: (table: string) => any },
  userId: string,
): Promise<string | null> {
  const { data, error } = (await supabase
    .from('user_auth_providers')
    .select('provider_user_id')
    .eq('user_id', userId)
    .eq('provider', 'line')
    .maybeSingle()) as {
    data: { provider_user_id: string | null } | null
    error: unknown
  }

  if (error) {
    throw new Error('Failed to load LINE auth provider row')
  }

  return data?.provider_user_id ?? null
}

// === Retry-enabled fetch ===

export async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries: number = 3,
  baseDelayMs: number = 1000,
): Promise<Response> {
  let lastResponse: Response | undefined
  let lastError: Error | undefined

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(url, options)
      lastResponse = response

      if (response.ok || (response.status >= 400 && response.status < 500)) {
        return response
      }

      // 5xx: wait and retry
    } catch (err) {
      // Network error: retry
      lastError = err instanceof Error ? err : new Error(String(err))
    }

    if (attempt < maxRetries - 1) {
      const delay = baseDelayMs * Math.pow(2, attempt)
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }

  if (lastResponse) return lastResponse
  throw lastError ?? new Error('fetchWithRetry: all retries exhausted')
}

// === Authorization URL ===

export function generateAuthUrl(state: string, nonce: string): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: getChannelId(),
    redirect_uri: getCallbackUrl(),
    state,
    scope: 'profile openid',
    nonce,
  })

  return `https://access.line.me/oauth2/v2.1/authorize?${params.toString()}`
}

// === Token Exchange ===

export async function exchangeCodeForToken(
  code: string,
): Promise<LineTokenResponse> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: getCallbackUrl(),
    client_id: getChannelId(),
    client_secret: getChannelSecret(),
  })

  const response = await fetchWithRetry(
    'https://api.line.me/oauth2/v2.1/token',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    },
  )

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(
      `LINE token exchange failed: ${response.status} ${response.statusText} - ${errorText}`,
    )
  }

  return response.json()
}

// === id_token Verification (OIDC) ===

export async function verifyIdToken(
  idToken: string,
  expectedNonce: string,
): Promise<LineIdTokenPayload> {
  const secret = new TextEncoder().encode(getChannelSecret())

  const { payload } = await jwtVerify(idToken, secret, {
    issuer: 'https://access.line.me',
    audience: getChannelId(),
  })

  const claims = payload as unknown as LineIdTokenPayload

  if (claims.nonce !== expectedNonce) {
    throw new Error(
      `id_token nonce mismatch: expected ${expectedNonce}, got ${claims.nonce}`,
    )
  }

  return claims
}

// === Profile ===

export async function getProfile(accessToken: string): Promise<LineProfile> {
  const response = await fetchWithRetry('https://api.line.me/v2/profile', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(
      `LINE profile fetch failed: ${response.status} ${response.statusText} - ${errorText}`,
    )
  }

  return response.json()
}

export async function signLineUnlinkContext(
  context: LineUnlinkContext,
): Promise<string> {
  return new SignJWT({ ...context })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(getJwtSecret())
}

export async function signLineLinkContext(
  context: LineLinkContext,
): Promise<string> {
  return new SignJWT({ ...context })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(getJwtSecret())
}

export async function verifyLineUnlinkContext(
  token: string,
): Promise<LineUnlinkContext | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret())
    const context = payload as Partial<LineUnlinkContext>
    return isValidLineUnlinkContext(context)
      ? {
          userId: context.userId,
          expectedLineUserId: context.expectedLineUserId,
          authProvider: context.authProvider,
          returnTo: context.returnTo,
        }
      : null
  } catch {
    return null
  }
}

export async function verifyLineLinkContext(
  token: string,
): Promise<LineLinkContext | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret())
    const context = payload as Partial<LineLinkContext>
    return isValidLineLinkContext(context)
      ? {
          userId: context.userId,
          authProvider: context.authProvider,
        }
      : null
  } catch {
    return null
  }
}

export async function issueStatelessChannelAccessToken(): Promise<string> {
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: getChannelId(),
    client_secret: getChannelSecret(),
  })

  const response = await fetchWithRetry('https://api.line.me/oauth2/v3/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(
      `LINE channel token issue failed: ${response.status} ${response.statusText} - ${errorText}`,
    )
  }

  const payload = (await response.json()) as LineChannelAccessTokenResponse
  return payload.access_token
}

export async function deauthorizeLineApp(
  userAccessToken: string,
): Promise<void> {
  const channelAccessToken = await issueStatelessChannelAccessToken()
  const body = new URLSearchParams({
    userAccessToken,
  })

  const response = await fetchWithRetry(
    'https://api.line.me/user/v1/deauthorize',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${channelAccessToken}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    },
  )

  if (!response.ok) {
    const errorText = await response.text()
    throw new Error(
      `LINE deauthorize failed: ${response.status} ${response.statusText} - ${errorText}`,
    )
  }
}

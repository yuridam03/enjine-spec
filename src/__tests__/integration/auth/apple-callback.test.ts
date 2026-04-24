/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { SignJWT, generateKeyPair, jwtVerify, exportPKCS8 } from 'jose'

// Mock Supabase admin client
const mockRpc = vi.fn()
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ rpc: mockRpc }),
}))

describe('Apple Callback Integration', () => {
  const TEST_CLIENT_ID = 'com.example.enjine.web'
  const TEST_TEAM_ID = 'TEAMID1234'
  const TEST_KEY_ID = 'KEYID12345'
  const TEST_CALLBACK_URL = 'http://localhost:3000/api/auth/apple/callback'
  const TEST_JWT_SECRET = 'test-jwt-secret-that-is-at-least-32-chars-long!'
  const TEST_APP_URL = 'http://localhost:3000'

  let rsaPrivateKey: CryptoKey
  let rsaPublicKey: CryptoKey
  let applePrivateKeyPem: string

  beforeEach(async () => {
    // Generate RSA key pair for id_token signing (mimics Apple's JWKS)
    const rsaPair = await generateKeyPair('RS256')
    rsaPrivateKey = rsaPair.privateKey
    rsaPublicKey = rsaPair.publicKey

    // Generate ES256 key pair for client secret
    const esPair = await generateKeyPair('ES256', { extractable: true })
    applePrivateKeyPem = await exportPKCS8(esPair.privateKey)

    vi.stubEnv('APPLE_CLIENT_ID', TEST_CLIENT_ID)
    vi.stubEnv('APPLE_TEAM_ID', TEST_TEAM_ID)
    vi.stubEnv('APPLE_KEY_ID', TEST_KEY_ID)
    vi.stubEnv('APPLE_PRIVATE_KEY', applePrivateKeyPem)
    vi.stubEnv('APPLE_CALLBACK_URL', TEST_CALLBACK_URL)
    vi.stubEnv('JWT_SECRET', TEST_JWT_SECRET)
    vi.stubEnv('NEXT_PUBLIC_APP_URL', TEST_APP_URL)
    vi.stubGlobal('fetch', vi.fn())

    // Mock jose's createRemoteJWKSet to use our test RSA public key
    vi.doMock('jose', async () => {
      const actual = await vi.importActual('jose')
      return {
        ...actual,
        createRemoteJWKSet: () => async () => rsaPublicKey,
      }
    })

    mockRpc.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  async function createAppleIdToken(
    nonce: string,
    overrides: Record<string, unknown> = {},
    options?: { mode?: 'raw' | 'hashed' },
  ) {
    let tokenNonce = nonce
    if (options?.mode !== 'raw') {
      const hashBuffer = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(nonce),
      )
      tokenNonce = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
    }

    return new SignJWT({
      iss: 'https://appleid.apple.com',
      sub: '001234.apple-test-sub.5678',
      aud: TEST_CLIENT_ID,
      nonce: tokenNonce,
      nonce_supported: true,
      email: 'test@privaterelay.appleid.com',
      email_verified: true,
      is_private_email: true,
      ...overrides,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-kid' })
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(rsaPrivateKey)
  }

  function createFormData(params: Record<string, string>): string {
    return new URLSearchParams(params).toString()
  }

  function mockDbUser(overrides: Record<string, unknown> = {}) {
    return {
      id: 'usr_APPLE_TEST_00000000001',
      company_id: 'cmp_APPLE_TEST_00000000001',
      line_user_id: null,
      display_name: 'Apple User',
      avatar_url: null,
      phone_verified: true,
      phone_verified_at: '2026-03-16T00:00:00Z',
      role: 'member',
      ...overrides,
    }
  }

  it('should create new user on first Apple Sign In with name and email', async () => {
    const state = 'test-state-new-user'
    const nonce = 'test-nonce-new-user'
    const idToken = await createAppleIdToken(nonce, {
      email: 'taro@example.com',
      email_verified: true,
      is_private_email: false,
    })

    mockRpc.mockResolvedValue({
      data: mockDbUser({
        phone_verified: false,
        company_id: null,
      }),
      error: null,
    })

    const { POST } = await import('@/app/api/auth/apple/callback/route')
    const { NextRequest } = await import('next/server')

    const formBody = createFormData({
      code: 'apple-auth-code',
      state,
      id_token: idToken,
      user: JSON.stringify({
        name: { firstName: 'Taro', lastName: 'Yamada' },
        email: 'taro@example.com',
      }),
    })

    const request = new NextRequest(
      `http://localhost:3000/api/auth/apple/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          cookie: `apple_oauth_state=${state}; apple_oauth_nonce=${nonce}`,
        },
        body: formBody,
      },
    )

    const response = await POST(request)

    // Should redirect (303 See Other for POST → GET)
    expect(response.status).toBe(303)

    // New user without phone verification → /auth/register
    const location = response.headers.get('location')
    expect(location).toContain('/auth/register')

    // Verify RPC was called with correct params
    expect(mockRpc).toHaveBeenCalledWith('upsert_auth_provider_user', {
      p_provider: 'apple',
      p_provider_user_id: '001234.apple-test-sub.5678',
      p_email: 'taro@example.com',
      p_email_verified: true,
      p_display_name: 'Taro Yamada',
      p_avatar_url: null,
      p_metadata: {
        email_verified: true,
        is_private_email: false,
        relay_email: false,
        name_source: 'user_param',
      },
    })

    // Verify JWT cookie is set with auth_provider: 'apple'
    const cookies = response.headers.getSetCookie()
    const sessionCookie = cookies.find((c: string) =>
      c.startsWith('enjine_session='),
    )
    expect(sessionCookie).toBeDefined()

    const tokenValue = sessionCookie!.split('=')[1].split(';')[0]
    const secret = new TextEncoder().encode(TEST_JWT_SECRET)
    const { payload } = await jwtVerify(tokenValue, secret)
    expect(payload.auth_provider).toBe('apple')
    expect(payload.line_user_id).toBeNull()
  })

  it('should accept raw nonce returned by Apple and redirect to register', async () => {
    const state = 'test-state-raw-nonce'
    const nonce = 'test-nonce-raw'
    const idToken = await createAppleIdToken(
      nonce,
      {
        email: 'raw@example.com',
        email_verified: true,
        is_private_email: false,
      },
      { mode: 'raw' },
    )

    mockRpc.mockResolvedValue({
      data: mockDbUser({
        phone_verified: false,
        company_id: null,
      }),
      error: null,
    })

    const { POST } = await import('@/app/api/auth/apple/callback/route')
    const { NextRequest } = await import('next/server')

    const formBody = createFormData({
      code: 'apple-auth-code',
      state,
      id_token: idToken,
      user: JSON.stringify({
        name: { firstName: 'Hanako', lastName: 'Suzuki' },
        email: 'raw@example.com',
      }),
    })

    const request = new NextRequest(
      `http://localhost:3000/api/auth/apple/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          cookie: `apple_oauth_state=${state}; apple_oauth_nonce=${nonce}`,
        },
        body: formBody,
      },
    )

    const response = await POST(request)

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toContain('/auth/register')
  })

  it('should accept setof rpc results as a single user row', async () => {
    const state = 'test-state-array'
    const nonce = 'test-nonce-array'
    const idToken = await createAppleIdToken(nonce, {
      email: 'taro@example.com',
      email_verified: true,
      is_private_email: false,
    })

    mockRpc.mockResolvedValue({
      data: [
        mockDbUser({
          phone_verified: false,
          company_id: null,
        }),
      ],
      error: null,
    })

    const { POST } = await import('@/app/api/auth/apple/callback/route')
    const { NextRequest } = await import('next/server')

    const formBody = createFormData({
      code: 'apple-auth-code',
      state,
      id_token: idToken,
      user: JSON.stringify({
        name: { firstName: 'Taro', lastName: 'Yamada' },
        email: 'taro@example.com',
      }),
    })

    const request = new NextRequest(
      `http://localhost:3000/api/auth/apple/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          cookie: `apple_oauth_state=${state}; apple_oauth_nonce=${nonce}`,
        },
        body: formBody,
      },
    )

    const response = await POST(request)

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toContain('/auth/register')
    expect(
      response.headers.getSetCookie().some((cookie: string) =>
        cookie.startsWith('enjine_session='),
      ),
    ).toBe(true)
  })

  it('should login existing user (2nd time, no user param)', async () => {
    const state = 'test-state-existing'
    const nonce = 'test-nonce-existing'
    const idToken = await createAppleIdToken(nonce)

    mockRpc.mockResolvedValue({
      data: mockDbUser(),
      error: null,
    })

    const { POST } = await import('@/app/api/auth/apple/callback/route')
    const { NextRequest } = await import('next/server')

    const formBody = createFormData({
      code: 'apple-auth-code',
      state,
      id_token: idToken,
      // No 'user' param on subsequent logins
    })

    const request = new NextRequest(
      `http://localhost:3000/api/auth/apple/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          cookie: `apple_oauth_state=${state}; apple_oauth_nonce=${nonce}`,
        },
        body: formBody,
      },
    )

    const response = await POST(request)
    expect(response.status).toBe(303)

    expect(mockRpc).toHaveBeenCalledWith(
      'upsert_auth_provider_user',
      expect.objectContaining({
        p_display_name: null,
        p_metadata: expect.objectContaining({
          name_source: 'fallback',
        }),
      }),
    )

    // Existing user with phone verified + company → /dashboard
    const location = response.headers.get('location')
    expect(location).toContain('/dashboard')
  })

  it('should handle error parameter from Apple (user denied)', async () => {
    const state = 'test-state-denied'
    const nonce = 'test-nonce-denied'

    const { POST } = await import('@/app/api/auth/apple/callback/route')
    const { NextRequest } = await import('next/server')

    const formBody = createFormData({
      error: 'user_cancelled_authorize',
      state,
    })

    const request = new NextRequest(
      `http://localhost:3000/api/auth/apple/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          cookie: `apple_oauth_state=${state}; apple_oauth_nonce=${nonce}`,
        },
        body: formBody,
      },
    )

    const response = await POST(request)
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toContain(
      '/auth/login?error=apple_denied',
    )
  })

  it('should reject on state mismatch', async () => {
    const nonce = 'test-nonce-state-mismatch'
    const idToken = await createAppleIdToken(nonce)

    const { POST } = await import('@/app/api/auth/apple/callback/route')
    const { NextRequest } = await import('next/server')

    const formBody = createFormData({
      code: 'apple-auth-code',
      state: 'request-state',
      id_token: idToken,
    })

    const request = new NextRequest(
      `http://localhost:3000/api/auth/apple/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          cookie: `apple_oauth_state=different-cookie-state; apple_oauth_nonce=${nonce}`,
        },
        body: formBody,
      },
    )

    const response = await POST(request)
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toContain(
      '/auth/login?error=apple_auth_failed',
    )
  })

  it('should reject on missing cookie (no state cookie)', async () => {
    const nonce = 'test-nonce-no-cookie'
    const idToken = await createAppleIdToken(nonce)

    const { POST } = await import('@/app/api/auth/apple/callback/route')
    const { NextRequest } = await import('next/server')

    const formBody = createFormData({
      code: 'apple-auth-code',
      state: 'some-state',
      id_token: idToken,
    })

    const request = new NextRequest(
      `http://localhost:3000/api/auth/apple/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          // No cookies
        },
        body: formBody,
      },
    )

    const response = await POST(request)
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toContain(
      '/auth/login?error=apple_auth_failed',
    )
  })

  it('should handle nonce verification failure', async () => {
    const state = 'test-state-nonce-fail'
    const nonce = 'test-nonce-correct'
    // Create id_token with a different nonce
    const idToken = await createAppleIdToken('different-nonce')

    mockRpc.mockResolvedValue({ data: mockDbUser(), error: null })

    const { POST } = await import('@/app/api/auth/apple/callback/route')
    const { NextRequest } = await import('next/server')

    const formBody = createFormData({
      code: 'apple-auth-code',
      state,
      id_token: idToken,
    })

    const request = new NextRequest(
      `http://localhost:3000/api/auth/apple/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          cookie: `apple_oauth_state=${state}; apple_oauth_nonce=${nonce}`,
        },
        body: formBody,
      },
    )

    const response = await POST(request)
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toContain(
      'error=oidc_nonce_mismatch',
    )
  })

  it('should handle invalid user JSON gracefully (fallback)', async () => {
    const state = 'test-state-bad-json'
    const nonce = 'test-nonce-bad-json'
    const idToken = await createAppleIdToken(nonce, {
      email: 'user@example.com',
      email_verified: true,
    })

    mockRpc.mockResolvedValue({
      data: mockDbUser({ phone_verified: false, company_id: null }),
      error: null,
    })

    const { POST } = await import('@/app/api/auth/apple/callback/route')
    const { NextRequest } = await import('next/server')

    const formBody = createFormData({
      code: 'apple-auth-code',
      state,
      id_token: idToken,
      user: 'not-valid-json{{{',
    })

    const request = new NextRequest(
      `http://localhost:3000/api/auth/apple/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          cookie: `apple_oauth_state=${state}; apple_oauth_nonce=${nonce}`,
        },
        body: formBody,
      },
    )

    const response = await POST(request)
    // Should still succeed, using fallback display name
    expect(response.status).toBe(303)

    // Missing/invalid Apple user payload must not overwrite an existing name
    expect(mockRpc).toHaveBeenCalledWith('upsert_auth_provider_user', {
      p_provider: 'apple',
      p_provider_user_id: '001234.apple-test-sub.5678',
      p_email: 'user@example.com',
      p_email_verified: true,
      p_display_name: null,
      p_avatar_url: null,
      p_metadata: {
        email_verified: true,
        is_private_email: true,
        relay_email: false,
        name_source: 'fallback',
      },
    })
  })

  it('should handle email_verified as string "true"', async () => {
    const state = 'test-state-string-verified'
    const nonce = 'test-nonce-string-verified'
    const idToken = await createAppleIdToken(nonce, {
      email: 'user@example.com',
      email_verified: 'true', // String instead of boolean
    })

    mockRpc.mockResolvedValue({ data: mockDbUser(), error: null })

    const { POST } = await import('@/app/api/auth/apple/callback/route')
    const { NextRequest } = await import('next/server')

    const formBody = createFormData({
      code: 'apple-auth-code',
      state,
      id_token: idToken,
    })

    const request = new NextRequest(
      `http://localhost:3000/api/auth/apple/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          cookie: `apple_oauth_state=${state}; apple_oauth_nonce=${nonce}`,
        },
        body: formBody,
      },
    )

    const response = await POST(request)
    expect(response.status).toBe(303)

    // Email should be passed (string "true" treated as verified)
    expect(mockRpc).toHaveBeenCalledWith(
      'upsert_auth_provider_user',
      expect.objectContaining({
        p_email: 'user@example.com',
        p_email_verified: true,
        p_display_name: null,
        p_metadata: expect.objectContaining({
          email_verified: 'true',
        }),
      }),
    )
  })

  it('should not pass unverified email to RPC', async () => {
    const state = 'test-state-unverified'
    const nonce = 'test-nonce-unverified'
    const idToken = await createAppleIdToken(nonce, {
      email: 'unverified@example.com',
      email_verified: false,
    })

    mockRpc.mockResolvedValue({ data: mockDbUser(), error: null })

    const { POST } = await import('@/app/api/auth/apple/callback/route')
    const { NextRequest } = await import('next/server')

    const formBody = createFormData({
      code: 'apple-auth-code',
      state,
      id_token: idToken,
    })

    const request = new NextRequest(
      `http://localhost:3000/api/auth/apple/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          cookie: `apple_oauth_state=${state}; apple_oauth_nonce=${nonce}`,
        },
        body: formBody,
      },
    )

    const response = await POST(request)
    expect(response.status).toBe(303)

    // Unverified email → null
    expect(mockRpc).toHaveBeenCalledWith(
      'upsert_auth_provider_user',
      expect.objectContaining({
        p_email: null,
        p_email_verified: false,
        p_display_name: null,
        p_metadata: expect.objectContaining({
          email_verified: false,
        }),
      }),
    )
  })

  it('should keep provider email null when Apple email claim is missing', async () => {
    const state = 'test-state-no-email'
    const nonce = 'test-nonce-no-email'
    const idToken = await createAppleIdToken(nonce, {
      email: undefined,
      email_verified: true,
    })

    mockRpc.mockResolvedValue({ data: mockDbUser(), error: null })

    const { POST } = await import('@/app/api/auth/apple/callback/route')
    const { NextRequest } = await import('next/server')

    const formBody = createFormData({
      code: 'apple-auth-code',
      state,
      id_token: idToken,
    })

    const request = new NextRequest(
      `http://localhost:3000/api/auth/apple/callback`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          cookie: `apple_oauth_state=${state}; apple_oauth_nonce=${nonce}`,
        },
        body: formBody,
      },
    )

    const response = await POST(request)
    expect(response.status).toBe(303)

    expect(mockRpc).toHaveBeenCalledWith(
      'upsert_auth_provider_user',
      expect.objectContaining({
        p_email: null,
        p_email_verified: false,
        p_display_name: null,
        p_metadata: expect.objectContaining({
          email_verified: true,
        }),
      }),
    )
  })
})

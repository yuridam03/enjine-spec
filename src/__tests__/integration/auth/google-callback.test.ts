/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { generateKeyPair, SignJWT } from 'jose'

// Mock Supabase admin client
const mockRpc = vi.fn()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ rpc: mockRpc }),
}))

describe('Google Callback Integration', () => {
  const TEST_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com'
  const TEST_CLIENT_SECRET = 'test-google-client-secret'
  const TEST_CALLBACK_URL = 'http://localhost:3000/api/auth/google/callback'
  const TEST_JWT_SECRET = 'test-jwt-secret-that-is-at-least-32-chars-long!'
  const TEST_APP_URL = 'http://localhost:3000'

  let testPrivateKey: CryptoKey
  let testPublicKey: CryptoKey

  beforeEach(async () => {
    vi.stubEnv('GOOGLE_CLIENT_ID', TEST_CLIENT_ID)
    vi.stubEnv('GOOGLE_CLIENT_SECRET', TEST_CLIENT_SECRET)
    vi.stubEnv('GOOGLE_CALLBACK_URL', TEST_CALLBACK_URL)
    vi.stubEnv('JWT_SECRET', TEST_JWT_SECRET)
    vi.stubEnv('NEXT_PUBLIC_APP_URL', TEST_APP_URL)
    vi.stubGlobal('fetch', vi.fn())

    const keyPair = await generateKeyPair('RS256')
    testPrivateKey = keyPair.privateKey
    testPublicKey = keyPair.publicKey

    // Mock jose's createRemoteJWKSet to use our test keys
    vi.doMock('jose', async () => {
      const actual = await vi.importActual('jose')
      return {
        ...actual,
        createRemoteJWKSet: () => async () => testPublicKey,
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

  async function createValidGoogleIdToken(
    nonce: string,
    overrides: Record<string, unknown> = {},
  ) {
    return new SignJWT({
      iss: 'https://accounts.google.com',
      sub: '123456789012345678901',
      aud: TEST_CLIENT_ID,
      nonce,
      email: 'test@example.com',
      email_verified: true,
      name: 'Test User',
      picture: 'https://lh3.googleusercontent.com/photo.jpg',
      ...overrides,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-kid' })
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(testPrivateKey)
  }

  it('should reject request with mismatched state (CSRF)', async () => {
    const { GET } = await import(
      '@/app/api/auth/google/callback/route'
    )
    const { NextRequest } = await import('next/server')

    const url = new URL(
      'http://localhost:3000/api/auth/google/callback?code=test-code&state=wrong-state',
    )
    const request = new NextRequest(url, {
      headers: {
        cookie:
          'google_oauth_state=correct-state; google_oauth_nonce=test-nonce',
      },
    })

    const response = await GET(request)
    expect(response.status).toBe(400)
  })

  it('should redirect on user cancellation (error param)', async () => {
    const { GET } = await import(
      '@/app/api/auth/google/callback/route'
    )
    const { NextRequest } = await import('next/server')

    const url = new URL(
      'http://localhost:3000/api/auth/google/callback?error=access_denied',
    )
    const request = new NextRequest(url)

    const response = await GET(request)
    expect(response.status).toBe(303)
    const location = response.headers.get('location')
    expect(location).toContain('/auth/login?error=google_denied')
  })

  it('should handle successful new user flow', async () => {
    const state = 'test-state-ok'
    const nonce = 'test-nonce-ok'
    const idToken = await createValidGoogleIdToken(nonce)

    // Mock Google token exchange
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          access_token: 'mock-access-token',
          id_token: idToken,
          expires_in: 3600,
          token_type: 'Bearer',
          scope: 'openid email profile',
        }),
    } as Response)

    // Mock DB RPC upsert
    mockRpc.mockResolvedValue({
      data: {
        id: 'usr_SEED000000000000000001',
        company_id: null,
        line_user_id: null,
        display_name: 'Test User',
        avatar_url: 'https://lh3.googleusercontent.com/photo.jpg',
        phone_verified: false,
        phone_verified_at: null,
        role: 'member',
      },
      error: null,
    })

    const { GET } = await import(
      '@/app/api/auth/google/callback/route'
    )
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/google/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `google_oauth_state=${state}; google_oauth_nonce=${nonce}`,
      },
    })

    const response = await GET(request)

    // New user (phone_verified=false) should redirect to /auth/register
    expect(response.status).toBe(303)
    const location = response.headers.get('location')
    expect(location).toContain('/auth/register')

    // Should set JWT cookie
    const cookies = response.headers.getSetCookie()
    const sessionCookie = cookies.find((c: string) =>
      c.startsWith('enjine_session='),
    )
    expect(sessionCookie).toBeDefined()

    // Verify RPC was called with correct params
    expect(mockRpc).toHaveBeenCalledWith('upsert_auth_provider_user', {
      p_provider: 'google',
      p_provider_user_id: '123456789012345678901',
      p_email: 'test@example.com',
      p_email_verified: true,
      p_display_name: 'Test User',
      p_avatar_url: 'https://lh3.googleusercontent.com/photo.jpg',
      p_metadata: {
        email_verified: true,
        name: 'Test User',
        picture: 'https://lh3.googleusercontent.com/photo.jpg',
      },
    })
  })

  it('should accept setof rpc results as a single user row', async () => {
    const state = 'test-state-array'
    const nonce = 'test-nonce-array'
    const idToken = await createValidGoogleIdToken(nonce)

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          access_token: 'mock-access-token',
          id_token: idToken,
          expires_in: 3600,
          token_type: 'Bearer',
          scope: 'openid email profile',
        }),
    } as Response)

    mockRpc.mockResolvedValue({
      data: [
        {
          id: 'usr_SEED000000000000000099',
          company_id: null,
          line_user_id: null,
          display_name: 'Test User',
          avatar_url: 'https://lh3.googleusercontent.com/photo.jpg',
          phone_verified: false,
          phone_verified_at: null,
          role: 'member',
        },
      ],
      error: null,
    })

    const { GET } = await import('@/app/api/auth/google/callback/route')
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/google/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `google_oauth_state=${state}; google_oauth_nonce=${nonce}`,
      },
    })

    const response = await GET(request)

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toContain('/auth/register')
    expect(
      response.headers.getSetCookie().some((cookie: string) =>
        cookie.startsWith('enjine_session='),
      ),
    ).toBe(true)
  })

  it('should redirect to dashboard for fully registered user', async () => {
    const state = 'test-state-full'
    const nonce = 'test-nonce-full'
    const idToken = await createValidGoogleIdToken(nonce)

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          access_token: 'mock-access-token',
          id_token: idToken,
          expires_in: 3600,
          token_type: 'Bearer',
          scope: 'openid email profile',
        }),
    } as Response)

    mockRpc.mockResolvedValue({
      data: {
        id: 'usr_SEED000000000000000001',
        company_id: 'cmp_SEED000000000000000001',
        line_user_id: null,
        display_name: 'Test User',
        avatar_url: 'https://lh3.googleusercontent.com/photo.jpg',
        phone_verified: true,
        phone_verified_at: '2026-03-12T00:00:00Z',
        role: 'admin',
      },
      error: null,
    })

    const { GET } = await import(
      '@/app/api/auth/google/callback/route'
    )
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/google/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `google_oauth_state=${state}; google_oauth_nonce=${nonce}`,
      },
    })

    const response = await GET(request)
    expect(response.status).toBe(303)
    const location = response.headers.get('location')
    expect(location).toContain('/dashboard')
  })

  it('should pass null email when email_verified is false', async () => {
    const state = 'test-state-unverified'
    const nonce = 'test-nonce-unverified'
    const idToken = await createValidGoogleIdToken(nonce, {
      email: 'unverified@example.com',
      email_verified: false,
    })

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          access_token: 'mock-access-token',
          id_token: idToken,
          expires_in: 3600,
          token_type: 'Bearer',
          scope: 'openid email profile',
        }),
    } as Response)

    mockRpc.mockResolvedValue({
      data: {
        id: 'usr_SEED000000000000000001',
        company_id: null,
        line_user_id: null,
        display_name: 'Test User',
        avatar_url: null,
        phone_verified: false,
        phone_verified_at: null,
        role: 'member',
      },
      error: null,
    })

    const { GET } = await import(
      '@/app/api/auth/google/callback/route'
    )
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/google/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `google_oauth_state=${state}; google_oauth_nonce=${nonce}`,
      },
    })

    const response = await GET(request)
    expect(response.status).toBe(303)

    // Should pass null email for unverified
    expect(mockRpc).toHaveBeenCalledWith('upsert_auth_provider_user', {
      p_provider: 'google',
      p_provider_user_id: '123456789012345678901',
      p_email: null,
      p_email_verified: false,
      p_display_name: 'Test User',
      p_avatar_url: 'https://lh3.googleusercontent.com/photo.jpg',
      p_metadata: {
        email_verified: false,
        name: 'Test User',
        picture: 'https://lh3.googleusercontent.com/photo.jpg',
      },
    })
  })

  it('should keep provider email null when email claim is missing', async () => {
    const state = 'test-state-no-email'
    const nonce = 'test-nonce-no-email'
    const idToken = await createValidGoogleIdToken(nonce, {
      email: undefined,
      email_verified: true,
    })

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          access_token: 'mock-access-token',
          id_token: idToken,
          expires_in: 3600,
          token_type: 'Bearer',
          scope: 'openid email profile',
        }),
    } as Response)

    mockRpc.mockResolvedValue({
      data: {
        id: 'usr_SEED000000000000000001',
        company_id: null,
        line_user_id: null,
        display_name: 'Test User',
        avatar_url: null,
        phone_verified: false,
        phone_verified_at: null,
        role: 'member',
      },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/google/callback/route')
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/google/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `google_oauth_state=${state}; google_oauth_nonce=${nonce}`,
      },
    })

    const response = await GET(request)
    expect(response.status).toBe(303)

    expect(mockRpc).toHaveBeenCalledWith(
      'upsert_auth_provider_user',
      expect.objectContaining({
        p_email: null,
        p_email_verified: false,
        p_metadata: expect.objectContaining({
          email_verified: true,
        }),
      }),
    )
  })

  it('should handle nonce mismatch in id_token', async () => {
    const state = 'test-state-nonce-err'
    const correctNonce = 'correct-nonce'
    const wrongNonce = 'wrong-nonce'
    const idToken = await createValidGoogleIdToken(wrongNonce)

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          access_token: 'mock-access-token',
          id_token: idToken,
          expires_in: 3600,
          token_type: 'Bearer',
          scope: 'openid email profile',
        }),
    } as Response)

    const { GET } = await import(
      '@/app/api/auth/google/callback/route'
    )
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/google/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `google_oauth_state=${state}; google_oauth_nonce=${correctNonce}`,
      },
    })

    const response = await GET(request)
    expect(response.status).toBe(303)
    const location = response.headers.get('location')
    expect(location).toContain('error=oidc_nonce_mismatch')
  })

  it('should handle Google API server error', async () => {
    const state = 'test-state-5xx'
    const nonce = 'test-nonce-5xx'

    // Google token exchange returns 5xx three times
    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        text: () => Promise.resolve('server error'),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        text: () => Promise.resolve('server error'),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        text: () => Promise.resolve('server error'),
      } as Response)

    const { GET } = await import(
      '@/app/api/auth/google/callback/route'
    )
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/google/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `google_oauth_state=${state}; google_oauth_nonce=${nonce}`,
      },
    })

    const response = await GET(request)
    expect(response.status).toBe(303)
    const location = response.headers.get('location')
    expect(location).toContain('error=google_auth_failed')
  })

  it('should handle DB upsert failure', async () => {
    const state = 'test-state-db-err'
    const nonce = 'test-nonce-db-err'
    const idToken = await createValidGoogleIdToken(nonce)

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          access_token: 'mock-access-token',
          id_token: idToken,
          expires_in: 3600,
          token_type: 'Bearer',
          scope: 'openid email profile',
        }),
    } as Response)

    mockRpc.mockResolvedValue({
      data: null,
      error: { message: 'DB error', code: '23505' },
    })

    const { GET } = await import(
      '@/app/api/auth/google/callback/route'
    )
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/google/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `google_oauth_state=${state}; google_oauth_nonce=${nonce}`,
      },
    })

    const response = await GET(request)
    expect(response.status).toBe(500)
  })

  it('should clear oauth cookies on success', async () => {
    const state = 'test-state-cookies'
    const nonce = 'test-nonce-cookies'
    const idToken = await createValidGoogleIdToken(nonce)

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          access_token: 'mock-access-token',
          id_token: idToken,
          expires_in: 3600,
          token_type: 'Bearer',
          scope: 'openid email profile',
        }),
    } as Response)

    mockRpc.mockResolvedValue({
      data: {
        id: 'usr_SEED000000000000000001',
        company_id: null,
        line_user_id: null,
        display_name: 'Test User',
        avatar_url: null,
        phone_verified: false,
        phone_verified_at: null,
        role: 'member',
      },
      error: null,
    })

    const { GET } = await import(
      '@/app/api/auth/google/callback/route'
    )
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/google/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `google_oauth_state=${state}; google_oauth_nonce=${nonce}`,
      },
    })

    const response = await GET(request)
    const cookies = response.headers.getSetCookie()
    const cookieStr = cookies.join('; ')

    // OAuth cookies should be deleted (Next.js sets Max-Age=-1 or expires in past)
    expect(cookieStr).toContain('google_oauth_state')
    expect(cookieStr).toContain('google_oauth_nonce')
  })
})

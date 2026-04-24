/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { SignJWT } from 'jose'

// Mock Supabase admin client
const mockRpc = vi.fn()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ rpc: mockRpc }),
}))

describe('LINE Callback Integration', () => {
  const TEST_CHANNEL_ID = 'test-channel-id'
  const TEST_CHANNEL_SECRET = 'test-channel-secret-that-is-long-enough-32ch'
  const TEST_CALLBACK_URL = 'http://localhost:3000/api/auth/line/callback'
  const TEST_JWT_SECRET = 'test-jwt-secret-that-is-at-least-32-chars-long!'
  const TEST_APP_URL = 'http://localhost:3000'

  beforeEach(() => {
    vi.stubEnv('LINE_CHANNEL_ID', TEST_CHANNEL_ID)
    vi.stubEnv('LINE_CHANNEL_SECRET', TEST_CHANNEL_SECRET)
    vi.stubEnv('LINE_CALLBACK_URL', TEST_CALLBACK_URL)
    vi.stubEnv('JWT_SECRET', TEST_JWT_SECRET)
    vi.stubEnv('NEXT_PUBLIC_APP_URL', TEST_APP_URL)
    vi.stubGlobal('fetch', vi.fn())

    mockRpc.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  async function createValidIdToken(nonce: string) {
    const secret = new TextEncoder().encode(TEST_CHANNEL_SECRET)
    return new SignJWT({
      iss: 'https://access.line.me',
      sub: 'U_test_line_user',
      aud: TEST_CHANNEL_ID,
      nonce,
      name: 'Test User',
      picture: 'https://example.com/pic.jpg',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(secret)
  }

  it('should reject request with mismatched state (CSRF)', async () => {
    const { GET } = await import('@/app/api/auth/line/callback/route')
    const { NextRequest } = await import('next/server')

    const url = new URL(
      'http://localhost:3000/api/auth/line/callback?code=test-code&state=wrong-state',
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: 'line_oauth_state=correct-state; line_oauth_nonce=test-nonce',
      },
    })

    const response = await GET(request)
    expect(response.status).toBe(400)
  })

  it('should redirect on user cancellation (error param)', async () => {
    const { GET } = await import('@/app/api/auth/line/callback/route')
    const { NextRequest } = await import('next/server')

    const url = new URL(
      'http://localhost:3000/api/auth/line/callback?error=access_denied',
    )
    const request = new NextRequest(url)

    const response = await GET(request)
    expect(response.status).toBe(303)
    const location = response.headers.get('location')
    expect(location).toContain('/auth/login?error=line_denied')
  })

  it('should handle successful new user flow', async () => {
    const state = 'test-state-ok'
    const nonce = 'test-nonce-ok'
    const idToken = await createValidIdToken(nonce)

    // Mock LINE token exchange
    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'mock-access-token',
            token_type: 'Bearer',
            refresh_token: 'mock-refresh-token',
            expires_in: 2592000,
            scope: 'profile openid',
            id_token: idToken,
          }),
      } as Response)
      // Mock LINE profile
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            userId: 'U_test_line_user',
            displayName: 'Test User',
            pictureUrl: 'https://example.com/pic.jpg',
          }),
      } as Response)

    // Mock DB RPC upsert
    mockRpc.mockResolvedValue({
      data: {
        id: 'usr_SEED000000000000000001',
        company_id: null,
        line_user_id: 'U_test_line_user',
        display_name: 'Test User',
        avatar_url: 'https://example.com/pic.jpg',
        phone_verified: false,
        phone_verified_at: null,
        role: 'member',
      },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/line/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `line_oauth_state=${state}; line_oauth_nonce=${nonce}`,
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
      p_provider: 'line',
      p_provider_user_id: 'U_test_line_user',
      p_email: null,
      p_email_verified: false,
      p_display_name: 'Test User',
      p_avatar_url: 'https://example.com/pic.jpg',
      p_metadata: {},
    })
  })

  it('should accept setof rpc results as a single user row', async () => {
    const state = 'test-state-array'
    const nonce = 'test-nonce-array'
    const idToken = await createValidIdToken(nonce)

    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'mock-access-token',
            token_type: 'Bearer',
            refresh_token: 'mock-refresh-token',
            expires_in: 2592000,
            scope: 'profile openid',
            id_token: idToken,
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            userId: 'U_test_line_user',
            displayName: 'Test User',
            pictureUrl: 'https://example.com/pic.jpg',
          }),
      } as Response)

    mockRpc.mockResolvedValue({
      data: [
        {
          id: 'usr_SEED000000000000000001',
          company_id: null,
          line_user_id: 'U_test_line_user',
          display_name: 'Test User',
          avatar_url: 'https://example.com/pic.jpg',
          phone_verified: false,
          phone_verified_at: null,
          role: 'member',
        },
      ],
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/line/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `line_oauth_state=${state}; line_oauth_nonce=${nonce}`,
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
    const idToken = await createValidIdToken(nonce)

    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'mock-access-token',
            token_type: 'Bearer',
            refresh_token: 'mock-refresh-token',
            expires_in: 2592000,
            scope: 'profile openid',
            id_token: idToken,
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            userId: 'U_test_line_user',
            displayName: 'Test User',
            pictureUrl: 'https://example.com/pic.jpg',
          }),
      } as Response)

    mockRpc.mockResolvedValue({
      data: {
        id: 'usr_SEED000000000000000001',
        company_id: 'cmp_SEED000000000000000001',
        line_user_id: 'U_test_line_user',
        display_name: 'Test User',
        avatar_url: 'https://example.com/pic.jpg',
        phone_verified: true,
        phone_verified_at: '2026-03-12T00:00:00Z',
        role: 'admin',
      },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/line/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `line_oauth_state=${state}; line_oauth_nonce=${nonce}`,
      },
    })

    const response = await GET(request)
    expect(response.status).toBe(303)
    const location = response.headers.get('location')
    expect(location).toContain('/dashboard')
  })

  it('should preserve existing user role and phone_verified on re-login', async () => {
    const state = 'test-state-existing'
    const nonce = 'test-nonce-existing'
    const idToken = await createValidIdToken(nonce)

    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'mock-access-token',
            token_type: 'Bearer',
            refresh_token: 'mock-refresh-token',
            expires_in: 2592000,
            scope: 'profile openid',
            id_token: idToken,
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            userId: 'U_test_line_user',
            displayName: 'Updated Name',
            pictureUrl: 'https://example.com/new-pic.jpg',
          }),
      } as Response)

    // Existing admin user with phone verified
    mockRpc.mockResolvedValue({
      data: {
        id: 'usr_SEED000000000000000001',
        company_id: 'cmp_SEED000000000000000001',
        line_user_id: 'U_test_line_user',
        display_name: 'Updated Name',
        avatar_url: 'https://example.com/new-pic.jpg',
        phone_verified: true, // Should be preserved, not reset to false
        phone_verified_at: '2026-03-12T00:00:00Z',
        role: 'admin', // Should be preserved, not reset to member
      },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/line/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `line_oauth_state=${state}; line_oauth_nonce=${nonce}`,
      },
    })

    const response = await GET(request)
    expect(response.status).toBe(303)
    const location = response.headers.get('location')
    // Admin user with phone verified and company should go to dashboard
    expect(location).toContain('/dashboard')

    // Verify RPC only sends display_name and avatar_url (not role/phone_verified)
    expect(mockRpc).toHaveBeenCalledWith('upsert_auth_provider_user', {
      p_provider: 'line',
      p_provider_user_id: 'U_test_line_user',
      p_email: null,
      p_email_verified: false,
      p_display_name: 'Updated Name',
      p_avatar_url: 'https://example.com/new-pic.jpg',
      p_metadata: {},
    })
  })

  it('should handle nonce mismatch in id_token', async () => {
    const state = 'test-state-nonce-err'
    const correctNonce = 'correct-nonce'
    const wrongNonce = 'wrong-nonce'
    const idToken = await createValidIdToken(wrongNonce) // Token has wrong nonce

    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          access_token: 'mock-access-token',
          token_type: 'Bearer',
          refresh_token: 'mock-refresh-token',
          expires_in: 2592000,
          scope: 'profile openid',
          id_token: idToken,
        }),
    } as Response)

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/line/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `line_oauth_state=${state}; line_oauth_nonce=${correctNonce}`,
      },
    })

    const response = await GET(request)
    expect(response.status).toBe(303)
    const location = response.headers.get('location')
    expect(location).toContain('error=oidc_nonce_mismatch')
  })

  it('should handle LINE API server error with retry', async () => {
    const state = 'test-state-5xx'
    const nonce = 'test-nonce-5xx'

    // LINE token exchange returns 5xx three times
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

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/line/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `line_oauth_state=${state}; line_oauth_nonce=${nonce}`,
      },
    })

    const response = await GET(request)
    // Should redirect to error page after all retries fail
    expect(response.status).toBe(303)
    const location = response.headers.get('location')
    expect(location).toContain('error=line_auth_failed')
  })

  it('should handle DB upsert failure', async () => {
    const state = 'test-state-db-err'
    const nonce = 'test-nonce-db-err'
    const idToken = await createValidIdToken(nonce)

    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'mock-access-token',
            token_type: 'Bearer',
            refresh_token: 'mock-refresh-token',
            expires_in: 2592000,
            scope: 'profile openid',
            id_token: idToken,
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            userId: 'U_test_line_user',
            displayName: 'Test User',
          }),
      } as Response)

    mockRpc.mockResolvedValue({
      data: null,
      error: { message: 'DB error', code: '23505' },
    })

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const { NextRequest } = await import('next/server')

    const url = new URL(
      `http://localhost:3000/api/auth/line/callback?code=test-code&state=${state}`,
    )
    const request = new NextRequest(url, {
      headers: {
        cookie: `line_oauth_state=${state}; line_oauth_nonce=${nonce}`,
      },
    })

    const response = await GET(request)
    expect(response.status).toBe(500)
  })
})

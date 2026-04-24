/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { SignJWT, jwtVerify } from 'jose'

// Mock Supabase admin client
const mockRpc = vi.fn()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ rpc: mockRpc }),
}))

describe('LINE Callback - auth_provider in JWT', () => {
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

  it('should include auth_provider: line in JWT for LINE login', async () => {
    const state = 'test-state-provider'
    const nonce = 'test-nonce-provider'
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

    // Extract JWT from cookie and verify auth_provider
    const cookies = response.headers.getSetCookie()
    const sessionCookie = cookies.find((c: string) =>
      c.startsWith('enjine_session='),
    )
    expect(sessionCookie).toBeDefined()

    const tokenValue = sessionCookie!.split('=')[1].split(';')[0]
    const secret = new TextEncoder().encode(TEST_JWT_SECRET)
    const { payload } = await jwtVerify(tokenValue, secret)

    expect(payload.auth_provider).toBe('line')
    expect(payload.line_user_id).toBe('U_test_line_user')
  })
})

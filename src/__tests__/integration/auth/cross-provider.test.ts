/**
 * @vitest-environment node
 *
 * Cross-provider account linking integration tests.
 * Verifies that upsert_auth_provider_user RPC is called with correct parameters
 * to enable email-based account linking across LINE, Google, and Apple.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { generateKeyPair, SignJWT, jwtVerify, exportPKCS8 } from 'jose'

// Mock Supabase admin client
const mockRpc = vi.fn()
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ rpc: mockRpc }),
}))

describe('Cross-Provider Account Linking', () => {
  const TEST_GOOGLE_CLIENT_ID =
    'test-google-client-id.apps.googleusercontent.com'
  const TEST_GOOGLE_CLIENT_SECRET = 'test-google-client-secret'
  const TEST_GOOGLE_CALLBACK_URL =
    'http://localhost:3000/api/auth/google/callback'
  const TEST_APPLE_CLIENT_ID = 'com.example.enjine.web'
  const TEST_APPLE_TEAM_ID = 'TEAMID1234'
  const TEST_APPLE_KEY_ID = 'KEYID12345'
  const TEST_APPLE_CALLBACK_URL =
    'http://localhost:3000/api/auth/apple/callback'
  const TEST_JWT_SECRET = 'test-jwt-secret-that-is-at-least-32-chars-long!'
  const TEST_APP_URL = 'http://localhost:3000'

  let rsaPrivateKey: CryptoKey
  let rsaPublicKey: CryptoKey
  let applePrivateKeyPem: string

  beforeEach(async () => {
    const rsaPair = await generateKeyPair('RS256')
    rsaPrivateKey = rsaPair.privateKey
    rsaPublicKey = rsaPair.publicKey

    const esPair = await generateKeyPair('ES256', { extractable: true })
    applePrivateKeyPem = await exportPKCS8(esPair.privateKey)

    // Google env
    vi.stubEnv('GOOGLE_CLIENT_ID', TEST_GOOGLE_CLIENT_ID)
    vi.stubEnv('GOOGLE_CLIENT_SECRET', TEST_GOOGLE_CLIENT_SECRET)
    vi.stubEnv('GOOGLE_CALLBACK_URL', TEST_GOOGLE_CALLBACK_URL)
    // Apple env
    vi.stubEnv('APPLE_CLIENT_ID', TEST_APPLE_CLIENT_ID)
    vi.stubEnv('APPLE_TEAM_ID', TEST_APPLE_TEAM_ID)
    vi.stubEnv('APPLE_KEY_ID', TEST_APPLE_KEY_ID)
    vi.stubEnv('APPLE_PRIVATE_KEY', applePrivateKeyPem)
    vi.stubEnv('APPLE_CALLBACK_URL', TEST_APPLE_CALLBACK_URL)
    // Common env
    vi.stubEnv('JWT_SECRET', TEST_JWT_SECRET)
    vi.stubEnv('NEXT_PUBLIC_APP_URL', TEST_APP_URL)
    vi.stubGlobal('fetch', vi.fn())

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

  // === Helper: Create Google ID Token ===
  async function createGoogleIdToken(
    nonce: string,
    overrides: Record<string, unknown> = {},
  ) {
    return new SignJWT({
      iss: 'https://accounts.google.com',
      sub: 'google-sub-123',
      aud: TEST_GOOGLE_CLIENT_ID,
      nonce,
      email: 'shared@example.com',
      email_verified: true,
      name: 'Shared User',
      picture: 'https://lh3.googleusercontent.com/photo.jpg',
      ...overrides,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-kid' })
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(rsaPrivateKey)
  }

  // === Helper: Create Apple ID Token ===
  async function createAppleIdToken(
    nonce: string,
    overrides: Record<string, unknown> = {},
  ) {
    const hashBuffer = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(nonce),
    )
    const hashedNonce = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')

    return new SignJWT({
      iss: 'https://appleid.apple.com',
      sub: 'apple-sub-456',
      aud: TEST_APPLE_CLIENT_ID,
      nonce: hashedNonce,
      nonce_supported: true,
      email: 'shared@example.com',
      email_verified: true,
      is_private_email: false,
      ...overrides,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-kid' })
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(rsaPrivateKey)
  }

  // === Helper: Mock Google token exchange ===
  function mockGoogleTokenExchange(idToken: string) {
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
  }

  // === Helper: Create Apple form data ===
  function createFormData(params: Record<string, string>): string {
    return new URLSearchParams(params).toString()
  }

  // ============================================================
  // Scenario 1: LINE→Google linking
  // A user registered via LINE (has line_user_id, same email)
  // logs in with Google → RPC links google_id to same user
  // ============================================================
  describe('LINE → Google linking', () => {
    it('should call RPC with verified email enabling account linking', async () => {
      const state = 'state-line-google'
      const nonce = 'nonce-line-google'
      const idToken = await createGoogleIdToken(nonce, {
        email: 'worker@example.com',
        email_verified: true,
      })

      mockGoogleTokenExchange(idToken)

      // RPC returns user with both line_user_id and google_id (linked)
      mockRpc.mockResolvedValue({
        data: {
          id: 'usr_LINKED_LINE_GOOGLE_001',
          company_id: 'cmp_EXISTING_001',
          line_user_id: 'U_line_existing_user',
          display_name: 'Linked User',
          avatar_url: null,
          phone_verified: true,
          phone_verified_at: '2026-03-16T00:00:00Z',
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

      // Verify RPC was called with correct provider and verified email
      expect(mockRpc).toHaveBeenCalledWith('upsert_auth_provider_user', {
        p_provider: 'google',
        p_provider_user_id: 'google-sub-123',
        p_email: 'worker@example.com',
        p_email_verified: true,
        p_display_name: 'Shared User',
        p_avatar_url: 'https://lh3.googleusercontent.com/photo.jpg',
        p_metadata: {
          email_verified: true,
          name: 'Shared User',
          picture: 'https://lh3.googleusercontent.com/photo.jpg',
        },
      })

      // Linked user has phone_verified + company → dashboard
      expect(response.status).toBe(303)
      expect(response.headers.get('location')).toContain('/dashboard')

      // JWT should contain line_user_id from the linked account
      const cookies = response.headers.getSetCookie()
      const sessionCookie = cookies.find((c: string) =>
        c.startsWith('enjine_session='),
      )
      expect(sessionCookie).toBeDefined()

      const tokenValue = sessionCookie!.split('=')[1].split(';')[0]
      const secret = new TextEncoder().encode(TEST_JWT_SECRET)
      const { payload } = await jwtVerify(tokenValue, secret)
      expect(payload.auth_provider).toBe('google')
      expect(payload.line_user_id).toBe('U_line_existing_user')
    })
  })

  // ============================================================
  // Scenario 2: LINE→Apple linking
  // ============================================================
  describe('LINE → Apple linking', () => {
    it('should call RPC with verified email enabling account linking', async () => {
      const state = 'state-line-apple'
      const nonce = 'nonce-line-apple'
      const idToken = await createAppleIdToken(nonce, {
        email: 'worker@example.com',
        email_verified: true,
      })

      // RPC returns user with line_user_id (existing) + apple linked
      mockRpc.mockResolvedValue({
        data: {
          id: 'usr_LINKED_LINE_APPLE_001',
          company_id: 'cmp_EXISTING_001',
          line_user_id: 'U_line_existing_user',
          display_name: 'Linked User',
          avatar_url: null,
          phone_verified: true,
          phone_verified_at: '2026-03-16T00:00:00Z',
          role: 'member',
        },
        error: null,
      })

      const { POST } = await import('@/app/api/auth/apple/callback/route')
      const { NextRequest } = await import('next/server')

      const formBody = createFormData({
        code: 'apple-auth-code',
        state,
        id_token: idToken,
        user: JSON.stringify({
          name: { firstName: 'Worker', lastName: 'User' },
          email: 'worker@example.com',
        }),
      })

      const request = new NextRequest(
        'http://localhost:3000/api/auth/apple/callback',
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

      // Verify RPC called with apple provider and verified email
      expect(mockRpc).toHaveBeenCalledWith('upsert_auth_provider_user', {
        p_provider: 'apple',
        p_provider_user_id: 'apple-sub-456',
        p_email: 'worker@example.com',
        p_email_verified: true,
        p_display_name: 'Worker User',
        p_avatar_url: null,
        p_metadata: {
          email_verified: true,
          is_private_email: false,
          relay_email: false,
          name_source: 'user_param',
        },
      })

      // Linked user → dashboard
      expect(response.status).toBe(303)
      expect(response.headers.get('location')).toContain('/dashboard')

      // JWT should have apple as auth_provider, and line_user_id from linked account
      const cookies = response.headers.getSetCookie()
      const sessionCookie = cookies.find((c: string) =>
        c.startsWith('enjine_session='),
      )
      const tokenValue = sessionCookie!.split('=')[1].split(';')[0]
      const secret = new TextEncoder().encode(TEST_JWT_SECRET)
      const { payload } = await jwtVerify(tokenValue, secret)
      expect(payload.auth_provider).toBe('apple')
      expect(payload.line_user_id).toBe('U_line_existing_user')
    })
  })

  // ============================================================
  // Scenario 3: Google→Apple linking
  // ============================================================
  describe('Google → Apple linking', () => {
    it('should link Apple to existing Google user via same email', async () => {
      const state = 'state-google-apple'
      const nonce = 'nonce-google-apple'
      const idToken = await createAppleIdToken(nonce, {
        email: 'dev@example.com',
        email_verified: true,
      })

      // RPC returns user originally created by Google, now linked with Apple
      mockRpc.mockResolvedValue({
        data: {
          id: 'usr_GOOGLE_ORIGIN_001',
          company_id: 'cmp_DEV_001',
          line_user_id: null,
          display_name: 'Dev User',
          avatar_url: 'https://lh3.googleusercontent.com/dev.jpg',
          phone_verified: true,
          phone_verified_at: '2026-03-16T00:00:00Z',
          role: 'admin',
        },
        error: null,
      })

      const { POST } = await import('@/app/api/auth/apple/callback/route')
      const { NextRequest } = await import('next/server')

      const formBody = createFormData({
        code: 'apple-auth-code',
        state,
        id_token: idToken,
      })

      const request = new NextRequest(
        'http://localhost:3000/api/auth/apple/callback',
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

      expect(mockRpc).toHaveBeenCalledWith('upsert_auth_provider_user', {
        p_provider: 'apple',
        p_provider_user_id: 'apple-sub-456',
        p_email: 'dev@example.com',
        p_email_verified: true,
        p_display_name: null, // No user param on 2nd+ login
        p_avatar_url: null,
        p_metadata: {
          email_verified: true,
          is_private_email: false,
          relay_email: false,
          name_source: 'fallback',
        },
      })

      expect(response.status).toBe(303)
      expect(response.headers.get('location')).toContain('/dashboard')
    })
  })

  // ============================================================
  // Scenario 4: Different emails → separate users (no linking)
  // ============================================================
  describe('Different email → no linking', () => {
    it('should create separate user when emails differ', async () => {
      const state = 'state-diff-email'
      const nonce = 'nonce-diff-email'
      const idToken = await createGoogleIdToken(nonce, {
        sub: 'google-sub-new-999',
        email: 'different@example.com',
        email_verified: true,
        name: 'Different User',
      })

      mockGoogleTokenExchange(idToken)

      // RPC returns a brand new user (no line_user_id, no company)
      mockRpc.mockResolvedValue({
        data: {
          id: 'usr_BRAND_NEW_001',
          company_id: null,
          line_user_id: null,
          display_name: 'Different User',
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

      // RPC called with the different email
      expect(mockRpc).toHaveBeenCalledWith('upsert_auth_provider_user', {
        p_provider: 'google',
        p_provider_user_id: 'google-sub-new-999',
        p_email: 'different@example.com',
        p_email_verified: true,
        p_display_name: 'Different User',
        p_avatar_url: 'https://lh3.googleusercontent.com/photo.jpg',
        p_metadata: {
          email_verified: true,
          name: 'Different User',
          picture: 'https://lh3.googleusercontent.com/photo.jpg',
        },
      })

      // New user without phone verification → register
      expect(response.status).toBe(303)
      expect(response.headers.get('location')).toContain('/auth/register')

      // JWT should have no line_user_id
      const cookies = response.headers.getSetCookie()
      const sessionCookie = cookies.find((c: string) =>
        c.startsWith('enjine_session='),
      )
      const tokenValue = sessionCookie!.split('=')[1].split(';')[0]
      const secret = new TextEncoder().encode(TEST_JWT_SECRET)
      const { payload } = await jwtVerify(tokenValue, secret)
      expect(payload.line_user_id).toBeNull()
    })
  })

  // ============================================================
  // Scenario 5: Unverified email → no linking (email passed as null)
  // ============================================================
  describe('Unverified email → no linking', () => {
    it('should pass null email when Google email_verified is false', async () => {
      const state = 'state-unverified'
      const nonce = 'nonce-unverified'
      const idToken = await createGoogleIdToken(nonce, {
        email: 'unverified@example.com',
        email_verified: false,
      })

      mockGoogleTokenExchange(idToken)

      mockRpc.mockResolvedValue({
        data: {
          id: 'usr_NO_EMAIL_001',
          company_id: null,
          line_user_id: null,
          display_name: 'Shared User',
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

      // p_email must be null — prevents linking with unverified email
      expect(mockRpc).toHaveBeenCalledWith('upsert_auth_provider_user', {
        p_provider: 'google',
        p_provider_user_id: 'google-sub-123',
        p_email: null,
        p_email_verified: false,
        p_display_name: 'Shared User',
        p_avatar_url: 'https://lh3.googleusercontent.com/photo.jpg',
        p_metadata: {
          email_verified: false,
          name: 'Shared User',
          picture: 'https://lh3.googleusercontent.com/photo.jpg',
        },
      })

      expect(response.status).toBe(303)
      expect(response.headers.get('location')).toContain('/auth/register')
    })

    it('should pass null email when Apple email_verified is false', async () => {
      const state = 'state-apple-unverified'
      const nonce = 'nonce-apple-unverified'
      const idToken = await createAppleIdToken(nonce, {
        email: 'unverified@example.com',
        email_verified: false,
      })

      mockRpc.mockResolvedValue({
        data: {
          id: 'usr_APPLE_NO_EMAIL_001',
          company_id: null,
          line_user_id: null,
          display_name: 'ユーザー',
          avatar_url: null,
          phone_verified: false,
          phone_verified_at: null,
          role: 'member',
        },
        error: null,
      })

      const { POST } = await import('@/app/api/auth/apple/callback/route')
      const { NextRequest } = await import('next/server')

      const formBody = createFormData({
        code: 'apple-auth-code',
        state,
        id_token: idToken,
      })

      const request = new NextRequest(
        'http://localhost:3000/api/auth/apple/callback',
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

      // p_email must be null for unverified Apple email
      expect(mockRpc).toHaveBeenCalledWith('upsert_auth_provider_user', {
        p_provider: 'apple',
        p_provider_user_id: 'apple-sub-456',
        p_email: null,
        p_email_verified: false,
        p_display_name: null,
        p_avatar_url: null,
        p_metadata: {
          email_verified: false,
          is_private_email: false,
          relay_email: false,
          name_source: 'fallback',
        },
      })

      expect(response.status).toBe(303)
      expect(response.headers.get('location')).toContain('/auth/register')
    })
  })
})

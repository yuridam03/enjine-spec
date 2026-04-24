/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

describe('LINE OAuth/OIDC Utilities', () => {
  const TEST_CHANNEL_ID = 'test-channel-id'
  const TEST_CHANNEL_SECRET = 'test-channel-secret-that-is-long-enough-32ch'
  const TEST_CALLBACK_URL = 'http://localhost:3000/api/auth/line/callback'
  const TEST_JWT_SECRET = 'test-jwt-secret-that-is-at-least-32-chars-long!'

  beforeEach(() => {
    vi.stubEnv('LINE_CHANNEL_ID', TEST_CHANNEL_ID)
    vi.stubEnv('LINE_CHANNEL_SECRET', TEST_CHANNEL_SECRET)
    vi.stubEnv('LINE_CALLBACK_URL', TEST_CALLBACK_URL)
    vi.stubEnv('JWT_SECRET', TEST_JWT_SECRET)
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  describe('generateAuthUrl', () => {
    it('should build correct LINE authorization URL with all params', async () => {
      const { generateAuthUrl } = await import('@/lib/auth/line')
      const state = 'test-state-123'
      const nonce = 'test-nonce-456'

      const url = generateAuthUrl(state, nonce)
      const parsed = new URL(url)

      expect(parsed.origin + parsed.pathname).toBe(
        'https://access.line.me/oauth2/v2.1/authorize',
      )
      expect(parsed.searchParams.get('response_type')).toBe('code')
      expect(parsed.searchParams.get('client_id')).toBe(TEST_CHANNEL_ID)
      expect(parsed.searchParams.get('redirect_uri')).toBe(TEST_CALLBACK_URL)
      expect(parsed.searchParams.get('state')).toBe(state)
      expect(parsed.searchParams.get('scope')).toBe('profile openid')
      expect(parsed.searchParams.get('nonce')).toBe(nonce)
    })
  })

  describe('unlink context signing', () => {
    it('should sign and verify an unlink context', async () => {
      const {
        signLineUnlinkContext,
        verifyLineUnlinkContext,
      } = await import('@/lib/auth/line')

      const token = await signLineUnlinkContext({
        userId: 'usr_context',
        expectedLineUserId: 'U_context',
        authProvider: 'google',
        returnTo: 'profile',
      })

      await expect(verifyLineUnlinkContext(token)).resolves.toEqual({
        userId: 'usr_context',
        expectedLineUserId: 'U_context',
        authProvider: 'google',
        returnTo: 'profile',
      })
    })

    it('should reject a tampered unlink context token', async () => {
      const {
        signLineUnlinkContext,
        verifyLineUnlinkContext,
      } = await import('@/lib/auth/line')

      const token = await signLineUnlinkContext({
        userId: 'usr_context',
        expectedLineUserId: 'U_context',
        authProvider: 'line',
        returnTo: 'login',
      })

      const tamperedToken = `${token.slice(0, -1)}x`
      await expect(verifyLineUnlinkContext(tamperedToken)).resolves.toBeNull()
    })
  })

  describe('link context signing', () => {
    it('should sign and verify a link context', async () => {
      const { signLineLinkContext, verifyLineLinkContext } = await import(
        '@/lib/auth/line'
      )

      const token = await signLineLinkContext({
        userId: 'usr_link_context',
        authProvider: 'google',
      })

      await expect(verifyLineLinkContext(token)).resolves.toEqual({
        userId: 'usr_link_context',
        authProvider: 'google',
      })
    })

    it('should reject a tampered link context token', async () => {
      const { signLineLinkContext, verifyLineLinkContext } = await import(
        '@/lib/auth/line'
      )

      const token = await signLineLinkContext({
        userId: 'usr_link_context',
        authProvider: 'apple',
      })

      const tamperedToken = `${token.slice(0, -1)}x`
      await expect(verifyLineLinkContext(tamperedToken)).resolves.toBeNull()
    })
  })

  describe('exchangeCodeForToken', () => {
    it('should send POST with application/x-www-form-urlencoded', async () => {
      const mockResponse = {
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'test-access-token',
            token_type: 'Bearer',
            refresh_token: 'test-refresh-token',
            expires_in: 2592000,
            scope: 'profile openid',
            id_token: 'test-id-token',
          }),
      }
      vi.mocked(fetch).mockResolvedValue(mockResponse as Response)

      const { exchangeCodeForToken } = await import('@/lib/auth/line')
      await exchangeCodeForToken('auth-code-123')

      expect(fetch).toHaveBeenCalledTimes(1)
      const [url, options] = vi.mocked(fetch).mock.calls[0]
      expect(url).toBe('https://api.line.me/oauth2/v2.1/token')
      expect(options?.method).toBe('POST')

      const headers = options?.headers as Record<string, string>
      expect(headers['Content-Type']).toBe('application/x-www-form-urlencoded')

      const body = options?.body as string
      expect(body).toContain('grant_type=authorization_code')
      expect(body).toContain(`code=auth-code-123`)
      expect(body).toContain(`client_id=${TEST_CHANNEL_ID}`)
      expect(body).toContain(`client_secret=${TEST_CHANNEL_SECRET}`)
      expect(body).toContain(
        `redirect_uri=${encodeURIComponent(TEST_CALLBACK_URL)}`,
      )
    })

    it('should throw on 4xx error without retry', async () => {
      vi.mocked(fetch).mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        text: () => Promise.resolve('invalid grant'),
      } as Response)

      const { exchangeCodeForToken } = await import('@/lib/auth/line')
      await expect(exchangeCodeForToken('bad-code')).rejects.toThrow()
      expect(fetch).toHaveBeenCalledTimes(1) // No retry for 4xx
    })
  })

  describe('verifyIdToken', () => {
    it('should verify a valid id_token with correct nonce', async () => {
      const { SignJWT } = await import('jose')
      const secret = new TextEncoder().encode(TEST_CHANNEL_SECRET)
      const nonce = 'test-nonce-789'

      const idToken = await new SignJWT({
        iss: 'https://access.line.me',
        sub: 'U1234567890abcdef',
        aud: TEST_CHANNEL_ID,
        nonce,
        name: 'Test User',
        picture: 'https://example.com/pic.jpg',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(secret)

      const { verifyIdToken } = await import('@/lib/auth/line')
      const payload = await verifyIdToken(idToken, nonce)

      expect(payload.sub).toBe('U1234567890abcdef')
      expect(payload.iss).toBe('https://access.line.me')
      expect(payload.aud).toBe(TEST_CHANNEL_ID)
      expect(payload.nonce).toBe(nonce)
      expect(payload.name).toBe('Test User')
      expect(payload.picture).toBe('https://example.com/pic.jpg')
    })

    it('should reject id_token with wrong nonce', async () => {
      const { SignJWT } = await import('jose')
      const secret = new TextEncoder().encode(TEST_CHANNEL_SECRET)

      const idToken = await new SignJWT({
        iss: 'https://access.line.me',
        sub: 'U1234567890abcdef',
        aud: TEST_CHANNEL_ID,
        nonce: 'correct-nonce',
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(secret)

      const { verifyIdToken } = await import('@/lib/auth/line')
      await expect(verifyIdToken(idToken, 'wrong-nonce')).rejects.toThrow(
        'nonce',
      )
    })

    it('should reject id_token with wrong issuer', async () => {
      const { SignJWT } = await import('jose')
      const secret = new TextEncoder().encode(TEST_CHANNEL_SECRET)
      const nonce = 'test-nonce'

      const idToken = await new SignJWT({
        iss: 'https://wrong-issuer.com',
        sub: 'U1234567890abcdef',
        aud: TEST_CHANNEL_ID,
        nonce,
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(secret)

      const { verifyIdToken } = await import('@/lib/auth/line')
      await expect(verifyIdToken(idToken, nonce)).rejects.toThrow()
    })

    it('should reject expired id_token', async () => {
      const { SignJWT } = await import('jose')
      const secret = new TextEncoder().encode(TEST_CHANNEL_SECRET)
      const nonce = 'test-nonce'

      const idToken = await new SignJWT({
        iss: 'https://access.line.me',
        sub: 'U1234567890abcdef',
        aud: TEST_CHANNEL_ID,
        nonce,
      })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
        .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
        .sign(secret)

      const { verifyIdToken } = await import('@/lib/auth/line')
      await expect(verifyIdToken(idToken, nonce)).rejects.toThrow()
    })
  })

  describe('getProfile', () => {
    it('should fetch profile with Bearer token', async () => {
      const mockProfile = {
        userId: 'U1234567890abcdef',
        displayName: 'Test User',
        pictureUrl: 'https://example.com/pic.jpg',
        statusMessage: 'Hello',
      }
      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockProfile),
      } as Response)

      const { getProfile } = await import('@/lib/auth/line')
      const profile = await getProfile('test-access-token')

      expect(profile).toEqual(mockProfile)
      expect(fetch).toHaveBeenCalledTimes(1)
      const [url, options] = vi.mocked(fetch).mock.calls[0]
      expect(url).toBe('https://api.line.me/v2/profile')
      const headers = options?.headers as Record<string, string>
      expect(headers['Authorization']).toBe('Bearer test-access-token')
    })

    it('should handle profile without pictureUrl', async () => {
      const mockProfile = {
        userId: 'U1234567890abcdef',
        displayName: 'No Pic User',
      }
      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockProfile),
      } as Response)

      const { getProfile } = await import('@/lib/auth/line')
      const profile = await getProfile('test-access-token')

      expect(profile.userId).toBe('U1234567890abcdef')
      expect(profile.displayName).toBe('No Pic User')
      expect(profile.pictureUrl).toBeUndefined()
    })
  })

  describe('fetchWithRetry', () => {
    it('should retry on 5xx errors up to 3 times', async () => {
      vi.mocked(fetch)
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          statusText: 'Internal Server Error',
          text: () => Promise.resolve('server error'),
        } as Response)
        .mockResolvedValueOnce({
          ok: false,
          status: 502,
          statusText: 'Bad Gateway',
          text: () => Promise.resolve('bad gateway'),
        } as Response)
        .mockResolvedValueOnce({
          ok: false,
          status: 503,
          statusText: 'Service Unavailable',
          text: () => Promise.resolve('unavailable'),
        } as Response)

      const { fetchWithRetry } = await import('@/lib/auth/line')
      const response = await fetchWithRetry(
        'https://api.example.com',
        {},
        3,
        0,
      )

      expect(response.ok).toBe(false)
      expect(response.status).toBe(503)
      // 1 initial + 2 retries = 3 total calls
      expect(fetch).toHaveBeenCalledTimes(3)
    })

    it('should not retry on 4xx errors', async () => {
      vi.mocked(fetch).mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        text: () => Promise.resolve('bad request'),
      } as Response)

      const { fetchWithRetry } = await import('@/lib/auth/line')
      const response = await fetchWithRetry(
        'https://api.example.com',
        {},
        3,
        0,
      )

      expect(response.status).toBe(400)
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    it('should return response on success after retries', async () => {
      vi.mocked(fetch)
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          statusText: 'Internal Server Error',
          text: () => Promise.resolve('error'),
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ success: true }),
        } as Response)

      const { fetchWithRetry } = await import('@/lib/auth/line')
      const response = await fetchWithRetry(
        'https://api.example.com',
        {},
        3,
        0,
      )

      expect(response.ok).toBe(true)
      expect(fetch).toHaveBeenCalledTimes(2)
    })

    it('should retry on network errors (fetch throws)', async () => {
      vi.mocked(fetch)
        .mockRejectedValueOnce(new Error('Network error'))
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ success: true }),
        } as Response)

      const { fetchWithRetry } = await import('@/lib/auth/line')
      const response = await fetchWithRetry(
        'https://api.example.com',
        {},
        3,
        0,
      )

      expect(response.ok).toBe(true)
      expect(fetch).toHaveBeenCalledTimes(3)
    })

    it('should throw after all network error retries exhausted', async () => {
      vi.mocked(fetch)
        .mockRejectedValueOnce(new Error('Network error 1'))
        .mockRejectedValueOnce(new Error('Network error 2'))
        .mockRejectedValueOnce(new Error('Network error 3'))

      const { fetchWithRetry } = await import('@/lib/auth/line')
      await expect(
        fetchWithRetry('https://api.example.com', {}, 3, 0),
      ).rejects.toThrow('Network error 3')
      expect(fetch).toHaveBeenCalledTimes(3)
    })
  })
})

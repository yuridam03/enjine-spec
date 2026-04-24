/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

describe('Google OAuth Utilities', () => {
  const TEST_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com'
  const TEST_CLIENT_SECRET = 'test-google-client-secret'
  const TEST_CALLBACK_URL = 'http://localhost:3000/api/auth/google/callback'

  beforeEach(() => {
    vi.stubEnv('GOOGLE_CLIENT_ID', TEST_CLIENT_ID)
    vi.stubEnv('GOOGLE_CLIENT_SECRET', TEST_CLIENT_SECRET)
    vi.stubEnv('GOOGLE_CALLBACK_URL', TEST_CALLBACK_URL)
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  describe('generateGoogleAuthUrl', () => {
    it('should build correct Google authorization URL with all params', async () => {
      const { generateGoogleAuthUrl } = await import('@/lib/auth/google')
      const state = 'test-state-123'
      const nonce = 'test-nonce-456'

      const url = generateGoogleAuthUrl(state, nonce)
      const parsed = new URL(url)

      expect(parsed.origin + parsed.pathname).toBe(
        'https://accounts.google.com/o/oauth2/v2/auth',
      )
      expect(parsed.searchParams.get('response_type')).toBe('code')
      expect(parsed.searchParams.get('client_id')).toBe(TEST_CLIENT_ID)
      expect(parsed.searchParams.get('redirect_uri')).toBe(TEST_CALLBACK_URL)
      expect(parsed.searchParams.get('state')).toBe(state)
      expect(parsed.searchParams.get('scope')).toBe('openid email profile')
      expect(parsed.searchParams.get('nonce')).toBe(nonce)
    })

    it('should throw if GOOGLE_CLIENT_ID is not set', async () => {
      vi.stubEnv('GOOGLE_CLIENT_ID', '')
      const { generateGoogleAuthUrl } = await import('@/lib/auth/google')
      expect(() => generateGoogleAuthUrl('state', 'nonce')).toThrow(
        'GOOGLE_CLIENT_ID',
      )
    })
  })

  describe('exchangeGoogleCode', () => {
    it('should send POST with application/x-www-form-urlencoded', async () => {
      const mockResponse = {
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'test-access-token',
            id_token: 'test-id-token',
            expires_in: 3600,
            token_type: 'Bearer',
            scope: 'openid email profile',
          }),
      }
      vi.mocked(fetch).mockResolvedValue(mockResponse as Response)

      const { exchangeGoogleCode } = await import('@/lib/auth/google')
      await exchangeGoogleCode('auth-code-123')

      expect(fetch).toHaveBeenCalledTimes(1)
      const [url, options] = vi.mocked(fetch).mock.calls[0]
      expect(url).toBe('https://oauth2.googleapis.com/token')
      expect(options?.method).toBe('POST')

      const headers = options?.headers as Record<string, string>
      expect(headers['Content-Type']).toBe('application/x-www-form-urlencoded')

      const body = options?.body as string
      expect(body).toContain('grant_type=authorization_code')
      expect(body).toContain('code=auth-code-123')
      expect(body).toContain(`client_id=${encodeURIComponent(TEST_CLIENT_ID)}`)
      expect(body).toContain(`client_secret=${TEST_CLIENT_SECRET}`)
      expect(body).toContain(
        `redirect_uri=${encodeURIComponent(TEST_CALLBACK_URL)}`,
      )
    })

    it('should throw on error response', async () => {
      vi.mocked(fetch).mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        text: () => Promise.resolve('invalid_grant'),
      } as Response)

      const { exchangeGoogleCode } = await import('@/lib/auth/google')
      await expect(exchangeGoogleCode('bad-code')).rejects.toThrow(
        'Google token exchange failed',
      )
      expect(fetch).toHaveBeenCalledTimes(1) // No retry for 4xx
    })
  })

  describe('verifyGoogleIdToken', () => {
    it('should verify a valid id_token with correct nonce (mocked JWKS)', async () => {
      // For unit tests, we mock createRemoteJWKSet since we can't hit Google's JWKS
      const { SignJWT, exportJWK, generateKeyPair } = await import('jose')
      const { privateKey, publicKey } = await generateKeyPair('RS256')
      const publicJwk = await exportJWK(publicKey)
      publicJwk.kid = 'test-kid'

      const nonce = 'test-nonce-789'
      const idToken = await new SignJWT({
        iss: 'https://accounts.google.com',
        sub: '123456789012345678901',
        aud: TEST_CLIENT_ID,
        nonce,
        email: 'test@example.com',
        email_verified: true,
        name: 'Test User',
        picture: 'https://lh3.googleusercontent.com/photo.jpg',
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'test-kid' })
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(privateKey)

      // Mock the jose module to use our test key
      vi.doMock('jose', async () => {
        const actual = await vi.importActual('jose')
        return {
          ...actual,
          createRemoteJWKSet: () => {
            // Return a function that returns our public key
            return async () => publicKey
          },
        }
      })

      const { verifyGoogleIdToken } = await import('@/lib/auth/google')
      const payload = await verifyGoogleIdToken(idToken, nonce)

      expect(payload.sub).toBe('123456789012345678901')
      expect(payload.iss).toBe('https://accounts.google.com')
      expect(payload.email).toBe('test@example.com')
      expect(payload.email_verified).toBe(true)
      expect(payload.name).toBe('Test User')
      expect(payload.nonce).toBe(nonce)
    })

    it('should reject id_token with wrong nonce', async () => {
      const { SignJWT, generateKeyPair } = await import('jose')
      const { privateKey, publicKey } = await generateKeyPair('RS256')

      const idToken = await new SignJWT({
        iss: 'https://accounts.google.com',
        sub: '123456789012345678901',
        aud: TEST_CLIENT_ID,
        nonce: 'correct-nonce',
        email: 'test@example.com',
        email_verified: true,
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'test-kid' })
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(privateKey)

      vi.doMock('jose', async () => {
        const actual = await vi.importActual('jose')
        return {
          ...actual,
          createRemoteJWKSet: () => async () => publicKey,
        }
      })

      const { verifyGoogleIdToken } = await import('@/lib/auth/google')
      await expect(
        verifyGoogleIdToken(idToken, 'wrong-nonce'),
      ).rejects.toThrow('nonce')
    })

    it('should reject id_token with missing nonce', async () => {
      const { SignJWT, generateKeyPair } = await import('jose')
      const { privateKey, publicKey } = await generateKeyPair('RS256')

      const idToken = await new SignJWT({
        iss: 'https://accounts.google.com',
        sub: '123456789012345678901',
        aud: TEST_CLIENT_ID,
        // no nonce
        email: 'test@example.com',
        email_verified: true,
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'test-kid' })
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(privateKey)

      vi.doMock('jose', async () => {
        const actual = await vi.importActual('jose')
        return {
          ...actual,
          createRemoteJWKSet: () => async () => publicKey,
        }
      })

      const { verifyGoogleIdToken } = await import('@/lib/auth/google')
      await expect(
        verifyGoogleIdToken(idToken, 'expected-nonce'),
      ).rejects.toThrow('nonce')
    })

    it('should accept accounts.google.com issuer (without https://)', async () => {
      const { SignJWT, generateKeyPair } = await import('jose')
      const { privateKey, publicKey } = await generateKeyPair('RS256')
      const nonce = 'test-nonce'

      const idToken = await new SignJWT({
        iss: 'accounts.google.com', // Without https://
        sub: '123456789012345678901',
        aud: TEST_CLIENT_ID,
        nonce,
        email: 'test@example.com',
        email_verified: true,
      })
        .setProtectedHeader({ alg: 'RS256', kid: 'test-kid' })
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(privateKey)

      vi.doMock('jose', async () => {
        const actual = await vi.importActual('jose')
        return {
          ...actual,
          createRemoteJWKSet: () => async () => publicKey,
        }
      })

      const { verifyGoogleIdToken } = await import('@/lib/auth/google')
      const payload = await verifyGoogleIdToken(idToken, nonce)
      expect(payload.iss).toBe('accounts.google.com')
    })
  })
})

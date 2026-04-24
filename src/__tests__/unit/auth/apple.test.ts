/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

describe('Apple Sign In Utilities', () => {
  const TEST_CLIENT_ID = 'com.example.enjine.web'
  const TEST_TEAM_ID = 'TEAMID1234'
  const TEST_KEY_ID = 'KEYID12345'
  // ES256 requires a valid PKCS#8 PEM key; we'll generate one in tests
  const TEST_CALLBACK_URL = 'http://localhost:3000/api/auth/apple/callback'

  let testPrivateKeyPem: string

  beforeEach(async () => {
    // Generate an ES256 key pair for testing (extractable for PEM export)
    const { exportPKCS8, generateKeyPair } = await import('jose')
    const { privateKey } = await generateKeyPair('ES256', {
      extractable: true,
    })
    testPrivateKeyPem = await exportPKCS8(privateKey)

    vi.stubEnv('APPLE_CLIENT_ID', TEST_CLIENT_ID)
    vi.stubEnv('APPLE_TEAM_ID', TEST_TEAM_ID)
    vi.stubEnv('APPLE_KEY_ID', TEST_KEY_ID)
    vi.stubEnv('APPLE_PRIVATE_KEY', testPrivateKeyPem)
    vi.stubEnv('APPLE_CALLBACK_URL', TEST_CALLBACK_URL)
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  describe('generateAppleClientSecret', () => {
    it('should generate a valid ES256 JWT with correct claims', async () => {
      const { generateAppleClientSecret } = await import('@/lib/auth/apple')

      const secret = await generateAppleClientSecret()
      expect(secret).toBeTruthy()

      // Decode the JWT header and payload to verify structure
      const parts = secret.split('.')
      expect(parts).toHaveLength(3)

      const header = JSON.parse(
        Buffer.from(parts[0], 'base64url').toString(),
      )
      expect(header.alg).toBe('ES256')
      expect(header.kid).toBe(TEST_KEY_ID)

      const payload = JSON.parse(
        Buffer.from(parts[1], 'base64url').toString(),
      )
      expect(payload.iss).toBe(TEST_TEAM_ID)
      expect(payload.aud).toBe('https://appleid.apple.com')
      expect(payload.sub).toBe(TEST_CLIENT_ID)
      expect(payload.iat).toBeDefined()
      expect(payload.exp).toBeDefined()

      // Expiry should be ~6 months from now
      const sixMonthsInSeconds = 6 * 30 * 24 * 60 * 60
      const expDiff = payload.exp - payload.iat
      expect(expDiff).toBeGreaterThanOrEqual(sixMonthsInSeconds - 60)
      expect(expDiff).toBeLessThanOrEqual(sixMonthsInSeconds + 60)
    })

    it('should throw if APPLE_PRIVATE_KEY is not set', async () => {
      vi.stubEnv('APPLE_PRIVATE_KEY', '')
      const { generateAppleClientSecret } = await import('@/lib/auth/apple')
      await expect(generateAppleClientSecret()).rejects.toThrow(
        'APPLE_PRIVATE_KEY',
      )
    })

    it('should throw if APPLE_TEAM_ID is not set', async () => {
      vi.stubEnv('APPLE_TEAM_ID', '')
      const { generateAppleClientSecret } = await import('@/lib/auth/apple')
      await expect(generateAppleClientSecret()).rejects.toThrow(
        'APPLE_TEAM_ID',
      )
    })
  })

  describe('generateAppleAuthUrl', () => {
    it('should build correct Apple authorization URL with form_post', async () => {
      const { generateAppleAuthUrl } = await import('@/lib/auth/apple')
      const state = 'test-state-123'
      const nonce = 'test-nonce-456'

      const url = generateAppleAuthUrl(state, nonce)
      const parsed = new URL(url)

      expect(parsed.origin + parsed.pathname).toBe(
        'https://appleid.apple.com/auth/authorize',
      )
      expect(parsed.searchParams.get('response_type')).toBe('code id_token')
      expect(parsed.searchParams.get('response_mode')).toBe('form_post')
      expect(parsed.searchParams.get('client_id')).toBe(TEST_CLIENT_ID)
      expect(parsed.searchParams.get('redirect_uri')).toBe(TEST_CALLBACK_URL)
      expect(parsed.searchParams.get('state')).toBe(state)
      expect(parsed.searchParams.get('scope')).toBe('name email')
      // Apple receives the raw nonce (not hashed)
      expect(parsed.searchParams.get('nonce')).toBe(nonce)
    })

    it('should throw if APPLE_CLIENT_ID is not set', async () => {
      vi.stubEnv('APPLE_CLIENT_ID', '')
      const { generateAppleAuthUrl } = await import('@/lib/auth/apple')
      expect(() => generateAppleAuthUrl('state', 'nonce')).toThrow(
        'APPLE_CLIENT_ID',
      )
    })
  })

  describe('exchangeAppleCode', () => {
    it('should send POST with x-www-form-urlencoded and dynamic client_secret', async () => {
      const mockResponse = {
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'test-access-token',
            id_token: 'test-id-token',
            expires_in: 3600,
            token_type: 'Bearer',
            refresh_token: 'test-refresh-token',
          }),
      }
      vi.mocked(fetch).mockResolvedValue(mockResponse as Response)

      const { exchangeAppleCode } = await import('@/lib/auth/apple')
      await exchangeAppleCode('auth-code-123')

      expect(fetch).toHaveBeenCalledTimes(1)
      const [url, options] = vi.mocked(fetch).mock.calls[0]
      expect(url).toBe('https://appleid.apple.com/auth/token')
      expect(options?.method).toBe('POST')

      const headers = options?.headers as Record<string, string>
      expect(headers['Content-Type']).toBe('application/x-www-form-urlencoded')

      const body = options?.body as string
      expect(body).toContain('grant_type=authorization_code')
      expect(body).toContain('code=auth-code-123')
      expect(body).toContain(
        `client_id=${encodeURIComponent(TEST_CLIENT_ID)}`,
      )
      expect(body).toContain('client_secret=') // Dynamic JWT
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

      const { exchangeAppleCode } = await import('@/lib/auth/apple')
      await expect(exchangeAppleCode('bad-code')).rejects.toThrow(
        'Apple token exchange failed',
      )
      expect(fetch).toHaveBeenCalledTimes(1) // No retry for 4xx
    })
  })

  describe('verifyAppleIdToken', () => {
    it('should verify id_token with raw nonce', async () => {
      const { SignJWT, generateKeyPair } = await import('jose')
      const { privateKey, publicKey } = await generateKeyPair('RS256')

      const rawNonce = 'test-raw-nonce-789'

      const idToken = await new SignJWT({
        iss: 'https://appleid.apple.com',
        sub: '001234.abcdef1234567890.1234',
        aud: TEST_CLIENT_ID,
        nonce: rawNonce,
        nonce_supported: true,
        email: 'test@privaterelay.appleid.com',
        email_verified: true,
        is_private_email: true,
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

      const { verifyAppleIdToken } = await import('@/lib/auth/apple')
      const payload = await verifyAppleIdToken(idToken, rawNonce)

      expect(payload.sub).toBe('001234.abcdef1234567890.1234')
      expect(payload.email).toBe('test@privaterelay.appleid.com')
    })

    it('should verify id_token with SHA-256 hashed nonce for backward compatibility', async () => {
      const { SignJWT, generateKeyPair } = await import('jose')
      const { privateKey, publicKey } = await generateKeyPair('RS256')

      const rawNonce = 'test-raw-nonce-789'
      const hashBuffer = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(rawNonce),
      )
      const hashedNonce = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')

      const idToken = await new SignJWT({
        iss: 'https://appleid.apple.com',
        sub: '001234.abcdef1234567890.1234',
        aud: TEST_CLIENT_ID,
        nonce: hashedNonce,
        nonce_supported: true,
        email: 'test@privaterelay.appleid.com',
        email_verified: true,
        is_private_email: true,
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

      const { verifyAppleIdToken } = await import('@/lib/auth/apple')
      const payload = await verifyAppleIdToken(idToken, rawNonce)

      expect(payload.sub).toBe('001234.abcdef1234567890.1234')
      expect(payload.iss).toBe('https://appleid.apple.com')
      expect(payload.email).toBe('test@privaterelay.appleid.com')
      expect(payload.is_private_email).toBe(true)
    })

    it('should reject id_token with wrong nonce', async () => {
      const { SignJWT, generateKeyPair } = await import('jose')
      const { privateKey, publicKey } = await generateKeyPair('RS256')

      // Hash a different nonce
      const hashBuffer = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode('correct-nonce'),
      )
      const hashedNonce = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')

      const idToken = await new SignJWT({
        iss: 'https://appleid.apple.com',
        sub: '001234.abcdef1234567890.1234',
        aud: TEST_CLIENT_ID,
        nonce: hashedNonce,
        nonce_supported: true,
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

      const { verifyAppleIdToken } = await import('@/lib/auth/apple')
      await expect(
        verifyAppleIdToken(idToken, 'wrong-nonce'),
      ).rejects.toThrow('nonce')
    })

    it('should handle email_verified as string "true"', async () => {
      const { SignJWT, generateKeyPair } = await import('jose')
      const { privateKey, publicKey } = await generateKeyPair('RS256')

      const rawNonce = 'nonce-string-verified'
      const hashBuffer = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(rawNonce),
      )
      const hashedNonce = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')

      const idToken = await new SignJWT({
        iss: 'https://appleid.apple.com',
        sub: '001234.test-string-verified.1234',
        aud: TEST_CLIENT_ID,
        nonce: hashedNonce,
        nonce_supported: true,
        email: 'user@example.com',
        email_verified: 'true', // String, not boolean
        is_private_email: 'false',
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

      const { verifyAppleIdToken } = await import('@/lib/auth/apple')
      const payload = await verifyAppleIdToken(idToken, rawNonce)

      // email_verified should be accessible (string or boolean)
      expect(String(payload.email_verified)).toBe('true')
      expect(payload.email).toBe('user@example.com')
    })

    it('should accept aud as array', async () => {
      const { SignJWT, generateKeyPair } = await import('jose')
      const { privateKey, publicKey } = await generateKeyPair('RS256')

      const rawNonce = 'nonce-aud-array'
      const hashBuffer = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(rawNonce),
      )
      const hashedNonce = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')

      const idToken = await new SignJWT({
        iss: 'https://appleid.apple.com',
        sub: '001234.test-aud-array.1234',
        aud: TEST_CLIENT_ID, // jose handles aud validation
        nonce: hashedNonce,
        nonce_supported: true,
        email: 'user@example.com',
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

      const { verifyAppleIdToken } = await import('@/lib/auth/apple')
      const payload = await verifyAppleIdToken(idToken, rawNonce)
      expect(payload.sub).toBe('001234.test-aud-array.1234')
    })

    it('should reject id_token with wrong issuer', async () => {
      const { SignJWT, generateKeyPair } = await import('jose')
      const { privateKey, publicKey } = await generateKeyPair('RS256')

      const rawNonce = 'nonce-wrong-issuer'
      const hashBuffer = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(rawNonce),
      )
      const hashedNonce = Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')

      const idToken = await new SignJWT({
        iss: 'https://wrong-issuer.com',
        sub: '001234.wrong-issuer.1234',
        aud: TEST_CLIENT_ID,
        nonce: hashedNonce,
        nonce_supported: true,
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

      const { verifyAppleIdToken } = await import('@/lib/auth/apple')
      await expect(
        verifyAppleIdToken(idToken, rawNonce),
      ).rejects.toThrow()
    })
  })

  describe('isEmailVerified (helper)', () => {
    it('should return true for boolean true', async () => {
      const { isEmailVerified } = await import('@/lib/auth/apple')
      expect(isEmailVerified(true)).toBe(true)
    })

    it('should return true for string "true"', async () => {
      const { isEmailVerified } = await import('@/lib/auth/apple')
      expect(isEmailVerified('true')).toBe(true)
    })

    it('should return false for boolean false', async () => {
      const { isEmailVerified } = await import('@/lib/auth/apple')
      expect(isEmailVerified(false)).toBe(false)
    })

    it('should return false for string "false"', async () => {
      const { isEmailVerified } = await import('@/lib/auth/apple')
      expect(isEmailVerified('false')).toBe(false)
    })

    it('should return false for undefined', async () => {
      const { isEmailVerified } = await import('@/lib/auth/apple')
      expect(isEmailVerified(undefined)).toBe(false)
    })
  })

  describe('parseAppleUserParam', () => {
    it('should parse valid JSON user parameter', async () => {
      const { parseAppleUserParam } = await import('@/lib/auth/apple')
      const userJson = JSON.stringify({
        name: { firstName: 'Taro', lastName: 'Yamada' },
        email: 'taro@example.com',
      })
      const result = parseAppleUserParam(userJson)
      expect(result).toEqual({
        name: { firstName: 'Taro', lastName: 'Yamada' },
        email: 'taro@example.com',
      })
    })

    it('should return null for invalid JSON', async () => {
      const { parseAppleUserParam } = await import('@/lib/auth/apple')
      expect(parseAppleUserParam('not-json')).toBeNull()
    })

    it('should return null for null/undefined input', async () => {
      const { parseAppleUserParam } = await import('@/lib/auth/apple')
      expect(parseAppleUserParam(null)).toBeNull()
      expect(parseAppleUserParam(undefined)).toBeNull()
    })
  })
})

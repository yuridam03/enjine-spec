/**
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignJWT } from 'jose'
import { NextRequest } from 'next/server'

const mockUserSelect = vi.fn()
const mockUserSelectEq = vi.fn()
const mockUserSingle = vi.fn()
const mockProviderSelect = vi.fn()
const mockProviderEqUser = vi.fn()
const mockProviderEqProvider = vi.fn()
const mockProviderMaybeSingle = vi.fn()
const mockUpdate = vi.fn()
const mockUpdateEq = vi.fn()
const mockFrom = vi.fn()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}))

vi.mock('@/lib/auth/rate-limit', () => ({
  checkRateLimit: vi.fn().mockReturnValue(true),
  getClientIp: vi.fn().mockReturnValue('127.0.0.1'),
}))

describe('LINE unlink callback flow', () => {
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

    mockUserSelect.mockReset()
    mockUserSelectEq.mockReset()
    mockUserSingle.mockReset()
    mockProviderSelect.mockReset()
    mockProviderEqUser.mockReset()
    mockProviderEqProvider.mockReset()
    mockProviderMaybeSingle.mockReset()
    mockUpdate.mockReset()
    mockUpdateEq.mockReset()
    mockFrom.mockReset()

    mockFrom.mockImplementation((table: string) => {
      if (table === 'users') {
        return {
          select: mockUserSelect,
          update: mockUpdate,
        }
      }

      if (table === 'user_auth_providers') {
        return {
          select: mockProviderSelect,
        }
      }

      throw new Error(`Unexpected table: ${table}`)
    })
    mockUserSelect.mockReturnValue({ eq: mockUserSelectEq })
    mockUserSelectEq.mockReturnValue({ single: mockUserSingle })
    mockProviderSelect.mockReturnValue({ eq: mockProviderEqUser })
    mockProviderEqUser.mockReturnValue({ eq: mockProviderEqProvider })
    mockProviderEqProvider.mockReturnValue({
      maybeSingle: mockProviderMaybeSingle,
    })
    mockUpdate.mockReturnValue({ eq: mockUpdateEq })
    mockUpdateEq.mockResolvedValue({ error: null })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  async function createValidIdToken(nonce: string, sub: string) {
    const secret = new TextEncoder().encode(TEST_CHANNEL_SECRET)
    return new SignJWT({
      iss: 'https://access.line.me',
      sub,
      aud: TEST_CHANNEL_ID,
      nonce,
      name: 'Test User',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(secret)
  }

  async function createSignedUnlinkContext(context: {
    userId: string
    expectedLineUserId: string
    authProvider: 'line' | 'google' | 'apple'
    returnTo: 'login' | 'profile'
  }) {
    const { signLineUnlinkContext } = await import('@/lib/auth/line')
    return signLineUnlinkContext(context)
  }

  function createCallbackRequest(options: {
    state?: string
    nonce?: string
    context: string
  }) {
    const state = options.state ?? 'state-unlink'
    const nonce = options.nonce ?? 'nonce-unlink'

    return new NextRequest(
      `http://localhost:3000/api/auth/line/callback?code=test-code&state=${state}`,
      {
        headers: {
          cookie: [
            `line_oauth_state=${state}`,
            `line_oauth_nonce=${nonce}`,
            'line_oauth_intent=unlink',
            `line_oauth_unlink_context=${options.context}`,
            'enjine_session=existing-session-token',
          ].join('; '),
        },
      },
    )
  }

  it('deauthorizes LINE, disables notifications, and clears app session for LINE-auth users', async () => {
    const state = 'state-line-unlink'
    const nonce = 'nonce-line-unlink'
    const lineUserId = 'U_line_user'
    const idToken = await createValidIdToken(nonce, lineUserId)

    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'user-access-token',
            token_type: 'Bearer',
            refresh_token: 'unused',
            expires_in: 2592000,
            scope: 'profile openid',
            id_token: idToken,
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            userId: lineUserId,
            displayName: 'Linked User',
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'channel-access-token',
            token_type: 'Bearer',
            expires_in: 900,
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve(''),
      } as Response)

    mockUserSingle.mockResolvedValue({
      data: { line_user_id: lineUserId },
      error: null,
    })
    mockProviderMaybeSingle.mockResolvedValue({
      data: { provider_user_id: lineUserId },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const response = await GET(
      createCallbackRequest({
        state,
        nonce,
        context: await createSignedUnlinkContext({
          userId: 'usr_line_only',
          expectedLineUserId: lineUserId,
          authProvider: 'line',
          returnTo: 'login',
        }),
      }),
    )

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/auth/login?notice=line_unlinked',
    )

    expect(mockUpdate).toHaveBeenCalledWith({
      line_notification_enabled: false,
    })
    expect(mockUpdateEq).toHaveBeenCalledWith('id', 'usr_line_only')

    const fetchCalls = vi.mocked(fetch).mock.calls
    expect(fetchCalls[2]?.[0]).toBe('https://api.line.me/oauth2/v3/token')
    expect(fetchCalls[3]?.[0]).toBe('https://api.line.me/user/v1/deauthorize')
    expect(fetchCalls[3]?.[1]).toMatchObject({
      method: 'POST',
      headers: {
        Authorization: 'Bearer channel-access-token',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'userAccessToken=user-access-token',
    })

    const cookies = response.headers.getSetCookie()
    expect(
      cookies.some((cookie) => cookie.startsWith('enjine_session=;')),
    ).toBe(true)
    expect(
      cookies.some((cookie) => cookie.startsWith('line_oauth_intent=;')),
    ).toBe(true)
    expect(
      cookies.some((cookie) =>
        cookie.startsWith('line_oauth_unlink_context=;'),
      ),
    ).toBe(true)
  })

  it('keeps the app session for Google-auth users after unlink succeeds', async () => {
    const nonce = 'nonce-google-unlink'
    const lineUserId = 'U_google_linked_line'
    const idToken = await createValidIdToken(nonce, lineUserId)

    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'user-access-token',
            token_type: 'Bearer',
            refresh_token: 'unused',
            expires_in: 2592000,
            scope: 'profile openid',
            id_token: idToken,
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            userId: lineUserId,
            displayName: 'Linked User',
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'channel-access-token',
            token_type: 'Bearer',
            expires_in: 900,
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        text: () => Promise.resolve(''),
      } as Response)

    mockUserSingle.mockResolvedValue({
      data: { line_user_id: lineUserId },
      error: null,
    })
    mockProviderMaybeSingle.mockResolvedValue({
      data: { provider_user_id: lineUserId },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const response = await GET(
      createCallbackRequest({
        nonce,
        context: await createSignedUnlinkContext({
          userId: 'usr_google',
          expectedLineUserId: lineUserId,
          authProvider: 'google',
          returnTo: 'profile',
        }),
      }),
    )

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/profile?notice=line_unlinked',
    )

    const cookies = response.headers.getSetCookie()
    expect(
      cookies.some((cookie) => cookie.startsWith('enjine_session=')),
    ).toBe(false)
  })

  it('rejects the unlink flow when LINE returns a different user id', async () => {
    const nonce = 'nonce-mismatch'
    const idToken = await createValidIdToken(nonce, 'U_other_user')

    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'user-access-token',
            token_type: 'Bearer',
            refresh_token: 'unused',
            expires_in: 2592000,
            scope: 'profile openid',
            id_token: idToken,
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            userId: 'U_other_user',
            displayName: 'Different User',
          }),
      } as Response)

    mockUserSingle.mockResolvedValue({
      data: { line_user_id: 'U_expected_user' },
      error: null,
    })
    mockProviderMaybeSingle.mockResolvedValue({
      data: { provider_user_id: 'U_expected_user' },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const response = await GET(
      createCallbackRequest({
        nonce,
        context: await createSignedUnlinkContext({
          userId: 'usr_google',
          expectedLineUserId: 'U_expected_user',
          authProvider: 'google',
          returnTo: 'profile',
        }),
      }),
    )

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/profile?error=line_unlink_failed',
    )
    expect(mockUpdate).not.toHaveBeenCalled()
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2)
  })

  it('does not disable notifications when LINE deauthorize fails', async () => {
    const nonce = 'nonce-deauthorize-failure'
    const lineUserId = 'U_failure_case'
    const idToken = await createValidIdToken(nonce, lineUserId)

    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'user-access-token',
            token_type: 'Bearer',
            refresh_token: 'unused',
            expires_in: 2592000,
            scope: 'profile openid',
            id_token: idToken,
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            userId: lineUserId,
            displayName: 'Linked User',
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'channel-access-token',
            token_type: 'Bearer',
            expires_in: 900,
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        text: () => Promise.resolve('invalid request'),
      } as Response)

    mockUserSingle.mockResolvedValue({
      data: { line_user_id: lineUserId },
      error: null,
    })
    mockProviderMaybeSingle.mockResolvedValue({
      data: { provider_user_id: lineUserId },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const response = await GET(
      createCallbackRequest({
        nonce,
        context: await createSignedUnlinkContext({
          userId: 'usr_google',
          expectedLineUserId: lineUserId,
          authProvider: 'google',
          returnTo: 'profile',
        }),
      }),
    )

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/profile?error=line_unlink_failed',
    )
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it('rejects the callback before token exchange when the unlink context cookie is invalid', async () => {
    const { GET } = await import('@/app/api/auth/line/callback/route')
    const response = await GET(
      createCallbackRequest({
        context: 'invalid-unlink-context-token',
      }),
    )

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: 'Invalid unlink context',
    })
    expect(vi.mocked(fetch)).not.toHaveBeenCalled()
  })

  it('fails when the stored LINE mirror and provider row diverge during unlink', async () => {
    const nonce = 'nonce-provider-mismatch'
    const lineUserId = 'U_users_value'
    const idToken = await createValidIdToken(nonce, lineUserId)

    vi.mocked(fetch)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            access_token: 'user-access-token',
            token_type: 'Bearer',
            refresh_token: 'unused',
            expires_in: 2592000,
            scope: 'profile openid',
            id_token: idToken,
          }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            userId: lineUserId,
            displayName: 'Linked User',
          }),
      } as Response)

    mockUserSingle.mockResolvedValue({
      data: { line_user_id: lineUserId },
      error: null,
    })
    mockProviderMaybeSingle.mockResolvedValue({
      data: { provider_user_id: 'U_provider_value' },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const response = await GET(
      createCallbackRequest({
        nonce,
        context: await createSignedUnlinkContext({
          userId: 'usr_google',
          expectedLineUserId: lineUserId,
          authProvider: 'google',
          returnTo: 'profile',
        }),
      }),
    )

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/profile?error=line_unlink_failed',
    )
    expect(mockUpdate).not.toHaveBeenCalled()
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(2)
  })
})

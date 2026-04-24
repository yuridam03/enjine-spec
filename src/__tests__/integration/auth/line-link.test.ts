/**
 * @vitest-environment node
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignJWT, jwtVerify } from 'jose'
import { NextRequest } from 'next/server'

const mockRpc = vi.fn()
const mockUserByIdSingle = vi.fn()
const mockUserByLineMaybeSingle = vi.fn()
const mockUserUpdateEq = vi.fn()
const mockProviderByUserMaybeSingle = vi.fn()
const mockProviderByLineMaybeSingle = vi.fn()
const mockProviderUpsert = vi.fn()
const mockFrom = vi.fn()

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mockFrom,
    rpc: mockRpc,
  }),
}))

vi.mock('@/lib/auth/rate-limit', () => ({
  checkRateLimit: vi.fn().mockReturnValue(true),
  getClientIp: vi.fn().mockReturnValue('127.0.0.1'),
}))

describe('LINE link callback flow', () => {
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
    mockUserByIdSingle.mockReset()
    mockUserByLineMaybeSingle.mockReset()
    mockUserUpdateEq.mockReset()
    mockProviderByUserMaybeSingle.mockReset()
    mockProviderByLineMaybeSingle.mockReset()
    mockProviderUpsert.mockReset()
    mockFrom.mockReset()

    mockFrom.mockImplementation((table: string) => {
      if (table === 'users') {
        return {
          select: (fields: string) => ({
            eq: (column: string) => {
              if (
                fields.includes('company_id') &&
                column === 'id'
              ) {
                return { single: mockUserByIdSingle }
              }

              if (fields === 'id' && column === 'line_user_id') {
                return { maybeSingle: mockUserByLineMaybeSingle }
              }

              throw new Error(
                `Unexpected users select chain: ${fields} / ${column}`,
              )
            },
          }),
          update: () => ({
            eq: mockUserUpdateEq,
          }),
        }
      }

      if (table === 'user_auth_providers') {
        return {
          select: (fields: string) => ({
            eq: (column: string) => {
              if (fields === 'provider_user_id' && column === 'user_id') {
                return {
                  eq: (providerColumn: string) => {
                    if (providerColumn !== 'provider') {
                      throw new Error(
                        `Unexpected provider-by-user eq: ${providerColumn}`,
                      )
                    }
                    return { maybeSingle: mockProviderByUserMaybeSingle }
                  },
                }
              }

              if (fields === 'user_id' && column === 'provider') {
                return {
                  eq: (providerUserIdColumn: string) => {
                    if (providerUserIdColumn !== 'provider_user_id') {
                      throw new Error(
                        `Unexpected provider-by-line eq: ${providerUserIdColumn}`,
                      )
                    }
                    return { maybeSingle: mockProviderByLineMaybeSingle }
                  },
                }
              }

              throw new Error(
                `Unexpected user_auth_providers select chain: ${fields} / ${column}`,
              )
            },
          }),
          upsert: mockProviderUpsert,
        }
      }

      throw new Error(`Unexpected table: ${table}`)
    })

    mockUserUpdateEq.mockResolvedValue({ error: null })
    mockProviderUpsert.mockResolvedValue({ error: null })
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
      name: 'Linked User',
      picture: 'https://example.com/pic.jpg',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(secret)
  }

  async function createSignedLinkContext(context: {
    userId: string
    authProvider: 'line' | 'google' | 'apple'
  }) {
    const { signLineLinkContext } = await import('@/lib/auth/line')
    return signLineLinkContext(context)
  }

  function createCallbackRequest(options: {
    state?: string
    nonce?: string
    context: string
  }) {
    const state = options.state ?? 'state-link'
    const nonce = options.nonce ?? 'nonce-link'

    return new NextRequest(
      `http://localhost:3000/api/auth/line/callback?code=test-code&state=${state}`,
      {
        headers: {
          cookie: [
            `line_oauth_state=${state}`,
            `line_oauth_nonce=${nonce}`,
            'line_oauth_intent=link',
            `line_oauth_link_context=${options.context}`,
            'enjine_session=existing-session-token',
          ].join('; '),
        },
      },
    )
  }

  it('links LINE to the current user, preserves auth_provider, and redirects to profile notice', async () => {
    const nonce = 'nonce-link-success'
    const lineUserId = 'U_link_target'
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
            pictureUrl: 'https://example.com/pic.jpg',
          }),
      } as Response)

    mockUserByIdSingle
      .mockResolvedValueOnce({
        data: {
          id: 'usr_google',
          company_id: 'cmp_linked',
          line_user_id: null,
          role: 'member',
          phone_verified: true,
          phone_verified_at: '2026-04-01T00:00:00Z',
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          id: 'usr_google',
          company_id: 'cmp_linked',
          line_user_id: lineUserId,
          role: 'member',
          phone_verified: true,
          phone_verified_at: '2026-04-01T00:00:00Z',
        },
        error: null,
      })
    mockProviderByUserMaybeSingle.mockResolvedValue({
      data: null,
      error: null,
    })
    mockUserByLineMaybeSingle.mockResolvedValue({
      data: null,
      error: null,
    })
    mockProviderByLineMaybeSingle.mockResolvedValue({
      data: null,
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const response = await GET(
      createCallbackRequest({
        nonce,
        context: await createSignedLinkContext({
          userId: 'usr_google',
          authProvider: 'google',
        }),
      }),
    )

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/profile?notice=line_linked',
    )
    expect(mockUserUpdateEq).toHaveBeenCalledWith('id', 'usr_google')
    expect(mockProviderUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'usr_google',
        provider: 'line',
        provider_user_id: lineUserId,
        display_name: 'Linked User',
        avatar_url: 'https://example.com/pic.jpg',
      }),
      { onConflict: 'user_id,provider' },
    )

    const cookies = response.headers.getSetCookie()
    const sessionCookie = cookies.find((cookie) =>
      cookie.startsWith('enjine_session='),
    )
    expect(sessionCookie).toBeDefined()

    const tokenValue = sessionCookie!.split('=')[1].split(';')[0]
    const secret = new TextEncoder().encode(TEST_JWT_SECRET)
    const { payload } = await jwtVerify(tokenValue, secret)

    expect(payload.auth_provider).toBe('google')
    expect(payload.line_user_id).toBe(lineUserId)
  })

  it('redirects to profile error when another user already owns the LINE id', async () => {
    const nonce = 'nonce-link-conflict'
    const lineUserId = 'U_conflict'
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

    mockUserByIdSingle.mockResolvedValue({
      data: {
        id: 'usr_google',
        company_id: 'cmp_linked',
        line_user_id: null,
        role: 'member',
        phone_verified: true,
        phone_verified_at: '2026-04-01T00:00:00Z',
      },
      error: null,
    })
    mockProviderByUserMaybeSingle.mockResolvedValue({
      data: null,
      error: null,
    })
    mockUserByLineMaybeSingle.mockResolvedValue({
      data: { id: 'usr_other' },
      error: null,
    })

    const { GET } = await import('@/app/api/auth/line/callback/route')
    const response = await GET(
      createCallbackRequest({
        nonce,
        context: await createSignedLinkContext({
          userId: 'usr_google',
          authProvider: 'google',
        }),
      }),
    )

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/profile?error=line_already_linked_to_other',
    )
    expect(mockUserUpdateEq).not.toHaveBeenCalled()
    expect(mockProviderUpsert).not.toHaveBeenCalled()
  })
})

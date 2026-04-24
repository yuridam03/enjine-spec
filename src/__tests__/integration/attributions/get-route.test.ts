// @vitest-environment node
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockGetCurrentAdmin = vi.fn()
const mockCookies = vi.fn()
const mockCreateAdminClient = vi.fn()

vi.mock('next/headers', () => ({
  cookies: () => mockCookies(),
}))

vi.mock('@/lib/auth/admin-session', () => ({
  getCurrentAdmin: () => mockGetCurrentAdmin(),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => mockCreateAdminClient(),
}))

type QueueItem = { data: unknown; error: { message?: string } | null }

const maybeSingleQueue: QueueItem[] = []
const returnsQueue: QueueItem[] = []

function dequeue(queue: QueueItem[]) {
  return queue.shift() ?? { data: null, error: null }
}

function makeRequest(id: string) {
  return new NextRequest(`http://localhost:3000/api/attributions/${id}`, {
    method: 'GET',
  })
}

function makeClient() {
  return {
    from: vi.fn((table: string) => {
      if (table === 'attributions') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              maybeSingle: vi.fn(async () => dequeue(maybeSingleQueue)),
            })),
          })),
        }
      }

      if (table === 'attribution_user_links') {
        const orderStage = {
          returns: vi.fn(async () => dequeue(returnsQueue)),
        }

        return {
          select: vi.fn(() => ({
            eq: vi.fn(() => ({
              order: vi.fn(() => orderStage),
            })),
          })),
        }
      }

      throw new Error(`Unexpected table: ${table}`)
    }),
  }
}

describe('GET /api/attributions/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    maybeSingleQueue.length = 0
    returnsQueue.length = 0
    mockCookies.mockResolvedValue({
      get: vi.fn(() => undefined),
    })
    mockGetCurrentAdmin.mockResolvedValue(null)
    mockCreateAdminClient.mockReturnValue(makeClient())
  })

  it('returns 401 when the admin cookie is missing', async () => {
    const { GET } = await import('@/app/api/attributions/[id]/route')
    const response = await GET(makeRequest('attr_ABCDEFGHIJKLMNOPQRSTUV'), {
      params: Promise.resolve({ id: 'attr_ABCDEFGHIJKLMNOPQRSTUV' }),
    })

    expect(response.status).toBe(401)
  })

  it('returns 403 when the admin cookie exists but the token is invalid', async () => {
    mockCookies.mockResolvedValue({
      get: vi.fn(() => ({ value: 'broken-token' })),
    })

    const { GET } = await import('@/app/api/attributions/[id]/route')
    const response = await GET(makeRequest('attr_ABCDEFGHIJKLMNOPQRSTUV'), {
      params: Promise.resolve({ id: 'attr_ABCDEFGHIJKLMNOPQRSTUV' }),
    })

    expect(response.status).toBe(403)
  })

  it('returns 404 for malformed attribution ids', async () => {
    mockCookies.mockResolvedValue({
      get: vi.fn(() => ({ value: 'valid-token' })),
    })
    mockGetCurrentAdmin.mockResolvedValue({
      admin_id: 'adm_ABCDEFGHIJKLMNOPQRSTUV',
      email: 'admin@example.com',
      admin_role: 'super_admin',
      iat: 1,
      exp: 2,
    })

    const { GET } = await import('@/app/api/attributions/[id]/route')
    const response = await GET(makeRequest('invalid-id'), {
      params: Promise.resolve({ id: 'invalid-id' }),
    })

    expect(response.status).toBe(404)
  })

  it('returns 404 when the attribution record does not exist', async () => {
    mockCookies.mockResolvedValue({
      get: vi.fn(() => ({ value: 'valid-token' })),
    })
    mockGetCurrentAdmin.mockResolvedValue({
      admin_id: 'adm_ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      email: 'admin@example.com',
      admin_role: 'super_admin',
      iat: 1,
      exp: 2,
    })
    maybeSingleQueue.push({ data: null, error: null })

    const { GET } = await import('@/app/api/attributions/[id]/route')
    const response = await GET(makeRequest('attr_ABCDEFGHIJKLMNOPQRSTUV'), {
      params: Promise.resolve({ id: 'attr_ABCDEFGHIJKLMNOPQRSTUV' }),
    })

    expect(response.status).toBe(404)
  })

  it('returns a formatted attribution detail response for admins', async () => {
    mockCookies.mockResolvedValue({
      get: vi.fn(() => ({ value: 'valid-token' })),
    })
    mockGetCurrentAdmin.mockResolvedValue({
      admin_id: 'adm_ABCDEFGHIJKLMNOPQRSTUV',
      email: 'admin@example.com',
      admin_role: 'super_admin',
      iat: 1,
      exp: 2,
    })
    maybeSingleQueue.push({
      data: {
        id: 'attr_ABCDEFGHIJKLMNOPQRSTUV',
        session_key: 'session-1',
        landing_page: 'https://kensetsu-engine.jp/auth/register',
        landing_path: '/auth/register',
        source_type: 'direct',
        touchpoint_type: 'first_touch',
        referral_code: null,
        referrer_url: null,
        referrer_domain: null,
        search_keyword: null,
        utm_source: null,
        utm_medium: null,
        utm_campaign: null,
        utm_term: null,
        utm_content: null,
        click_id: null,
        attributed_at: '2026-03-19T00:00:00.000Z',
        user_agent: null,
        device_type: null,
        browser_name: null,
        os_name: null,
        created_at: '2026-03-19T00:00:01.000Z',
        updated_at: '2026-03-19T00:00:02.000Z',
      },
      error: null,
    })
    returnsQueue.push({
      data: [
        {
          id: 'atul_ABCDEFGHIJKLMNOPQRSTUVWXYZ',
          attribution_id: 'attr_ABCDEFGHIJKLMNOPQRSTUV',
          user_id: 'usr_ABCDEFGHIJKLMNOPQRSTUV',
          link_type: 'signup',
          linked_at: '2026-03-19T00:00:03.000Z',
          created_at: '2026-03-19T00:00:03.000Z',
        },
      ],
      error: null,
    })

    const { GET } = await import('@/app/api/attributions/[id]/route')
    const response = await GET(makeRequest('attr_ABCDEFGHIJKLMNOPQRSTUV'), {
      params: Promise.resolve({ id: 'attr_ABCDEFGHIJKLMNOPQRSTUV' }),
    })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      attribution: {
        id: 'attr_ABCDEFGHIJKLMNOPQRSTUV',
        sessionKey: 'session-1',
        landingPage: 'https://kensetsu-engine.jp/auth/register',
        landingPath: '/auth/register',
        sourceType: 'direct',
        touchpointType: 'first_touch',
        referralCode: null,
        referrerUrl: null,
        referrerDomain: null,
        searchKeyword: null,
        utmSource: null,
        utmMedium: null,
        utmCampaign: null,
        utmTerm: null,
        utmContent: null,
        clickId: null,
        attributedAt: '2026-03-19T00:00:00.000Z',
        userAgent: null,
        deviceType: null,
        browserName: null,
        osName: null,
        createdAt: '2026-03-19T00:00:01.000Z',
        updatedAt: '2026-03-19T00:00:02.000Z',
      },
      userLinks: [
        {
          userId: 'usr_ABCDEFGHIJKLMNOPQRSTUV',
          linkType: 'signup',
          linkedAt: '2026-03-19T00:00:03.000Z',
        },
      ],
    })
  })
})

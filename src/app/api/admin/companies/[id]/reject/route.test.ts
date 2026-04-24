/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mockGetCurrentAdmin = vi.fn()
const mockFrom = vi.fn()

vi.mock('@/lib/auth/admin-session', () => ({
  getCurrentAdmin: () => mockGetCurrentAdmin(),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}))

vi.mock('@/lib/notifications/service', () => ({
  createNotificationsForCompany: vi.fn(() => Promise.resolve()),
}))

vi.mock('@/lib/notifications/line-messaging', () => ({
  sendLineNotification: vi.fn(() => Promise.resolve()),
}))

function makeRequest(body: unknown) {
  return new NextRequest('http://localhost:3000/api/admin/companies/cmp_TEST000000000000000001/reject', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('POST /api/admin/companies/[id]/reject', () => {
  beforeEach(() => {
    mockGetCurrentAdmin.mockReset()
    mockFrom.mockReset()
  })

  it('returns 404 for invalid company id before touching supabase', async () => {
    mockGetCurrentAdmin.mockResolvedValue({ admin_id: 'adm_1' })
    const { POST } = await import('./route')

    const response = await POST(makeRequest({ reason: '差し戻し理由' }), {
      params: Promise.resolve({ id: 'bad-id' }),
    })

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({
      error: 'Company not found',
    })
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('sanitizes html in reject reasons', async () => {
    mockGetCurrentAdmin.mockResolvedValue({ admin_id: 'adm_1' })
    const single = vi.fn().mockResolvedValue({
      data: {
        id: 'cmp_TEST000000000000000001',
        name: 'Test Company',
        status: 'provisional',
      },
      error: null,
    })
    const updateSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'cmp_TEST000000000000000001',
        name: 'Test Company',
        status: 'provisional',
        rejection_reason: 'alert(1)差し戻し理由',
      },
      error: null,
    })
    mockFrom
      .mockReturnValueOnce({
        select: () => ({
          eq: () => ({
            single,
          }),
        }),
      })
      .mockReturnValueOnce({
        update: vi.fn(() => ({
          eq: () => ({
            eq: () => ({
              select: () => ({
                single: updateSingle,
              }),
            }),
          }),
        })),
      })
      .mockReturnValueOnce({
        select: () => ({
          eq: () => Promise.resolve({ data: [], error: null }),
        }),
      })

    const { POST } = await import('./route')
    const response = await POST(
      makeRequest({ reason: '<script>alert(1)</script>差し戻し理由' }),
      { params: Promise.resolve({ id: 'cmp_TEST000000000000000001' }) }
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      company: {
        rejectionReason: 'alert(1)差し戻し理由',
      },
    })
  })
})

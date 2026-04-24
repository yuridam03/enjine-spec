/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mockGetCurrentUser = vi.fn()
const mockFrom = vi.fn()

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}))

function makePatchRequest(body: unknown) {
  return new NextRequest('http://localhost:3000/api/notifications/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('PATCH /api/notifications/settings', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    mockFrom.mockReset()
  })

  it('returns 400 when lineNotificationEnabled is not a boolean', async () => {
    mockGetCurrentUser.mockResolvedValue({ user_id: 'usr_TEST000000000000000001' })
    const { PATCH } = await import('./route')

    const response = await PATCH(makePatchRequest({ lineNotificationEnabled: 'true' }))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: 'lineNotificationEnabled must be a boolean',
    })
    expect(mockFrom).not.toHaveBeenCalled()
  })
})

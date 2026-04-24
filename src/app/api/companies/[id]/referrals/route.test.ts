/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mockGetCurrentUser = vi.fn()
const mockRequireCompanyAdminFromDb = vi.fn()

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

vi.mock('@/lib/companies/members', async () => {
  const actual = await vi.importActual('@/lib/companies/members')
  return {
    ...actual,
    requireCompanyAdminFromDb: mockRequireCompanyAdminFromDb,
  }
})

vi.mock('@/lib/companies/referral-service', () => ({
  getReferralList: vi.fn(),
}))

describe('GET /api/companies/[id]/referrals', () => {
  beforeEach(() => {
    mockGetCurrentUser.mockReset()
    mockRequireCompanyAdminFromDb.mockReset()
  })

  it('returns 400 for invalid company id before checking membership', async () => {
    mockGetCurrentUser.mockResolvedValue({ user_id: 'usr_TEST000000000000000001' })
    const { GET } = await import('./route')

    const response = await GET(new NextRequest('http://localhost:3000/api/companies/bad-id/referrals'), {
      params: Promise.resolve({ id: 'bad-id' }),
    })

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      error: 'id must be a valid cmp ID',
    })
    expect(mockRequireCompanyAdminFromDb).not.toHaveBeenCalled()
  })
})

/**
 * @vitest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CompanySearchPage from './page'

let currentSearchParams = new URLSearchParams()

const mockPush = vi.fn()
const mockReplace = vi.fn()
const mockFetch = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useSearchParams: () => currentSearchParams,
}))

describe('CompanySearchPage', () => {
  beforeEach(() => {
    currentSearchParams = new URLSearchParams()
    mockPush.mockReset()
    mockReplace.mockReset()
    mockFetch.mockReset()
    vi.stubGlobal('fetch', mockFetch)
  })

  it('remounts the filters when the URL search params change', async () => {
    currentSearchParams = new URLSearchParams('jobCategory=大工')
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ companies: [], total: 0 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ companies: [], total: 0 }),
      })

    const view = render(<CompanySearchPage />)

    expect(await screen.findByLabelText('職種')).toHaveValue('大工')

    currentSearchParams = new URLSearchParams('location=東京')
    view.rerender(<CompanySearchPage />)

    await waitFor(() => expect(screen.getByLabelText('所在地')).toHaveValue('東京'))
    expect(screen.getByLabelText('職種')).toHaveValue('')
  })

  it('clears stale results when a follow-up fetch fails', async () => {
    currentSearchParams = new URLSearchParams('jobCategory=大工')
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          companies: [
            {
              id: 'cmp_1',
              name: '円陣建設',
              address: '東京都渋谷区',
              strengths: null,
              specialties: null,
              logoUrl: null,
              photoUrls: [],
              receivingInterest: 'urgent',
              receivingInterestSetAt: '2026-03-01T00:00:00Z',
              identityVerificationStatus: 'verified',
              antiSocialCheckStatus: 'verified',
              antiSocialCheckExpiresAt: null,
              referralBadge: null,
              averageRating: 0,
              verifiedBadgeCount: 0,
              createdAt: '2026-03-01T00:00:00Z',
              users: [],
            },
          ],
          total: 1,
        }),
      })
      .mockResolvedValueOnce({
        ok: false,
      })

    const view = render(<CompanySearchPage />)

    expect(await screen.findByText('円陣建設')).toBeInTheDocument()

    currentSearchParams = new URLSearchParams('jobCategory=左官')
    view.rerender(<CompanySearchPage />)

    await waitFor(() => expect(screen.queryByText('円陣建設')).not.toBeInTheDocument())
    expect(screen.getByText('条件に一致する企業が見つかりませんでした')).toBeInTheDocument()
  })

  it('canonicalizes legacy badge params into the new verified-only contract', async () => {
    currentSearchParams = new URLSearchParams('identityVerified=true&sort=rating')
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ companies: [], total: 0 }),
    })

    render(<CompanySearchPage />)

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/search?sort=rating')
    })
  })
})

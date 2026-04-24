import { render, screen, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ReferralList } from '@/components/company/ReferralList'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

const mockReferrals = [
  {
    id: 'rfrl_001',
    referredCompanyId: 'comp_REF001',
    referredCompanyName: 'テスト建設A',
    referredCompanyStatus: 'active',
    registeredAt: '2026-03-10T00:00:00Z',
    createdAt: '2026-03-10T00:00:00Z',
  },
  {
    id: 'rfrl_002',
    referredCompanyId: 'comp_REF002',
    referredCompanyName: 'テスト建設B',
    referredCompanyStatus: 'provisional',
    registeredAt: '2026-03-12T00:00:00Z',
    createdAt: '2026-03-12T00:00:00Z',
  },
]

describe('ReferralList', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders referral data in table', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ referrals: mockReferrals }),
    })

    render(<ReferralList companyId="comp_TEST0001" />)

    await waitFor(() => {
      expect(screen.getByText('テスト建設A')).toBeInTheDocument()
      expect(screen.getByText('テスト建設B')).toBeInTheDocument()
    })
  })

  it('shows status badges', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ referrals: mockReferrals }),
    })

    render(<ReferralList companyId="comp_TEST0001" />)

    await waitFor(() => {
      expect(screen.getByText('本登録')).toBeInTheDocument()
      expect(screen.getByText('仮登録')).toBeInTheDocument()
    })
  })

  it('shows summary counts', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ referrals: mockReferrals }),
    })

    render(<ReferralList companyId="comp_TEST0001" />)

    await waitFor(() => {
      expect(screen.getByText('全体')).toBeInTheDocument()
      expect(screen.getByText('本登録済')).toBeInTheDocument()
      // Counts are in separate elements
      const summaryDivs = screen.getAllByText('件')
      expect(summaryDivs).toHaveLength(2)
      expect(screen.getByText('2')).toBeInTheDocument()
      expect(screen.getByText('1')).toBeInTheDocument()
    })
  })

  it('shows empty state when no referrals', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ referrals: [] }),
    })

    render(<ReferralList companyId="comp_TEST0001" />)

    await waitFor(() => {
      expect(screen.getByText('まだ紹介実績はありません')).toBeInTheDocument()
    })
  })

  it('shows error state on fetch failure', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: () => Promise.resolve({ error: 'Server error' }),
    })

    render(<ReferralList companyId="comp_TEST0001" />)

    await waitFor(() => {
      expect(screen.getByText(/エラーが発生しました/)).toBeInTheDocument()
    })
  })

  it('calls correct API endpoint', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ referrals: [] }),
    })

    render(<ReferralList companyId="comp_TEST0001" />)

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/companies/comp_TEST0001/referrals')
    })
  })
})

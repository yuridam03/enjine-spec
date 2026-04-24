import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock next/link and next/navigation
vi.mock('next/link', () => ({
  default: ({ children, href }: { children: React.ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/badge-applications',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

// Mock fetch
const mockFetch = vi.fn()
global.fetch = mockFetch

import AdminBadgeApplicationsPage from './page'

describe('AdminBadgeApplicationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders page title', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ applications: [], total: 0, page: 1, limit: 20 }),
    })
    render(<AdminBadgeApplicationsPage />)
    expect(screen.getByText('バッジ申請管理')).toBeTruthy()
  })

  it('renders status tabs', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ applications: [], total: 0, page: 1, limit: 20 }),
    })
    render(<AdminBadgeApplicationsPage />)
    expect(screen.getByText('未審査')).toBeTruthy()
    expect(screen.getByText('審査中')).toBeTruthy()
    expect(screen.getByText('承認済')).toBeTruthy()
    expect(screen.getByText('差し戻し')).toBeTruthy()
  })

  it('renders badge type filter', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ applications: [], total: 0, page: 1, limit: 20 }),
    })
    render(<AdminBadgeApplicationsPage />)
    expect(screen.getByRole('combobox')).toBeTruthy()
  })

  it('renders search input', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ applications: [], total: 0, page: 1, limit: 20 }),
    })
    render(<AdminBadgeApplicationsPage />)
    expect(screen.getByPlaceholderText('企業名で検索...')).toBeTruthy()
  })

  it('renders empty state for submitted tab', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ applications: [], total: 0, page: 1, limit: 20 }),
    })
    render(<AdminBadgeApplicationsPage />)
    await waitFor(() => {
      expect(screen.getByText('該当する申請はありません')).toBeTruthy()
    })
  })

  it('renders applications in table', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          applications: [
            {
              id: 'bapp_001',
              companyId: 'comp_001',
              badgeType: 'corporate',
              status: 'submitted',
              applicantUserId: 'usr_001',
              formData: {},
              documentUrls: [],
              reviewerAdminId: null,
              reviewedAt: null,
              rejectionReason: null,
              adminNotes: null,
              createdAt: '2026-03-17T00:00:00Z',
              updatedAt: '2026-03-17T00:00:00Z',
              companyName: 'テスト建設株式会社',
              applicantName: '山田太郎',
            },
          ],
          total: 1,
          page: 1,
          limit: 20,
        }),
    })
    render(<AdminBadgeApplicationsPage />)
    await waitFor(() => {
      expect(screen.getByText('テスト建設株式会社')).toBeTruthy()
      expect(screen.getByText('山田太郎')).toBeTruthy()
      // "法人確認済" appears in both filter select and table cell
      expect(screen.getAllByText('法人確認済').length).toBeGreaterThanOrEqual(2)
    })
  })

  it('switches tabs and refetches', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ applications: [], total: 0, page: 1, limit: 20 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ applications: [], total: 0, page: 1, limit: 20 }),
      })
    render(<AdminBadgeApplicationsPage />)
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByText('承認済'))
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(2)
      const url = mockFetch.mock.calls[1][0] as string
      expect(url).toContain('status=approved')
    })
  })

  it('filters by badge type', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ applications: [], total: 0, page: 1, limit: 20 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ applications: [], total: 0, page: 1, limit: 20 }),
      })
    render(<AdminBadgeApplicationsPage />)
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1))

    const select = screen.getByRole('combobox')
    fireEvent.change(select, { target: { value: 'corporate' } })
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(2)
      const url = mockFetch.mock.calls[1][0] as string
      expect(url).toContain('badgeType=corporate')
    })
  })

  it('links to detail page', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          applications: [
            {
              id: 'bapp_001',
              companyId: 'comp_001',
              badgeType: 'corporate',
              status: 'submitted',
              applicantUserId: 'usr_001',
              formData: {},
              documentUrls: [],
              reviewerAdminId: null,
              reviewedAt: null,
              rejectionReason: null,
              adminNotes: null,
              createdAt: '2026-03-17T00:00:00Z',
              updatedAt: '2026-03-17T00:00:00Z',
              companyName: 'テスト建設株式会社',
              applicantName: '山田太郎',
            },
          ],
          total: 1,
          page: 1,
          limit: 20,
        }),
    })
    render(<AdminBadgeApplicationsPage />)
    await waitFor(() => {
      const link = screen.getByText('詳細')
      expect(link.closest('a')?.getAttribute('href')).toBe('/admin/badge-applications/bapp_001')
    })
  })
})

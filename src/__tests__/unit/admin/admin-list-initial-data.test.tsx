import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mockFetch = vi.fn()

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode
    href: string
    [key: string]: unknown
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

describe('admin list initial data', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', mockFetch)
    mockFetch.mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('renders companies from server data without a mount fetch', async () => {
    const { default: AdminCompaniesPageClient } = await import('@/components/admin/AdminCompaniesPageClient')

    render(
      <AdminCompaniesPageClient
        initialStatus="provisional"
        initialSearch=""
        initialCompanies={[
          {
            id: 'cmp_TEST000000000000000001',
            name: 'テスト建設',
            address: '東京都渋谷区',
            contactInfo: '03-1234-5678',
            status: 'provisional',
            rejectionReason: null,
            createdAt: '2026-03-28T00:00:00Z',
          },
        ]}
        initialNextCursor={null}
      />,
    )

    await act(async () => {
      await vi.runAllTimersAsync()
    })

    expect(screen.getByRole('link', { name: 'テスト建設' })).toBeInTheDocument()
    expect(screen.queryByText('読み込み中...')).not.toBeInTheDocument()
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('appends companies when load more succeeds', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        companies: [
          {
            id: 'cmp_TEST000000000000000002',
            name: '追加企業',
            address: '東京都新宿区',
            contactInfo: '03-9876-5432',
            status: 'provisional',
            rejectionReason: null,
            createdAt: '2026-03-27T00:00:00Z',
          },
        ],
        nextCursor: null,
      }),
    })

    const { default: AdminCompaniesPageClient } = await import('@/components/admin/AdminCompaniesPageClient')

    render(
      <AdminCompaniesPageClient
        initialStatus="provisional"
        initialSearch=""
        initialCompanies={[
          {
            id: 'cmp_TEST000000000000000001',
            name: 'テスト建設',
            address: '東京都渋谷区',
            contactInfo: '03-1234-5678',
            status: 'provisional',
            rejectionReason: null,
            createdAt: '2026-03-28T00:00:00Z',
          },
        ]}
        initialNextCursor="2026-03-28T00:00:00Z|cmp_TEST000000000000000001"
      />,
    )

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'さらに読み込む' }))
      await Promise.resolve()
    })

    expect(screen.getByRole('link', { name: '追加企業' })).toBeInTheDocument()
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/admin/companies?status=provisional&cursor=2026-03-28T00%3A00%3A00Z%7Ccmp_TEST000000000000000001',
    )
    expect(screen.getByRole('link', { name: 'テスト建設' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'さらに読み込む' })).not.toBeInTheDocument()
  })

  it('resets the company list from the first page when search changes', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        companies: [
          {
            id: 'cmp_TEST000000000000000010',
            name: '検索結果企業',
            address: '東京都港区',
            contactInfo: '03-1111-2222',
            status: 'provisional',
            rejectionReason: null,
            createdAt: '2026-03-26T00:00:00Z',
          },
        ],
        nextCursor: null,
      }),
    })

    const { default: AdminCompaniesPageClient } = await import('@/components/admin/AdminCompaniesPageClient')

    render(
      <AdminCompaniesPageClient
        initialStatus="provisional"
        initialSearch=""
        initialCompanies={[
          {
            id: 'cmp_TEST000000000000000001',
            name: 'テスト建設',
            address: '東京都渋谷区',
            contactInfo: '03-1234-5678',
            status: 'provisional',
            rejectionReason: null,
            createdAt: '2026-03-28T00:00:00Z',
          },
        ]}
        initialNextCursor="2026-03-28T00:00:00Z|cmp_TEST000000000000000001"
      />,
    )

    await act(async () => {
      fireEvent.change(screen.getByPlaceholderText('企業名で検索...'), {
        target: { value: '検索結果' },
      })
      await vi.advanceTimersByTimeAsync(300)
      await Promise.resolve()
    })

    expect(screen.getByRole('link', { name: '検索結果企業' })).toBeInTheDocument()
    expect(mockFetch).toHaveBeenCalledWith('/api/admin/companies?status=provisional&search=%E6%A4%9C%E7%B4%A2%E7%B5%90%E6%9E%9C')
    expect(screen.queryByRole('link', { name: 'テスト建設' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'さらに読み込む' })).not.toBeInTheDocument()
  })

  it('renders projects from server data without a mount fetch', async () => {
    const { default: AdminProjectsPageClient } = await import('@/components/admin/AdminProjectsPageClient')

    render(
      <AdminProjectsPageClient
        initialStatus="under_review"
        initialQuery=""
        initialProjects={[
          {
            id: 'prj_TEST000000000000000001',
            title: '新築工事',
            companyId: 'cmp_TEST000000000000000001',
            companyName: 'テスト建設',
            createdByUserId: 'usr_TEST000000000000000001',
            location: '東京都渋谷区',
            startDate: '2026-04-01',
            endDate: '2026-04-30',
            status: 'under_review',
            rejectionReason: null,
            createdAt: '2026-03-28T00:00:00Z',
            updatedAt: '2026-03-28T00:00:00Z',
          },
        ]}
        initialCounts={{
          underReview: 1,
          published: 0,
          rejected: 0,
          total: 1,
        }}
        initialNextCursor={null}
      />,
    )

    await act(async () => {
      await vi.runAllTimersAsync()
    })

    expect(screen.getByRole('link', { name: '新築工事' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '代理作成' })).toHaveAttribute('href', '/admin/projects/new')
    expect(screen.queryByText('読み込み中...')).not.toBeInTheDocument()
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('renders job postings from server data without a mount fetch', async () => {
    const { default: AdminJobPostingsPageClient } = await import('@/components/admin/AdminJobPostingsPageClient')

    render(
      <AdminJobPostingsPageClient
        initialStatus="under_review"
        initialQuery=""
        initialJobPostings={[
          {
            id: 'jpst_TEST000000000000000001',
            title: '施工管理募集',
            companyId: 'cmp_TEST000000000000000001',
            companyName: 'テスト建設',
            referenceNumber: 'JP-000001',
            state: '東京都',
            city: '渋谷区',
            salary: '月給300,000円',
            jobType: 'full_time',
            status: 'under_review',
            rejectionReason: null,
            publishedAt: null,
            createdAt: '2026-03-28T00:00:00Z',
            updatedAt: '2026-03-28T00:00:00Z',
          },
        ]}
        initialCounts={{
          underReview: 1,
          published: 0,
          rejected: 0,
          closed: 0,
          total: 1,
        }}
        initialNextCursor={null}
      />,
    )

    await act(async () => {
      await vi.runAllTimersAsync()
    })

    expect(screen.getByRole('link', { name: '施工管理募集' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '代理作成' })).toHaveAttribute('href', '/admin/job-postings/new')
    expect(screen.queryByText('読み込み中...')).not.toBeInTheDocument()
    expect(mockFetch).not.toHaveBeenCalled()
  })

  it('shows an initial server-side error state without a mount fetch', async () => {
    const { default: AdminProjectsPageClient } = await import('@/components/admin/AdminProjectsPageClient')

    render(
      <AdminProjectsPageClient
        initialStatus="under_review"
        initialQuery=""
        initialProjects={[]}
        initialCounts={{
          underReview: 0,
          published: 0,
          rejected: 0,
          total: 0,
        }}
        initialNextCursor={null}
        initialError="案件一覧の取得に失敗しました"
      />,
    )

    await act(async () => {
      await vi.runAllTimersAsync()
    })

    expect(screen.getByText('案件一覧の取得に失敗しました')).toBeInTheDocument()
    expect(mockFetch).not.toHaveBeenCalled()
  })
})

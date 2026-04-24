import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import AdminSidebar from '@/components/admin/AdminSidebar'
import AttributionDashboardClient from '@/components/admin/attribution/AttributionDashboardClient'
import { ADMIN_ATTRIBUTION_ROUTE, getAdminHeaderTitle } from '@/lib/admin/navigation'

const navigationState = {
  pathname: '/admin',
}

const mockPush = vi.fn()
const mockRefresh = vi.fn()

vi.mock('next/navigation', () => ({
  usePathname: () => navigationState.pathname,
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}))

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    className,
  }: {
    children: React.ReactNode
    href: string
    className?: string
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}))

function createJsonResponse(body: unknown) {
  return Promise.resolve({
    ok: true,
    json: async () => body,
  } as Response)
}

describe('admin attribution dashboard surrounding files', () => {
  it('defines the attribution route in shared admin navigation metadata', () => {
    expect(ADMIN_ATTRIBUTION_ROUTE.href).toBe('/admin/attribution')
    expect(ADMIN_ATTRIBUTION_ROUTE.sidebarLabel).toBe('流入分析')
    expect(ADMIN_ATTRIBUTION_ROUTE.headerTitle).toBe('流入分析')
    expect(getAdminHeaderTitle('/admin/antisocial-checks')).toBe('反社チェック管理')
    expect(getAdminHeaderTitle('/admin/badge-applications')).toBe('バッジ申請管理')
  })
})

describe('AdminSidebar attribution link', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    navigationState.pathname = '/admin/attribution'
    global.fetch = vi.fn()
  })

  it('renders the attribution navigation entry as active', () => {
    render(<AdminSidebar adminName="運営 太郎" adminEmail="admin@example.com" isMobileOpen />)

    const link = screen.getByRole('link', { name: '流入分析' })
    expect(link).toHaveAttribute('href', '/admin/attribution')
    expect(link.className).toContain('border-brand-primary')
  })

  it('keeps the user on the page when logout fails', async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: false,
      json: async () => ({}),
    } as Response)

    render(<AdminSidebar adminName="運営 太郎" adminEmail="admin@example.com" isMobileOpen />)

    fireEvent.click(screen.getByRole('button', { name: 'ログアウト' }))

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/admin/auth/logout', { method: 'POST' })
    })
    expect(mockPush).not.toHaveBeenCalled()
    expect(mockRefresh).not.toHaveBeenCalled()
    expect(
      await screen.findByText('ログアウトに失敗しました。時間をおいて再度お試しください。')
    ).toBeInTheDocument()
  })
})

describe('AttributionDashboardClient', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    navigationState.pathname = '/admin/attribution'
    global.fetch = vi.fn()
  })

  it('shows the empty state when data is ready but there are no journeys', async () => {
    vi.mocked(global.fetch).mockImplementation((input, _init) => {
      const url = String(input)
      if (url.startsWith('/api/admin/attribution/overview')) {
        return createJsonResponse({
          overview: {
            totals: {
              firstTouchUsers: 0,
              signedUpUsers: 0,
              matchedUsers: 0,
              signupConversionRate: 0,
              matchConversionRate: 0,
            },
            channelBreakdown: [],
            campaignBreakdown: [],
            searchKeywordBreakdown: [],
          },
          funnel: {
            firstTouchUsers: 0,
            signedUpUsers: 0,
            matchedUsers: 0,
            signupConversionRate: 0,
            matchConversionRate: 0,
          },
          meta: { isDataReady: true, missingPrerequisites: [] },
        })
      }

      return createJsonResponse({
        users: [],
        user: null,
        pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
        meta: { isDataReady: true, missingPrerequisites: [] },
      })
    })

    render(
      <AttributionDashboardClient
        initialSearchParams={{}}
        emptyStateMessage="まだ分析対象データがありません"
        blockedStateTitle="前提機能未投入"
      />
    )

    expect(await screen.findByText('まだ分析対象データがありません')).toBeInTheDocument()
  })

  it('shows the blocked state when prerequisite data is missing', async () => {
    vi.mocked(global.fetch).mockImplementation((input, _init) => {
      const url = String(input)
      if (url.startsWith('/api/admin/attribution/overview')) {
        return createJsonResponse({
          overview: {
            totals: {
              firstTouchUsers: 0,
              signedUpUsers: 0,
              matchedUsers: 0,
              signupConversionRate: 0,
              matchConversionRate: 0,
            },
            channelBreakdown: [],
            campaignBreakdown: [],
            searchKeywordBreakdown: [],
          },
          funnel: {
            firstTouchUsers: 0,
            signedUpUsers: 0,
            matchedUsers: 0,
            signupConversionRate: 0,
            matchConversionRate: 0,
          },
          meta: { isDataReady: false, missingPrerequisites: ['signup_linking'] },
        })
      }

      return createJsonResponse({
        users: [],
        user: null,
        pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
        meta: { isDataReady: false, missingPrerequisites: ['signup_linking'] },
      })
    })

    render(
      <AttributionDashboardClient
        initialSearchParams={{}}
        emptyStateMessage="まだ分析対象データがありません"
        blockedStateTitle="前提機能未投入"
      />
    )

    expect(await screen.findByText('前提機能未投入')).toBeInTheDocument()
    expect(screen.getByText('登録紐付け')).toBeInTheDocument()
  })

  it('renders brand cards, export links, pagination, and user detail with internal_user_id only', async () => {
    vi.mocked(global.fetch).mockImplementation((input, _init) => {
      const url = String(input)
      if (url.startsWith('/api/admin/attribution/overview')) {
        return createJsonResponse({
          overview: {
            totals: {
              firstTouchUsers: 4,
              signedUpUsers: 2,
              matchedUsers: 1,
              signupConversionRate: 0.5,
              matchConversionRate: 0.25,
            },
            channelBreakdown: [
              {
                sourceType: 'paid',
                firstTouchUsers: 4,
                signedUpUsers: 2,
                matchedUsers: 1,
                signupConversionRate: 0.5,
                matchConversionRate: 0.25,
              },
            ],
            campaignBreakdown: [
              {
                utmCampaign: 'spring',
                firstTouchUsers: 4,
                signedUpUsers: 2,
                matchedUsers: 1,
                signupConversionRate: 0.5,
                matchConversionRate: 0.25,
              },
            ],
            searchKeywordBreakdown: [
              {
                searchKeyword: 'kitchen',
                firstTouchUsers: 4,
                signedUpUsers: 2,
                matchedUsers: 1,
                signupConversionRate: 0.5,
                matchConversionRate: 0.25,
              },
            ],
          },
          funnel: {
            firstTouchUsers: 4,
            signedUpUsers: 2,
            matchedUsers: 1,
            signupConversionRate: 0.5,
            matchConversionRate: 0.25,
          },
          meta: { isDataReady: true, missingPrerequisites: [] },
        })
      }

      const requestUrl = new URL(url, 'http://localhost:3000')
      const page = requestUrl.searchParams.get('page')

      if (page === '2') {
        return createJsonResponse({
          users: [
            {
              internal_user_id: 'usr_2',
              firstTouch: {
                attributionId: 'attr_2',
                sourceType: 'paid',
                utmCampaign: 'spring',
                searchKeyword: 'kitchen',
                attributedAt: '2026-03-19T00:00:00Z',
                landingPage: 'https://example.com/lp-2',
                landingPath: '/lp-2',
              },
              latestTouch: null,
              signupLinkedAt: null,
              matchedApplication: null,
            },
          ],
          user: null,
          pagination: { page: 2, limit: 20, total: 21, totalPages: 2 },
          meta: { isDataReady: true, missingPrerequisites: [] },
        })
      }

      return createJsonResponse({
        users: [
          {
            internal_user_id: 'usr_1',
            firstTouch: {
              attributionId: 'attr_1',
              sourceType: 'paid',
              utmCampaign: 'spring',
              searchKeyword: 'kitchen',
              attributedAt: '2026-03-18T00:00:00Z',
              landingPage: 'https://example.com/lp',
              landingPath: '/lp',
            },
            latestTouch: null,
            signupLinkedAt: '2026-03-18T12:00:00Z',
            matchedApplication: {
              applicationId: 'app_1',
              createdAt: '2026-03-19T00:00:00Z',
              updatedAt: '2026-03-19T01:00:00Z',
            },
          },
        ],
        user: null,
        pagination: { page: 1, limit: 20, total: 21, totalPages: 2 },
        meta: { isDataReady: true, missingPrerequisites: [] },
      })
    })

    render(
      <AttributionDashboardClient
        initialSearchParams={{ sourceType: 'paid', utmCampaign: 'spring', searchKeyword: 'kitchen' }}
        emptyStateMessage="まだ分析対象データがありません"
        blockedStateTitle="前提機能未投入"
      />
    )

    expect(await screen.findByText('流入分析')).toBeInTheDocument()
    expect(screen.getByText('初回流入ユーザー')).toBeInTheDocument()

    const card = screen.getByTestId('attribution-kpi-card-first-touch')
    expect(card.className).toContain('bg-white')
    expect(card.className).toContain('rounded-lg')
    expect(card.className).toContain('border-stone-200')

    const jsonExport = screen.getByRole('link', { name: 'JSONエクスポート' })
    const csvExport = screen.getByRole('link', { name: 'CSVエクスポート' })
    expect(jsonExport).toHaveAttribute(
      'href',
      '/api/admin/attribution/export?sourceType=paid&utmCampaign=spring&searchKeyword=kitchen&format=json'
    )
    expect(csvExport).toHaveAttribute(
      'href',
      '/api/admin/attribution/export?sourceType=paid&utmCampaign=spring&searchKeyword=kitchen&format=csv'
    )

    fireEvent.click(screen.getByRole('button', { name: 'usr_1 の詳細を表示' }))
    expect(await screen.findByText('ユーザーID')).toBeInTheDocument()
    expect(screen.getAllByText('usr_1')).toHaveLength(2)
    expect(screen.queryByText('line_user_id')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '次のページ' }))

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/admin/attribution/users?')
      )
    })
    expect((await screen.findAllByText('usr_2')).length).toBeGreaterThan(0)
    await waitFor(() => {
      expect(screen.getAllByText('usr_2').length).toBeGreaterThan(1)
    })
  })

  it('shows an admin error message when either API request fails', async () => {
    vi.mocked(global.fetch).mockResolvedValue({
      ok: false,
      json: async () => ({}),
    } as Response)

    render(
      <AttributionDashboardClient
        initialSearchParams={{}}
        emptyStateMessage="まだ分析対象データがありません"
        blockedStateTitle="前提機能未投入"
      />
    )

    expect(await screen.findByText('流入分析データの取得に失敗しました')).toBeInTheDocument()
  })

  it('renders KPI and funnel values from the dedicated funnel response', async () => {
    vi.mocked(global.fetch).mockImplementation((input, _init) => {
      const url = String(input)
      if (url.startsWith('/api/admin/attribution/overview')) {
        return createJsonResponse({
          overview: {
            totals: {
              firstTouchUsers: 0,
              signedUpUsers: 0,
              matchedUsers: 0,
              signupConversionRate: 0,
              matchConversionRate: 0,
            },
            channelBreakdown: [
              {
                sourceType: 'paid',
                firstTouchUsers: 9,
                signedUpUsers: 3,
                matchedUsers: 1,
                signupConversionRate: 1 / 3,
                matchConversionRate: 1 / 9,
              },
            ],
            campaignBreakdown: [],
            searchKeywordBreakdown: [],
          },
          funnel: {
            firstTouchUsers: 9,
            signedUpUsers: 3,
            matchedUsers: 1,
            signupConversionRate: 1 / 3,
            matchConversionRate: 1 / 9,
          },
          meta: { isDataReady: true, missingPrerequisites: [] },
        })
      }

      return createJsonResponse({
        users: [
          {
            internal_user_id: 'usr_funnel',
            firstTouch: {
              attributionId: 'attr_funnel',
              sourceType: 'paid',
              utmCampaign: 'spring',
              searchKeyword: 'kitchen',
              attributedAt: '2026-03-19T00:00:00Z',
              landingPage: 'https://example.com/lp',
              landingPath: '/lp',
            },
            latestTouch: null,
            signupLinkedAt: '2026-03-19T12:00:00Z',
            matchedApplication: null,
          },
        ],
        user: null,
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        meta: { isDataReady: true, missingPrerequisites: [] },
      })
    })

    render(
      <AttributionDashboardClient
        initialSearchParams={{}}
        emptyStateMessage="まだ分析対象データがありません"
        blockedStateTitle="前提機能未投入"
      />
    )

    expect(await screen.findByText('流入分析')).toBeInTheDocument()
    expect(screen.getByTestId('attribution-kpi-card-first-touch')).toHaveTextContent('9')
    expect(screen.getByTestId('attribution-kpi-card-signup')).toHaveTextContent('3')
    expect(screen.getByTestId('attribution-kpi-card-match')).toHaveTextContent('1')
  })

  it('uses Japanese copy for the dashboard summary and breakdown sections', async () => {
    vi.mocked(global.fetch).mockImplementation((input, _init) => {
      const url = String(input)
      if (url.startsWith('/api/admin/attribution/overview')) {
        return createJsonResponse({
          overview: {
            totals: {
              firstTouchUsers: 1,
              signedUpUsers: 1,
              matchedUsers: 1,
              signupConversionRate: 1,
              matchConversionRate: 1,
            },
            channelBreakdown: [
              {
                sourceType: 'paid',
                firstTouchUsers: 1,
                signedUpUsers: 1,
                matchedUsers: 1,
                signupConversionRate: 1,
                matchConversionRate: 1,
              },
            ],
            campaignBreakdown: [
              {
                utmCampaign: 'spring',
                firstTouchUsers: 1,
                signedUpUsers: 1,
                matchedUsers: 1,
                signupConversionRate: 1,
                matchConversionRate: 1,
              },
            ],
            searchKeywordBreakdown: [
              {
                searchKeyword: 'kitchen',
                firstTouchUsers: 1,
                signedUpUsers: 1,
                matchedUsers: 1,
                signupConversionRate: 1,
                matchConversionRate: 1,
              },
            ],
          },
          funnel: {
            firstTouchUsers: 1,
            signedUpUsers: 1,
            matchedUsers: 1,
            signupConversionRate: 1,
            matchConversionRate: 1,
          },
          meta: { isDataReady: true, missingPrerequisites: [] },
        })
      }

      return createJsonResponse({
        users: [
          {
            internal_user_id: 'usr_1',
            firstTouch: {
              attributionId: 'attr_1',
              sourceType: 'paid',
              utmCampaign: 'spring',
              searchKeyword: 'kitchen',
              attributedAt: '2026-03-19T00:00:00Z',
              landingPage: 'https://example.com/lp-1',
              landingPath: '/lp-1',
            },
            latestTouch: null,
            signupLinkedAt: '2026-03-20T00:00:00Z',
            matchedApplication: { applicationId: 'app_1' },
          },
        ],
        user: null,
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        meta: { isDataReady: true, missingPrerequisites: [] },
      })
    })

    render(
      <AttributionDashboardClient
        initialSearchParams={{}}
        emptyStateMessage="まだ分析対象データがありません"
        blockedStateTitle="前提機能未投入"
      />
    )

    expect(await screen.findByText('流入分析')).toBeInTheDocument()
    expect(
      screen.getByText('主要指標、媒体別の内訳、ユーザーの流れ、エクスポートを1画面で確認できます。')
    ).toBeInTheDocument()
    expect(screen.getByText('媒体別内訳')).toBeInTheDocument()
    expect(screen.getByText('キャンペーン別内訳')).toBeInTheDocument()
    expect(screen.getByText('検索語別内訳')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'usr_1 の詳細を表示' }))
    expect(await screen.findByText('ユーザーID')).toBeInTheDocument()
    expect(screen.getByText('流入ページ')).toBeInTheDocument()
  })
})

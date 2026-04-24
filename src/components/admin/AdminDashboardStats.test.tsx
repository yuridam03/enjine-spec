import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type QueryResult = {
  count: number | null
  error: { message: string } | null
}

const mockFrom = vi.fn()

const defaultQueryResults = (): Record<string, QueryResult[]> => ({
  companies: [
    { count: 5, error: null },
    { count: 20, error: null },
  ],
  projects: [{ count: 3, error: null }],
  job_postings: [{ count: 2, error: null }],
  anti_social_checks: [{ count: 1, error: null }],
  badge_applications: [{ count: 4, error: null }],
})

let queryResults = defaultQueryResults()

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

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: mockFrom,
  }),
}))

import AdminDashboardStats from '@/components/admin/AdminDashboardStats'

function nextResult(table: string) {
  const result = queryResults[table]?.shift()
  if (!result) {
    throw new Error(`Missing mock result for ${table}`)
  }
  return result
}

describe('AdminDashboardStats', () => {
  beforeEach(() => {
    queryResults = defaultQueryResults()
    mockFrom.mockReset()
    mockFrom.mockImplementation((table: string) => ({
      select: () => ({
        eq: async () => nextResult(table),
        in: async () => nextResult(table),
      }),
    }))
  })

  it('renders the stat cards', async () => {
    const page = await AdminDashboardStats()

    render(page)

    expect(screen.getByRole('link', { name: /仮登録企業/ })).toHaveAttribute('href', '/admin/companies')
    expect(screen.getByText('バッジ申請待ち')).toBeInTheDocument()
    expect(screen.getAllByText('20').length).toBeGreaterThan(0)
  })

  it('shows an error state when any stat query fails', async () => {
    queryResults.projects = [{ count: null, error: { message: 'db unavailable' } }]

    const page = await AdminDashboardStats()

    render(page)

    expect(screen.getByText('ダッシュボード指標の取得に失敗しました。時間をおいて再度お試しください。')).toBeInTheDocument()
    expect(screen.queryByText('仮登録企業')).not.toBeInTheDocument()
  })
})

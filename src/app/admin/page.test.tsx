import { render, screen } from '@testing-library/react'
import type { ComponentType } from 'react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/components/admin/AdminDashboardStats', () => ({
  default() {
    throw new Promise(() => {})
  },
  AdminDashboardStatsFallback() {
    return <div>指標を読み込み中...</div>
  },
}))

import AdminDashboardPage from './page'

describe('AdminDashboardPage', () => {
  it('renders the dashboard shell before stats finish loading', () => {
    const DashboardPage = AdminDashboardPage as unknown as ComponentType

    render(<DashboardPage />)

    expect(screen.getByRole('heading', { level: 1, name: '審査待ちサマリー' })).toBeInTheDocument()
    expect(screen.getByText('現在対応が必要な審査・登録状況です。')).toBeInTheDocument()
    expect(screen.getByText('指標を読み込み中...')).toBeInTheDocument()
  })
})

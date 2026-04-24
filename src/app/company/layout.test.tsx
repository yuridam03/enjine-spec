import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import CompanyLayout from './layout'

const { mockUsePathname } = vi.hoisted(() => ({
  mockUsePathname: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  usePathname: mockUsePathname,
}))

describe('CompanyLayout', () => {
  it('shows a plain company title on the company root page', () => {
    mockUsePathname.mockReturnValue('/company')

    render(
      <CompanyLayout>
        <div>content</div>
      </CompanyLayout>
    )

    expect(screen.queryByRole('link', { name: '← 会社情報' })).not.toBeInTheDocument()
    expect(screen.getByText('会社情報')).toBeInTheDocument()
  })

  it('shows company, purchase-orders, member management, and invoices shortcuts in company subpages', () => {
    mockUsePathname.mockReturnValue('/company/members')

    render(
      <CompanyLayout>
        <div>content</div>
      </CompanyLayout>
    )

    expect(screen.getByRole('link', { name: '← 会社情報' }).getAttribute('href')).toBe('/company')
    expect(screen.getByRole('link', { name: '発注書管理' }).getAttribute('href')).toBe('/purchase-orders')
    expect(screen.getByRole('link', { name: 'メンバー管理' }).getAttribute('href')).toBe('/company/members')
    expect(screen.getByRole('link', { name: '請求書' }).getAttribute('href')).toBe('/company/invoices')
  })
})

'use client'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pushMock = vi.fn()

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

import CompanyInvoicesPage from './page'

describe('CompanyInvoicesPage', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    pushMock.mockReset()
  })

  it('renders filters, pagination, and invoice links', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            invoices: [
              {
                id: 'inv_1',
                invoiceNumber: 'INV-00001',
                clientName: '請求先株式会社',
                issueDate: '2026-03-20',
                totalAmount: 110000,
                status: 'draft',
              },
            ],
          }),
      })
      .mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ invoices: [] }),
      })

    render(<CompanyInvoicesPage />)

    await waitFor(() => {
      expect(screen.getByText('請求書一覧')).toBeInTheDocument()
      expect(screen.getByText('INV-00001')).toBeInTheDocument()
    })
    expect(screen.getByRole('link', { name: 'INV-00001' }).getAttribute('href')).toBe(
      '/company/invoices/inv_1'
    )

    fireEvent.change(screen.getByRole('combobox', { name: 'ステータス' }), {
      target: { value: 'issued' },
    })
    fireEvent.change(screen.getByLabelText('取引先名検索'), {
      target: { value: '請求先' },
    })
    fireEvent.change(screen.getByLabelText('発行日開始'), {
      target: { value: '2026-03-01' },
    })
    fireEvent.change(screen.getByLabelText('発行日終了'), {
      target: { value: '2026-03-31' },
    })
    fireEvent.click(screen.getByRole('button', { name: '次へ' }))

    await waitFor(() => {
      const lastCall = String(mockFetch.mock.calls.at(-1)?.[0])
      expect(lastCall).toContain('/api/invoices?')
      expect(lastCall).toContain('status=issued')
      expect(lastCall).toContain('client_name=%E8%AB%8B%E6%B1%82%E5%85%88')
      expect(lastCall).toContain('issue_date_from=2026-03-01')
      expect(lastCall).toContain('issue_date_to=2026-03-31')
      expect(lastCall).toContain('page=2')
      expect(lastCall).toContain('per_page=20')
    })

    fireEvent.click(screen.getByRole('button', { name: '新規作成' }))
    expect(pushMock).toHaveBeenCalledWith('/company/invoices/new')
  })
})

'use client'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pushMock = vi.fn()

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    prefetch,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean }) => (
    <a href={href} data-prefetch={String(prefetch)} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, refresh: vi.fn() }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

import PurchaseOrdersPage from './page'

describe('PurchaseOrdersPage', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    pushMock.mockReset()
  })

  it('renders empty state and default ordering tab', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ purchaseOrders: [] }),
    })

    render(<PurchaseOrdersPage />)

    await waitFor(() => {
      expect(screen.getByText('発注書一覧')).toBeTruthy()
      expect(screen.getByText('発注書の作成・受領・ステータス更新をここで扱う。')).toBeTruthy()
      expect(screen.getByText('発注書はまだありません')).toBeTruthy()
    })
    expect(screen.getByRole('button', { name: '新規発注書作成' })).toBeTruthy()
    expect(mockFetch.mock.calls[0][0]).toContain('/api/purchase-orders?role=ordering')
  })

  it('switches tab and status filter, then renders row links', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            purchaseOrders: [
              {
                id: 'po_1',
                orderNumber: 'PO-001',
                title: '新宿ビル改修',
                totalAmount: 11000,
                status: 'sent',
                createdAt: '2026-03-18T00:00:00.000Z',
                receivingCompany: { id: 'comp_r', name: '協力会社A' },
                orderingCompany: { id: 'comp_o', name: '元請会社B' },
                project: { id: 'prj_1', title: '新宿ビル改修' },
              },
            ],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ purchaseOrders: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            purchaseOrders: [
              {
                id: 'po_1',
                orderNumber: 'PO-001',
                title: '新宿ビル改修',
                totalAmount: 11000,
                status: 'sent',
                createdAt: '2026-03-18T00:00:00.000Z',
                receivingCompany: { id: 'comp_r', name: '協力会社A' },
                orderingCompany: { id: 'comp_o', name: '元請会社B' },
                project: { id: 'prj_1', title: '新宿ビル改修' },
              },
            ],
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ purchaseOrders: [] }),
      })

    render(<PurchaseOrdersPage />)

    await waitFor(() => {
      expect(screen.getByText('PO-001')).toBeTruthy()
      expect(screen.getByText('協力会社A')).toBeTruthy()
    })
    expect(screen.getByRole('link', { name: 'PO-001' }).getAttribute('href')).toBe(
      '/purchase-orders/po_1'
    )

    fireEvent.click(screen.getByRole('button', { name: '次へ' }))
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(2)
      expect(mockFetch.mock.calls[1][0]).toContain('page=2')
    })

    fireEvent.click(screen.getByRole('button', { name: '受注' }))
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(3)
      expect(mockFetch.mock.calls[2][0]).toContain('role=receiving')
    })
    expect(screen.queryByRole('button', { name: '新規発注書作成' })).toBeNull()
    expect(screen.getByText('元請会社B')).toBeTruthy()
    expect(screen.getAllByText('受信済み')).toHaveLength(2)
    expect(screen.getByRole('option', { name: '受信済み' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'PO-001' })).toHaveAttribute('data-prefetch', 'false')

    fireEvent.change(screen.getByRole('combobox', { name: 'ステータス' }), {
      target: { value: 'approved' },
    })
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(4)
      expect(mockFetch.mock.calls[3][0]).toContain('page=1')
      expect(mockFetch.mock.calls[3][0]).toContain('status=approved')
    })
  })
})

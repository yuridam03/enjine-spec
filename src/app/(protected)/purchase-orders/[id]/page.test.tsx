'use client'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pushMock = vi.fn()
const refreshMock = vi.fn()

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
  useParams: () => ({ id: 'po_1' }),
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

Object.defineProperty(window, 'confirm', {
  writable: true,
  value: vi.fn(() => true),
})

Object.defineProperty(window, 'prompt', {
  writable: true,
  value: vi.fn(() => '数量を調整してください'),
})

const detailResponse = {
  purchaseOrder: {
    id: 'po_1',
    applicationId: 'app_1',
    projectId: 'prj_1',
    orderingCompanyId: 'comp_order',
    receivingCompanyId: 'comp_receive',
    orderNumber: 'PO-001',
    title: '新宿ビル改修',
    description: '外壁改修',
    workLocation: '東京都新宿区',
    workPeriodStart: '2026-04-01',
    workPeriodEnd: '2026-04-10',
    paymentTerms: '末締め翌月末払い',
    paymentInformation: '振込先: テスト銀行 新宿支店',
    deliveryConditions: '現場渡し',
    specialConditions: '安全書類提出',
    subtotalAmount: 10000,
    taxAmount: 1000,
    totalAmount: 11000,
    status: 'sent',
    pdfUrl: null,
    rejectionReason: '数量を見直してください',
    createdAt: '2026-03-18T00:00:00.000Z',
    updatedAt: '2026-03-18T00:00:00.000Z',
    items: [
      {
        id: 'poi_1',
        description: '足場材',
        quantity: 2,
        unit: '式',
        unitPrice: 5000,
        taxRate: 10,
        amount: 10000,
        sortOrder: 0,
      },
    ],
    orderingCompany: { id: 'comp_order', name: '元請会社B', address: '東京都', contactInfo: '03-0000-0000' },
    receivingCompany: { id: 'comp_receive', name: '協力会社A', address: '神奈川県', contactInfo: '045-000-0000' },
    project: { id: 'prj_1', title: '新宿ビル改修' },
  },
}

describe('PurchaseOrderDetailPage', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    pushMock.mockReset()
    refreshMock.mockReset()
  })

  it('shows ordering-company actions for draft', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            user: { companyId: 'comp_order', role: 'admin' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            purchaseOrder: { ...detailResponse.purchaseOrder, status: 'draft' },
          }),
      })

    render(<PurchaseOrderDetailPage />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '編集' })).toBeTruthy()
      expect(screen.getByRole('button', { name: '送信' })).toBeTruthy()
      expect(screen.getByRole('button', { name: '削除' })).toBeTruthy()
    })
  })

  it('shows receiving-admin actions for sent and downloads pdf after generation', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            user: { companyId: 'comp_receive', role: 'admin' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(detailResponse),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ pdfUrl: 'https://example.com/generated.pdf' }),
      })

    render(<PurchaseOrderDetailPage />)

    await waitFor(() => {
      expect(screen.getByText('受信済み')).toBeTruthy()
      expect(screen.getByText('振込先: テスト銀行 新宿支店')).toBeTruthy()
      expect(screen.getByRole('button', { name: '承認' })).toBeTruthy()
      expect(screen.getByRole('button', { name: '差し戻し' })).toBeTruthy()
      expect(screen.getByRole('button', { name: 'PDF生成' })).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: 'PDF生成' }))
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/purchase-orders/po_1/pdf', { method: 'POST' })
    })
  })

  it('sends reject reason payload with reason key', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            user: { companyId: 'comp_receive', role: 'admin' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(detailResponse),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            purchaseOrder: { ...detailResponse.purchaseOrder, status: 'rejected' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            user: { companyId: 'comp_receive', role: 'admin' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            purchaseOrder: { ...detailResponse.purchaseOrder, status: 'rejected' },
          }),
      })

    render(<PurchaseOrderDetailPage />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '差し戻し' })).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: '差し戻し' }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/purchase-orders/po_1/reject', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: '数量を調整してください' }),
      })
    })
  })

  it('refetches detail state after approve succeeds', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            user: { companyId: 'comp_receive', role: 'admin' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(detailResponse),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            purchaseOrder: { ...detailResponse.purchaseOrder, status: 'approved' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            user: { companyId: 'comp_receive', role: 'admin' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            purchaseOrder: { ...detailResponse.purchaseOrder, status: 'approved' },
          }),
      })

    render(<PurchaseOrderDetailPage />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '承認' })).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: '承認' }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/purchase-orders/po_1')
    })
    await waitFor(() => {
      expect(refreshMock).toHaveBeenCalled()
    })
  })

  it('shows revert action and rejection reason for rejected ordering company', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            user: { companyId: 'comp_order', role: 'member' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            purchaseOrder: { ...detailResponse.purchaseOrder, status: 'rejected' },
          }),
      })

    render(<PurchaseOrderDetailPage />)

    await waitFor(() => {
      expect(screen.getByText('数量を見直してください')).toBeTruthy()
      expect(screen.getByRole('button', { name: '修正して再送信' })).toBeTruthy()
    })
  })

  it('links to ordering company when viewing as receiving company', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            user: { companyId: 'comp_receive', role: 'admin' },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(detailResponse),
      })

    render(<PurchaseOrderDetailPage />)

    const link = await screen.findByRole('link', { name: '相手企業プロフィール' })
    expect(link.getAttribute('href')).toBe('/companies/comp_order')
  })
})

import PurchaseOrderDetailPage from './page'

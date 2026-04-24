'use client'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pushMock = vi.fn()

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'po_1' }),
  useRouter: () => ({ push: pushMock, refresh: vi.fn() }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

import PurchaseOrderEditPage from './page'

describe('PurchaseOrderEditPage', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    pushMock.mockReset()
  })

  it('redirects to detail page when status is not draft', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          purchaseOrder: {
            id: 'po_1',
            status: 'sent',
          },
        }),
    })

    render(<PurchaseOrderEditPage />)

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith('/purchase-orders/po_1')
    })
  })

  it('shows optimistic lock error on 409 response', async () => {
    mockFetch.mockImplementation((url: string, options?: RequestInit) => {
      if (url === '/api/purchase-orders/po_1' && (!options?.method || options.method === 'GET')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
            purchaseOrder: {
              id: 'po_1',
              applicationId: 'app_1',
              orderNumber: 'PO-001',
              title: '新宿ビル改修',
              description: '',
              workLocation: '',
              workPeriodStart: null,
              workPeriodEnd: null,
              paymentTerms: '',
              paymentInformation: '',
              deliveryConditions: '',
              specialConditions: '',
              subtotalAmount: 0,
              taxAmount: 0,
              totalAmount: 0,
              status: 'draft',
              updatedAt: '2026-03-18T00:00:00.000Z',
              items: [],
              project: { id: 'prj_1', title: '新宿ビル改修' },
              receivingCompany: { id: 'comp_2', name: '協力会社A' },
            },
          }),
        })
      }

      return Promise.resolve({
        ok: false,
        status: 409,
        json: () => Promise.resolve({ error: 'Purchase order has been updated by another user' }),
      })
    })

    render(<PurchaseOrderEditPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('工事名')).toBeTruthy()
    })

    fireEvent.change(screen.getByLabelText('工事名'), { target: { value: '新宿ビル改修 再編集' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => {
      expect(screen.getByText('他のユーザーが編集しました')).toBeTruthy()
    })
  })
})

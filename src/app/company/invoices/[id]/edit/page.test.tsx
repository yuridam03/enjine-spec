'use client'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pushMock = vi.fn()

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'inv_1' }),
  useRouter: () => ({ push: pushMock }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

import CompanyInvoiceEditPage from './page'

describe('CompanyInvoiceEditPage', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    pushMock.mockReset()
  })

  it('loads draft invoice and updates it', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            invoice: {
              id: 'inv_1',
              companyId: 'cmp_issuer',
              clientCompanyId: null,
              clientName: '請求先株式会社',
              clientAddress: null,
              projectId: null,
              orderId: null,
              invoiceNumber: 'INV-00001',
              issueDate: '2026-03-20',
              dueDate: null,
              status: 'draft',
              subtotalAmount: 100000,
              taxAmount8: 0,
              taxAmount10: 10000,
              totalAmount: 110000,
              notes: null,
              pdfUrl: null,
              issuerName: null,
              issuerAddress: null,
              issuerRegistrationNumber: null,
              clientNameSnapshot: null,
              clientAddressSnapshot: null,
              issuedAt: null,
              paymentConfirmedAt: null,
              createdByUserId: 'usr_1',
              createdAt: '2026-03-20T00:00:00.000Z',
              updatedAt: '2026-03-20T00:00:00.000Z',
              items: [
                {
                  id: 'invitm_1',
                  invoiceId: 'inv_1',
                  description: '足場工事',
                  quantity: 2,
                  unit: '式',
                  unitPrice: 50000,
                  taxRate: 10,
                  amount: 100000,
                  sortOrder: 0,
                  createdAt: '2026-03-20T00:00:00.000Z',
                },
              ],
              paymentRecords: [],
            },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ invoice: { id: 'inv_1' } }),
      })

    render(<CompanyInvoiceEditPage />)

    expect(await screen.findByDisplayValue('請求先株式会社')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('備考'), {
      target: { value: '更新備考' },
    })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/invoices/inv_1',
        expect.objectContaining({
          method: 'PATCH',
        })
      )
    })
    expect(pushMock).toHaveBeenCalledWith('/company/invoices/inv_1')
  })
})

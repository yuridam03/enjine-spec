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
  useParams: () => ({ id: 'inv_1' }),
  useRouter: () => ({ push: pushMock, refresh: refreshMock }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

Object.defineProperty(window, 'confirm', {
  writable: true,
  value: vi.fn(() => true),
})

const detailResponse = {
  invoice: {
    id: 'inv_1',
    companyId: 'cmp_issuer',
    clientCompanyId: null,
    clientName: '請求先株式会社',
    clientAddress: '東京都港区1-2-3',
    projectId: 'prj_1',
    orderId: null,
    invoiceNumber: 'INV-00001',
    issueDate: '2026-03-20',
    dueDate: '2026-04-20',
    status: 'issued',
    subtotalAmount: 100000,
    taxAmount8: 0,
    taxAmount10: 10000,
    totalAmount: 110000,
    notes: '備考',
    pdfUrl: '/storage/invoice.pdf',
    issuerName: '元請建設',
    issuerAddress: '東京都千代田区1-2-3',
    issuerRegistrationNumber: 'T1234567890123',
    clientNameSnapshot: '請求先株式会社',
    clientAddressSnapshot: '東京都港区1-2-3',
    issuedAt: '2026-03-20T10:00:00.000Z',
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
    paymentRecords: [
      {
        id: 'pymnt_1',
        invoiceId: 'inv_1',
        amount: 50000,
        paymentDate: '2026-03-25',
        paymentMethod: 'bank_transfer',
        notes: '前受金',
        recordedByUserId: 'usr_1',
        createdAt: '2026-03-25T00:00:00.000Z',
      },
    ],
  },
}

import CompanyInvoiceDetailPage from './page'

describe('CompanyInvoiceDetailPage', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    pushMock.mockReset()
    refreshMock.mockReset()
  })

  it('shows issued actions, payment balance, and posts payment confirmation', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(detailResponse),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            paymentRecord: {
              id: 'pymnt_2',
              invoiceId: 'inv_1',
              amount: 60000,
              paymentDate: '2026-03-26',
              paymentMethod: 'cash',
              notes: null,
              recordedByUserId: 'usr_1',
              createdAt: '2026-03-26T00:00:00.000Z',
            },
          }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ invoice: { ...detailResponse.invoice, status: 'payment_confirmed' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            invoice: {
              ...detailResponse.invoice,
              status: 'payment_confirmed',
              paymentConfirmedAt: '2026-03-26T00:00:00.000Z',
              paymentRecords: [
                ...detailResponse.invoice.paymentRecords,
                {
                  id: 'pymnt_2',
                  invoiceId: 'inv_1',
                  amount: 60000,
                  paymentDate: '2026-03-26',
                  paymentMethod: 'cash',
                  notes: null,
                  recordedByUserId: 'usr_1',
                  createdAt: '2026-03-26T00:00:00.000Z',
                },
              ],
            },
          }),
      })

    render(<CompanyInvoiceDetailPage />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'PDFダウンロード' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: '取消' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: '入金記録追加' })).toBeInTheDocument()
    })

    expect(screen.getByText('入金残高')).toBeInTheDocument()
    expect(screen.getByText('¥60,000')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '入金確認' })).toBeDisabled()

    fireEvent.change(screen.getByLabelText('入金額'), {
      target: { value: '60000' },
    })
    fireEvent.change(screen.getByLabelText('入金日'), {
      target: { value: '2026-03-26' },
    })
    fireEvent.change(screen.getByLabelText('入金方法'), {
      target: { value: 'cash' },
    })

    fireEvent.click(screen.getByRole('button', { name: '入金記録追加' }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/invoices/inv_1/payments',
        expect.objectContaining({ method: 'POST' })
      )
    })

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '入金確認' })).not.toBeDisabled()
    })

    fireEvent.click(screen.getByRole('button', { name: '入金確認' }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith('/api/invoices/inv_1/confirm-payment', { method: 'POST' })
    })
    expect(refreshMock).toHaveBeenCalled()
  })
})

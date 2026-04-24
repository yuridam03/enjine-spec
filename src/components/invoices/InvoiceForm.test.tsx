import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { InvoiceForm } from './InvoiceForm'
import type { InvoiceDetailData, InvoiceFormPayload } from './types'

const onSubmit = vi.fn<(payload: InvoiceFormPayload, action: 'draft' | 'issue') => Promise<void>>()

const initialData: InvoiceDetailData = {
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
  status: 'draft',
  subtotalAmount: 100000,
  taxAmount8: 0,
  taxAmount10: 10000,
  totalAmount: 110000,
  notes: '備考',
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
}

describe('InvoiceForm', () => {
  beforeEach(() => {
    onSubmit.mockReset()
    onSubmit.mockResolvedValue()
  })

  it('adds and removes invoice items while recalculating totals', async () => {
    render(
      <InvoiceForm
        mode="create"
        submitDraftLabel="下書き保存"
        submitIssueLabel="発行する"
        isSubmitting={false}
        serverError={null}
        onSubmit={onSubmit}
      />
    )

    fireEvent.change(screen.getByLabelText('取引先名'), {
      target: { value: '請求先株式会社' },
    })
    fireEvent.change(screen.getByLabelText('発行日'), {
      target: { value: '2026-03-20' },
    })
    fireEvent.change(screen.getByLabelText('支払期限'), {
      target: { value: '2026-04-20' },
    })
    fireEvent.change(screen.getByLabelText('明細1 取引内容'), {
      target: { value: '足場工事' },
    })
    fireEvent.change(screen.getByLabelText('明細1 数量'), {
      target: { value: '2' },
    })
    fireEvent.change(screen.getByLabelText('明細1 単位'), {
      target: { value: '式' },
    })
    fireEvent.change(screen.getByLabelText('明細1 単価'), {
      target: { value: '50000' },
    })

    expect(screen.getByText('小計 ¥100,000')).toBeInTheDocument()
    expect(screen.getByText('税込合計')).toBeInTheDocument()
    expect(screen.getByText('¥110,000')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '明細を追加' }))
    fireEvent.change(screen.getByLabelText('明細2 取引内容'), {
      target: { value: '清掃費' },
    })
    fireEvent.change(screen.getByLabelText('明細2 数量'), {
      target: { value: '1' },
    })
    fireEvent.change(screen.getByLabelText('明細2 単位'), {
      target: { value: '式' },
    })
    fireEvent.change(screen.getByLabelText('明細2 単価'), {
      target: { value: '10000' },
    })
    fireEvent.change(screen.getByLabelText('明細2 税率'), {
      target: { value: '8' },
    })

    expect(screen.getByText('¥120,800')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '明細2を削除' }))

    await waitFor(() => {
      expect(screen.queryByLabelText('明細2 取引内容')).toBeNull()
    })
    expect(screen.getByText('¥110,000')).toBeInTheDocument()
  })

  it('submits issue payload with project and platform client fields', async () => {
    render(
      <InvoiceForm
        mode="edit"
        initialData={initialData}
        submitDraftLabel="保存"
        submitIssueLabel="発行する"
        isSubmitting={false}
        serverError={null}
        onSubmit={onSubmit}
      />
    )

    fireEvent.change(screen.getByLabelText('取引先種別'), {
      target: { value: 'platform' },
    })
    fireEvent.change(screen.getByLabelText('取引先企業ID'), {
      target: { value: 'cmp_client' },
    })
    fireEvent.change(screen.getByLabelText('案件ID'), {
      target: { value: 'prj_2' },
    })
    fireEvent.click(screen.getByRole('button', { name: '発行する' }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          clientCompanyId: 'cmp_client',
          clientName: '請求先株式会社',
          projectId: 'prj_2',
          items: [
            expect.objectContaining({
              description: '足場工事',
              quantity: 2,
              unitPrice: 50000,
              taxRate: 10,
            }),
          ],
        }),
        'issue'
      )
    })
  })
})

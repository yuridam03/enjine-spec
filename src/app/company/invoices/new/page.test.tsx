'use client'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pushMock = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

import CompanyInvoiceNewPage from './page'

describe('CompanyInvoiceNewPage', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    pushMock.mockReset()
  })

  it('creates a draft invoice', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          invoice: { id: 'inv_1' },
        }),
    })

    render(<CompanyInvoiceNewPage />)

    fireEvent.change(screen.getByLabelText('取引先名'), {
      target: { value: '請求先株式会社' },
    })
    fireEvent.change(screen.getByLabelText('発行日'), {
      target: { value: '2026-03-20' },
    })
    fireEvent.change(screen.getByLabelText('明細1 取引内容'), {
      target: { value: '足場工事' },
    })
    fireEvent.change(screen.getByLabelText('明細1 単位'), {
      target: { value: '式' },
    })
    fireEvent.change(screen.getByLabelText('明細1 単価'), {
      target: { value: '50000' },
    })

    fireEvent.click(screen.getByRole('button', { name: '下書き保存' }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/invoices',
        expect.objectContaining({
          method: 'POST',
        })
      )
    })
    expect(pushMock).toHaveBeenCalledWith('/company/invoices/inv_1')
  })
})

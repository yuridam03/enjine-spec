'use client'

import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const pushMock = vi.fn()
const searchParamsMock = new URLSearchParams('applicationId=app_2')

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, refresh: vi.fn() }),
  useSearchParams: () => searchParamsMock,
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

import PurchaseOrderNewPage from './page'

describe('PurchaseOrderNewPage', () => {
  function approvedApplication(id: string, overrides: Record<string, unknown> = {}) {
    return {
      id,
      project: {
        id: `prj_${id}`,
        title: `案件 ${id}`,
        description: `説明 ${id}`,
        location: `場所 ${id}`,
        startDate: '2026-04-10',
        endDate: '2026-04-20',
        compensation: null,
        ...(overrides.project as Record<string, unknown> | undefined),
      },
      applicantCompany: {
        id: `cmp_${id}`,
        name: `会社 ${id}`,
        ...(overrides.applicantCompany as Record<string, unknown> | undefined),
      },
      ...overrides,
    }
  }

  beforeEach(() => {
    mockFetch.mockReset()
    pushMock.mockReset()
  })

  it('prefills title and updates totals in real time', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          applications: [
            {
              ...approvedApplication('app_2', {
                project: {
                  id: 'prj_1',
                  title: '新宿ビル改修',
                },
                applicantCompany: { id: 'comp_2', name: '協力会社A' },
              }),
            },
          ],
        }),
    })

    render(<PurchaseOrderNewPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('工事名')).toHaveValue('新宿ビル改修')
    })
    fireEvent.click(screen.getByRole('button', { name: '明細を追加' }))
    fireEvent.change(screen.getByLabelText('項目名 1'), { target: { value: '足場材' } })
    fireEvent.change(screen.getByLabelText('数量 1'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('単価 1'), { target: { value: '5000' } })

    expect(screen.getByText('小計')).toBeTruthy()
    expect(screen.getByText('¥10,000')).toBeTruthy()
    expect(screen.getByText('¥11,000')).toBeTruthy()
  })

  it('submits purchase order and redirects to detail page', async () => {
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            applications: [
            {
              ...approvedApplication('app_2', {
                project: {
                  id: 'prj_1',
                  title: '新宿ビル改修',
                },
                applicantCompany: { id: 'comp_2', name: '協力会社A' },
              }),
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({
            purchaseOrder: { id: 'po_1' },
          }),
      })

    render(<PurchaseOrderNewPage />)

    await waitFor(() => {
      expect(screen.getByLabelText('マッチング')).toBeTruthy()
    })

    expect(screen.getByText('承認済みマッチングから発注書内容を入力し、確認へ進む。')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('工事名'), { target: { value: '新宿ビル改修' } })
    fireEvent.change(screen.getByLabelText('工事内容'), { target: { value: '外壁改修' } })
    fireEvent.change(screen.getByLabelText('支払情報'), { target: { value: '振込先: テスト銀行' } })
    fireEvent.click(screen.getByRole('button', { name: '確認' }))

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(2)
      expect(pushMock).toHaveBeenCalledWith('/purchase-orders/po_1')
    })

    const submitCall = mockFetch.mock.calls[1]
    expect(submitCall?.[0]).toBe('/api/purchase-orders')
    expect(JSON.parse(String((submitCall?.[1] as RequestInit | undefined)?.body))).toEqual(
      expect.objectContaining({
        paymentInformation: '振込先: テスト銀行',
      })
    )
  })

  it('prefills untouched fields from the selected application after fetch resolves', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () =>
        Promise.resolve({
          applications: [
            approvedApplication('app_2', {
              project: {
                id: 'prj_1',
                title: '新宿ビル改修',
                description: '外壁改修工事',
                location: '東京都新宿区',
                startDate: '2026-04-10',
                endDate: '2026-04-20',
              },
            }),
          ],
        }),
    })

    render(<PurchaseOrderNewPage />)

    await waitFor(() => {
      expect(screen.getByDisplayValue('新宿ビル改修')).toBeInTheDocument()
    })

    expect(screen.getByDisplayValue('外壁改修工事')).toBeInTheDocument()
    expect(screen.getByDisplayValue('東京都新宿区')).toBeInTheDocument()
    expect(screen.getByLabelText('開始日')).toHaveValue('2026-04-10')
    expect(screen.getByLabelText('終了日')).toHaveValue('2026-04-20')
  })

  it('keeps user input when applications arrive after the user has already typed', async () => {
    let resolveFetch: ((value: unknown) => void) | null = null
    mockFetch.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFetch = resolve
      })
    )

    render(<PurchaseOrderNewPage />)

    fireEvent.change(screen.getByLabelText('工事名'), { target: { value: '手入力タイトル' } })

    resolveFetch?.({
      ok: true,
      json: () =>
        Promise.resolve({
          applications: [
            approvedApplication('app_2', {
              project: {
                id: 'prj_1',
                title: '新宿ビル改修',
                description: '外壁改修工事',
                location: '東京都新宿区',
              },
            }),
          ],
        }),
    })

    await waitFor(() => {
      expect(screen.getByLabelText('現場住所')).toHaveValue('東京都新宿区')
    })

    expect(screen.getByLabelText('工事名')).toHaveValue('手入力タイトル')
    expect(screen.getByLabelText('工事内容')).toHaveValue('外壁改修工事')
  })
})

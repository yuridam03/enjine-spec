/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AdminCompanyMergePanel } from './AdminCompanyMergePanel'

describe('AdminCompanyMergePanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    global.fetch = vi.fn()
  })

  it('keeps merge action disabled until target, reason, and MERGE confirmation are present', async () => {
    const mockFetch = vi.mocked(global.fetch)
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        companies: [
          {
            id: 'cmp_TARGET0000000000000001',
            name: '統合先建設',
            address: '東京都港区',
            status: 'active',
          },
        ],
      }),
    } as Response)

    render(<AdminCompanyMergePanel sourceCompanyId="cmp_SOURCE0000000000000001" />)

    fireEvent.change(screen.getByLabelText('統合先企業を検索'), {
      target: { value: '統合先' },
    })
    fireEvent.click(screen.getByRole('button', { name: '検索' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '統合先建設（東京都港区）を選択' })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: '統合先建設（東京都港区）を選択' }))

    const submit = screen.getByRole('button', { name: '会社統合を実行する' })
    expect(submit).toBeDisabled()

    fireEvent.change(screen.getByLabelText('統合理由'), {
      target: { value: '重複登録のため' },
    })
    expect(submit).toBeDisabled()

    fireEvent.change(screen.getByLabelText('確認テキスト'), {
      target: { value: 'MERGE' },
    })
    expect(submit).not.toBeDisabled()
  })

  it('submits merge request and calls onMerged on success', async () => {
    const mockFetch = vi.mocked(global.fetch)
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          companies: [
            {
              id: 'cmp_TARGET0000000000000001',
              name: '統合先建設',
              address: '東京都港区',
              status: 'active',
            },
          ],
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          merge: {
            auditId: 'cma_TEST0000000000000001',
            targetCompanyId: 'cmp_TARGET0000000000000001',
            targetCompanyName: '統合先建設',
          },
        }),
      } as Response)

    const onMerged = vi.fn()

    render(
      <AdminCompanyMergePanel
        sourceCompanyId="cmp_SOURCE0000000000000001"
        onMerged={onMerged}
      />,
    )

    fireEvent.change(screen.getByLabelText('統合先企業を検索'), {
      target: { value: '統合先' },
    })
    fireEvent.click(screen.getByRole('button', { name: '検索' }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '統合先建設（東京都港区）を選択' })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: '統合先建設（東京都港区）を選択' }))
    fireEvent.change(screen.getByLabelText('統合理由'), {
      target: { value: '重複登録のため' },
    })
    fireEvent.change(screen.getByLabelText('確認テキスト'), {
      target: { value: 'MERGE' },
    })
    fireEvent.click(screen.getByRole('button', { name: '会社統合を実行する' }))

    await waitFor(() => {
      expect(onMerged).toHaveBeenCalledWith({
        auditId: 'cma_TEST0000000000000001',
        targetCompanyId: 'cmp_TARGET0000000000000001',
        targetCompanyName: '統合先建設',
      })
    })

    expect(mockFetch).toHaveBeenNthCalledWith(
      2,
      '/api/admin/companies/cmp_SOURCE0000000000000001/merge',
      expect.objectContaining({
        method: 'POST',
      }),
    )
  })
})

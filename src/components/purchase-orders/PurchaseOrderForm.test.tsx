/**
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PurchaseOrderForm } from './PurchaseOrderForm'
import type { ApprovedApplicationOption, PurchaseOrderDetailData } from './types'

function createApplication(
  id: string,
  project: Partial<ApprovedApplicationOption['project']> = {},
): ApprovedApplicationOption {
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
      ...project,
    },
    applicantCompany: {
      id: `cmp_${id}`,
      name: `会社 ${id}`,
    },
  }
}

describe('PurchaseOrderForm', () => {
  it('keeps edited fields while prefilling untouched fields on application switch', async () => {
    render(
      <PurchaseOrderForm
        mode="create"
        applications={[
          createApplication('app_1', {
            title: '初回案件',
            description: '初回説明',
            location: '東京都港区',
          }),
          createApplication('app_2', {
            title: '切替案件',
            description: '',
            location: '大阪府大阪市',
          }),
        ]}
        initialApplicationId="app_1"
        onSubmit={vi.fn()}
        submitLabel="保存"
        isSubmitting={false}
        serverError={null}
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('工事名')).toHaveValue('初回案件')
    })

    fireEvent.change(screen.getByLabelText('工事名'), { target: { value: '手入力タイトル' } })
    fireEvent.change(screen.getByLabelText('マッチング'), { target: { value: 'app_2' } })

    await waitFor(() => {
      expect(screen.getByLabelText('現場住所')).toHaveValue('大阪府大阪市')
    })

    expect(screen.getByLabelText('工事名')).toHaveValue('手入力タイトル')
    expect(screen.getByLabelText('工事内容')).toHaveValue('')
  })

  it('falls back to the first approved application when the requested application is invalid', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)

    render(
      <PurchaseOrderForm
        mode="create"
        applications={[createApplication('app_1', { title: '先頭案件' })]}
        initialApplicationId="app_missing"
        onSubmit={onSubmit}
        submitLabel="保存"
        isSubmitting={false}
        serverError={null}
      />
    )

    await waitFor(() => {
      expect(screen.getByLabelText('マッチング')).toHaveValue('app_1')
    })

    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          applicationId: 'app_1',
          title: '先頭案件',
        })
      )
    })
  })

  it('does not override edit mode fields from application prefill data', async () => {
    const initialData: PurchaseOrderDetailData = {
      id: 'po_1',
      applicationId: 'app_1',
      projectId: 'prj_1',
      orderingCompanyId: 'cmp_1',
      receivingCompanyId: 'cmp_2',
      orderNumber: 'PO-1',
      title: '既存タイトル',
      description: '既存説明',
      workLocation: '既存住所',
      workPeriodStart: '2026-05-01',
      workPeriodEnd: '2026-05-10',
      paymentTerms: null,
      paymentInformation: '既存の振込先',
      deliveryConditions: null,
      specialConditions: null,
      subtotalAmount: 0,
      taxAmount: 0,
      totalAmount: 0,
      status: 'draft',
      pdfUrl: null,
      rejectionReason: null,
      createdAt: '2026-04-07T00:00:00.000Z',
      updatedAt: '2026-04-07T00:00:00.000Z',
      items: [],
      project: { id: 'prj_1', title: '案件 app_1' },
    }

    render(
      <PurchaseOrderForm
        mode="edit"
        applications={[
          createApplication('app_1', {
            title: 'プレフィルされるべきでないタイトル',
            description: 'プレフィルされるべきでない説明',
          }),
        ]}
        initialData={initialData}
        onSubmit={vi.fn()}
        submitLabel="保存"
        isSubmitting={false}
        serverError={null}
      />
    )

    expect(screen.getByLabelText('工事名')).toHaveValue('既存タイトル')
    expect(screen.getByLabelText('工事内容')).toHaveValue('既存説明')
    expect(screen.getByLabelText('現場住所')).toHaveValue('既存住所')
    expect(screen.getByLabelText('支払情報')).toHaveValue('既存の振込先')
  })
})

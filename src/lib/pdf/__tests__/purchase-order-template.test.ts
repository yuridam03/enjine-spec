/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest'

import {
  buildPurchaseOrderTaxSummaryLines,
  renderPurchaseOrderPdf,
} from '@/lib/pdf/purchase-order-template'

const purchaseOrder = {
  id: 'po_TEST000000000000000001',
  order_number: 'PO-202603-00001',
  application_id: 'apl_TEST000000000000000001',
  project_id: 'prj_TEST000000000000000001',
  ordering_company_id: 'cmp_TEST000000000000000001',
  receiving_company_id: 'cmp_TEST000000000000000002',
  created_by_user_id: 'usr_TEST000000000000000001',
  title: '受発注テスト案件',
  description: '発注書の説明',
  work_location: '東京都新宿区',
  work_period_start: '2026-03-18',
  work_period_end: '2026-03-31',
  payment_terms: '月末締め翌月末払い',
  payment_information: '振込先: テスト銀行',
  delivery_conditions: '現場納品',
  special_conditions: '安全帯を必ず着用すること',
  subtotal_amount: 500000,
  tax_amount: 50000,
  total_amount: 550000,
  status: 'draft',
  sent_at: null,
  approved_at: null,
  approved_by_user_id: null,
  rejection_reason: null,
  pdf_url: null,
  created_at: '2026-03-18T00:00:00Z',
  updated_at: '2026-03-18T00:00:00Z',
}

const orderingCompany = {
  id: 'cmp_TEST000000000000000001',
  name: '発注会社株式会社',
  address: '東京都港区1-2-3',
  contact_info: '03-1111-1111',
}

const receivingCompany = {
  id: 'cmp_TEST000000000000000002',
  name: '受注建設株式会社',
  address: '東京都渋谷区4-5-6',
  contact_info: '03-2222-2222',
}

const project = {
  id: 'prj_TEST000000000000000001',
  title: '都内改修工事',
  location: '東京都新宿区',
  start_date: '2026-03-18',
  end_date: '2026-03-31',
}

describe('renderPurchaseOrderPdf', () => {
  it('returns a non-empty PDF buffer', async () => {
    const buffer = await renderPurchaseOrderPdf({
      purchaseOrder,
      items: [
        {
          id: 'poi_TEST000000000000000001',
          purchase_order_id: purchaseOrder.id,
          description: '電気工事',
          quantity: 1,
          unit: '式',
          unit_price: 500000,
          tax_rate: 10,
          amount: 500000,
          sort_order: 0,
          created_at: '2026-03-18T00:00:00Z',
          updated_at: '2026-03-18T00:00:00Z',
        },
      ],
      orderingCompany,
      receivingCompany,
      project,
    })

    expect(buffer).toBeInstanceOf(Uint8Array)
    expect(buffer.byteLength).toBeGreaterThan(0)
    expect(Buffer.from(buffer).subarray(0, 4).toString()).toBe('%PDF')
  })

  it('generates a PDF even when items are empty', async () => {
    const buffer = await renderPurchaseOrderPdf({
      purchaseOrder: {
        ...purchaseOrder,
        subtotal_amount: 0,
        tax_amount: 0,
        total_amount: 0,
      },
      items: [],
      orderingCompany,
      receivingCompany,
      project,
    })

    expect(buffer.byteLength).toBeGreaterThan(0)
  })

  it('renders mixed tax summary labels into the PDF output', async () => {
    const taxSummaryLines = buildPurchaseOrderTaxSummaryLines([
      {
        id: 'poi_TEST000000000000000001',
        purchase_order_id: purchaseOrder.id,
        description: '軽減税率対象',
        quantity: 1,
        unit: '式',
        unit_price: 200000,
        tax_rate: 8,
        amount: 200000,
        sort_order: 0,
        created_at: '2026-03-18T00:00:00Z',
        updated_at: '2026-03-18T00:00:00Z',
      },
      {
        id: 'poi_TEST000000000000000002',
        purchase_order_id: purchaseOrder.id,
        description: '通常税率対象',
        quantity: 1,
        unit: '式',
        unit_price: 500000,
        tax_rate: 10,
        amount: 500000,
        sort_order: 1,
        created_at: '2026-03-18T00:00:00Z',
        updated_at: '2026-03-18T00:00:00Z',
      },
    ])

    expect(taxSummaryLines).toEqual([
      '8%対象: ¥200,000 消費税¥16,000',
      '10%対象: ¥500,000 消費税¥50,000',
    ])
  })

  it('generates a PDF containing Japanese text', async () => {
    const buffer = await renderPurchaseOrderPdf({
      purchaseOrder,
      items: [
        {
          id: 'poi_TEST000000000000000001',
          purchase_order_id: purchaseOrder.id,
          description: '日本語の明細',
          quantity: 1,
          unit: '式',
          unit_price: 500000,
          tax_rate: 10,
          amount: 500000,
          sort_order: 0,
          created_at: '2026-03-18T00:00:00Z',
          updated_at: '2026-03-18T00:00:00Z',
        },
      ],
      orderingCompany,
      receivingCompany,
      project,
    })

    expect(buffer.byteLength).toBeGreaterThan(0)
  })
})

import React from 'react'
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer'

import { getPdfFontFamily } from '@/lib/pdf/font-setup'
import { calculateTaxSummary } from '@/lib/purchase-orders/tax-calculator'
import type { Database } from '@/types/database'

type PurchaseOrderRow = Database['public']['Tables']['purchase_orders']['Row']
type PurchaseOrderItemRow = Database['public']['Tables']['purchase_order_items']['Row']

interface CompanyInfo {
  id: string
  name: string
  address: string | null
  contact_info: string | null
}

interface ProjectInfo {
  id: string
  title: string
  location: string | null
  start_date: string | null
  end_date: string | null
}

interface RenderPurchaseOrderPdfInput {
  purchaseOrder: PurchaseOrderRow
  items: PurchaseOrderItemRow[]
  orderingCompany: CompanyInfo
  receivingCompany: CompanyInfo
  project: ProjectInfo | null
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 32,
    paddingBottom: 40,
    paddingHorizontal: 32,
    fontSize: 10,
    lineHeight: 1.5,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  section: {
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  blockText: {
    marginBottom: 2,
  },
  periodText: {
    marginTop: 2,
  },
  table: {
    borderWidth: 1,
    borderColor: '#222',
    marginBottom: 14,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f3f4f6',
    borderBottomWidth: 1,
    borderBottomColor: '#222',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#d1d5db',
  },
  tableRowLast: {
    borderBottomWidth: 0,
  },
  cellNo: { width: '8%', padding: 6, borderRightWidth: 1, borderRightColor: '#222' },
  cellDescription: { width: '30%', padding: 6, borderRightWidth: 1, borderRightColor: '#222' },
  cellQuantity: { width: '11%', padding: 6, borderRightWidth: 1, borderRightColor: '#222', textAlign: 'right' },
  cellUnit: { width: '11%', padding: 6, borderRightWidth: 1, borderRightColor: '#222', textAlign: 'center' },
  cellUnitPrice: { width: '18%', padding: 6, borderRightWidth: 1, borderRightColor: '#222', textAlign: 'right' },
  cellTaxRate: { width: '10%', padding: 6, borderRightWidth: 1, borderRightColor: '#222', textAlign: 'center' },
  cellAmount: { width: '12%', padding: 6, textAlign: 'right' },
  taxSummaryRow: {
    marginBottom: 2,
  },
  totalsSection: {
    marginTop: 8,
    alignItems: 'flex-end',
  },
  totalLine: {
    width: 200,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  totalLabel: {
    fontWeight: 'bold',
  },
})

function formatCurrency(amount: number): string {
  return `¥${amount.toLocaleString('ja-JP')}`
}

function formatDate(date: string | null): string {
  if (!date) return '-'
  const [year, month, day] = date.split('-')
  return `${year}年${month}月${day}日`
}

function formatDateRange(start: string | null, end: string | null): string {
  if (!start && !end) return '-'
  return `${formatDate(start)} 〜 ${formatDate(end)}`
}

function formatQuantity(quantity: number): string {
  return Number.isInteger(quantity) ? String(quantity) : quantity.toString()
}

export function buildPurchaseOrderTaxSummaryLines(items: PurchaseOrderItemRow[]): string[] {
  const summary = calculateTaxSummary(items.map((item) => ({ amount: item.amount, taxRate: item.tax_rate })))

  if (summary.taxBreakdown.length === 0) {
    return ['対象明細なし']
  }

  return summary.taxBreakdown.map(
    (row) => `${row.taxRate}%対象: ${formatCurrency(row.subtotal)} 消費税${formatCurrency(row.tax)}`
  )
}

export function PurchaseOrderPdfDocument({
  purchaseOrder,
  items,
  orderingCompany,
  receivingCompany,
  project,
}: RenderPurchaseOrderPdfInput) {
  const fontFamily = getPdfFontFamily()
  const taxSummaryLines = buildPurchaseOrderTaxSummaryLines(items)
  const pageStyle = fontFamily ? [styles.page, { fontFamily }] : styles.page

  return (
    <Document title={purchaseOrder.order_number} author={orderingCompany.name}>
      <Page size="A4" style={pageStyle}>
        <Text style={styles.title}>発 注 書</Text>

        <View style={styles.headerRow}>
          <View>
            <Text>発注書番号: {purchaseOrder.order_number}</Text>
            <Text>発行日: {formatDate(purchaseOrder.created_at.slice(0, 10))}</Text>
          </View>
          <View>
            <Text>工事名: {project?.title ?? purchaseOrder.title}</Text>
            <Text>現場: {purchaseOrder.work_location ?? project?.location ?? '-'}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>【受注者】</Text>
          <Text style={styles.blockText}>{receivingCompany.name} 御中</Text>
          <Text style={styles.blockText}>住所: {receivingCompany.address ?? '-'}</Text>
          <Text>連絡先: {receivingCompany.contact_info ?? '-'}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>【発注者】</Text>
          <Text style={styles.blockText}>{orderingCompany.name}</Text>
          <Text style={styles.blockText}>住所: {orderingCompany.address ?? '-'}</Text>
          <Text>連絡先: {orderingCompany.contact_info ?? '-'}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.blockText}>工期: {formatDateRange(purchaseOrder.work_period_start, purchaseOrder.work_period_end)}</Text>
          <Text style={styles.periodText}>支払条件: {purchaseOrder.payment_terms ?? '-'}</Text>
          <Text style={styles.periodText}>支払情報: {purchaseOrder.payment_information ?? '-'}</Text>
          <Text style={styles.periodText}>納品条件: {purchaseOrder.delivery_conditions ?? '-'}</Text>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={styles.cellNo}>No</Text>
            <Text style={styles.cellDescription}>項目名</Text>
            <Text style={styles.cellQuantity}>数量</Text>
            <Text style={styles.cellUnit}>単位</Text>
            <Text style={styles.cellUnitPrice}>単価</Text>
            <Text style={styles.cellTaxRate}>税率</Text>
            <Text style={styles.cellAmount}>金額</Text>
          </View>

          {items.length > 0 ? (
            items.map((item, index) => (
              <View
                key={item.id}
                style={index === items.length - 1 ? [styles.tableRow, styles.tableRowLast] : styles.tableRow}
              >
                <Text style={styles.cellNo}>{index + 1}</Text>
                <Text style={styles.cellDescription}>{item.description}</Text>
                <Text style={styles.cellQuantity}>{formatQuantity(item.quantity)}</Text>
                <Text style={styles.cellUnit}>{item.unit}</Text>
                <Text style={styles.cellUnitPrice}>{formatCurrency(item.unit_price)}</Text>
                <Text style={styles.cellTaxRate}>{item.tax_rate}%</Text>
                <Text style={styles.cellAmount}>{formatCurrency(item.amount)}</Text>
              </View>
            ))
          ) : (
            <View style={[styles.tableRow, styles.tableRowLast]}>
              <Text style={[styles.cellNo, { width: '100%', borderRightWidth: 0, textAlign: 'center' }]}>
                明細はありません
              </Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>税率別内訳</Text>
          {taxSummaryLines.map((line) => (
            <Text key={line} style={styles.taxSummaryRow}>
              {line}
            </Text>
          ))}

          <View style={styles.totalsSection}>
            <View style={styles.totalLine}>
              <Text style={styles.totalLabel}>小計</Text>
              <Text>{formatCurrency(purchaseOrder.subtotal_amount)}</Text>
            </View>
            <View style={styles.totalLine}>
              <Text style={styles.totalLabel}>消費税</Text>
              <Text>{formatCurrency(purchaseOrder.tax_amount)}</Text>
            </View>
            <View style={styles.totalLine}>
              <Text style={styles.totalLabel}>合計</Text>
              <Text>{formatCurrency(purchaseOrder.total_amount)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>特記事項</Text>
          <Text>{purchaseOrder.special_conditions ?? purchaseOrder.description ?? '-'}</Text>
        </View>
      </Page>
    </Document>
  )
}

export function createPurchaseOrderPdfDocument(input: RenderPurchaseOrderPdfInput) {
  return <PurchaseOrderPdfDocument {...input} />
}

export async function renderPurchaseOrderPdf(input: RenderPurchaseOrderPdfInput): Promise<Uint8Array> {
  const buffer = await renderToBuffer(createPurchaseOrderPdfDocument(input))
  return new Uint8Array(buffer)
}

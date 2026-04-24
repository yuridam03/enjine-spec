import React from 'react'
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer'

import { getPdfFontFamily } from '@/lib/pdf/font-setup'
import type { Database } from '@/types/database'

type InvoiceRow = Database['public']['Tables']['invoices']['Row']
type InvoiceItemRow = Database['public']['Tables']['invoice_items']['Row']

interface RenderInvoicePdfInput {
  invoice: InvoiceRow
  items: InvoiceItemRow[]
  preview?: boolean
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 32,
    paddingBottom: 40,
    paddingHorizontal: 32,
    fontSize: 10,
    lineHeight: 1.5,
    position: 'relative',
  },
  watermark: {
    position: 'absolute',
    top: 280,
    left: 120,
    fontSize: 48,
    color: '#cbd5e1',
    transform: 'rotate(-25deg)',
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  recipient: {
    marginBottom: 12,
  },
  totalBox: {
    borderWidth: 1,
    borderColor: '#111827',
    paddingVertical: 8,
    paddingHorizontal: 12,
    minWidth: 180,
  },
  totalLabel: {
    fontSize: 10,
  },
  totalAmount: {
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 4,
  },
  section: {
    marginBottom: 14,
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
  cellDescription: { width: '34%', padding: 6, borderRightWidth: 1, borderRightColor: '#222' },
  cellQuantity: { width: '11%', padding: 6, borderRightWidth: 1, borderRightColor: '#222', textAlign: 'right' },
  cellUnitPrice: { width: '17%', padding: 6, borderRightWidth: 1, borderRightColor: '#222', textAlign: 'right' },
  cellTaxRate: { width: '12%', padding: 6, borderRightWidth: 1, borderRightColor: '#222', textAlign: 'center' },
  cellAmount: { width: '16%', padding: 6, textAlign: 'right' },
  cellUnit: { width: '10%', padding: 6, borderRightWidth: 1, borderRightColor: '#222', textAlign: 'center' },
  totalsSection: {
    marginTop: 8,
    alignItems: 'flex-end',
  },
  totalLine: {
    width: 220,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  heading: {
    fontWeight: 'bold',
    marginBottom: 4,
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

function formatQuantity(quantity: number): string {
  return Number.isInteger(quantity) ? String(quantity) : quantity.toString()
}

function getIssuerName(invoice: InvoiceRow): string {
  return invoice.issuer_name ?? '-'
}

function getIssuerAddress(invoice: InvoiceRow): string {
  return invoice.issuer_address ?? '-'
}

function getIssuerRegistrationNumber(invoice: InvoiceRow): string {
  return invoice.issuer_registration_number ?? '-'
}

function getClientName(invoice: InvoiceRow): string {
  return invoice.client_name_snapshot ?? invoice.client_name
}

function getClientAddress(invoice: InvoiceRow): string {
  return invoice.client_address_snapshot ?? invoice.client_address ?? '-'
}

export function InvoicePdfDocument({ invoice, items, preview = false }: RenderInvoicePdfInput) {
  const fontFamily = getPdfFontFamily()
  const pageStyle = fontFamily ? [styles.page, { fontFamily }] : styles.page

  return (
    <Document title={invoice.invoice_number} author={getIssuerName(invoice)}>
      <Page size="A4" style={pageStyle}>
        {preview ? <Text style={styles.watermark}>下書き</Text> : null}
        <Text style={styles.title}>請 求 書</Text>

        <View style={styles.headerRow}>
          <View style={styles.recipient}>
            <Text>{getClientName(invoice)} 御中</Text>
            <Text>住所: {getClientAddress(invoice)}</Text>
          </View>
          <View style={styles.totalBox}>
            <Text style={styles.totalLabel}>ご請求金額</Text>
            <Text style={styles.totalAmount}>{formatCurrency(invoice.total_amount)}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text>請求書番号: {invoice.invoice_number}</Text>
          <Text>発行日: {formatDate(invoice.issue_date)}</Text>
          <Text>支払期限: {formatDate(invoice.due_date)}</Text>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={styles.cellDescription}>内容</Text>
            <Text style={styles.cellQuantity}>数量</Text>
            <Text style={styles.cellUnit}>単位</Text>
            <Text style={styles.cellUnitPrice}>単価</Text>
            <Text style={styles.cellTaxRate}>税率</Text>
            <Text style={styles.cellAmount}>金額</Text>
          </View>
          {items.map((item, index) => (
            <View
              key={item.id}
              style={index === items.length - 1 ? [styles.tableRow, styles.tableRowLast] : styles.tableRow}
            >
              <Text style={styles.cellDescription}>{item.description}</Text>
              <Text style={styles.cellQuantity}>{formatQuantity(item.quantity)}</Text>
              <Text style={styles.cellUnit}>{item.unit ?? '-'}</Text>
              <Text style={styles.cellUnitPrice}>{formatCurrency(item.unit_price)}</Text>
              <Text style={styles.cellTaxRate}>{item.tax_rate}%</Text>
              <Text style={styles.cellAmount}>{formatCurrency(item.amount)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.totalsSection}>
          <View style={styles.totalLine}>
            <Text>小計（税抜）</Text>
            <Text>{formatCurrency(invoice.subtotal_amount)}</Text>
          </View>
          <View style={styles.totalLine}>
            <Text>消費税（10%）</Text>
            <Text>{formatCurrency(invoice.tax_amount_10)}</Text>
          </View>
          <View style={styles.totalLine}>
            <Text>消費税（8%）</Text>
            <Text>{formatCurrency(invoice.tax_amount_8)}</Text>
          </View>
          <View style={styles.totalLine}>
            <Text style={styles.heading}>合計</Text>
            <Text style={styles.heading}>{formatCurrency(invoice.total_amount)}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.heading}>発行元</Text>
          <Text>{getIssuerName(invoice)}</Text>
          <Text>登録番号: {getIssuerRegistrationNumber(invoice)}</Text>
          <Text>住所: {getIssuerAddress(invoice)}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.heading}>備考</Text>
          <Text>{invoice.notes ?? '-'}</Text>
        </View>
      </Page>
    </Document>
  )
}

export async function renderInvoicePdf(input: RenderInvoicePdfInput): Promise<Uint8Array> {
  const buffer = await renderToBuffer(<InvoicePdfDocument {...input} />)
  return new Uint8Array(buffer)
}

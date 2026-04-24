'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'

import { InvoiceStatusBadge } from '@/components/invoices/InvoiceStatusBadge'
import { formatCurrency, formatDate } from '@/components/invoices/utils'
import type { InvoiceDetailData, PaymentMethod, PaymentRecordData } from '@/components/invoices/types'

type PaymentFormState = {
  amount: string
  paymentDate: string
  paymentMethod: PaymentMethod
  notes: string
}

const EMPTY_PAYMENT_FORM: PaymentFormState = {
  amount: '',
  paymentDate: '',
  paymentMethod: 'bank_transfer',
  notes: '',
}

export default function CompanyInvoiceDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const [invoice, setInvoice] = useState<InvoiceDetailData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [paymentForm, setPaymentForm] = useState<PaymentFormState>(EMPTY_PAYMENT_FORM)

  const loadInvoice = useCallback(async () => {
    const response = await fetch(`/api/invoices/${params.id}`)
    if (!response.ok) {
      setError('請求書の取得に失敗しました')
      return
    }

    const data = await response.json()
    setInvoice(data.invoice)
    setError(null)
  }, [params.id])

  useEffect(() => {
    void loadInvoice()
  }, [loadInvoice])

  const paidAmount = useMemo(
    () => invoice?.paymentRecords.reduce((sum, record) => sum + record.amount, 0) ?? 0,
    [invoice]
  )
  const remainingAmount = Math.max((invoice?.totalAmount ?? 0) - paidAmount, 0)

  async function addPaymentRecord() {
    if (!invoice) return

    const response = await fetch(`/api/invoices/${invoice.id}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: Number(paymentForm.amount),
        paymentDate: paymentForm.paymentDate,
        paymentMethod: paymentForm.paymentMethod,
        notes: paymentForm.notes || null,
      }),
    })

    if (!response.ok) {
      const data = await response.json()
      setError(data.error ?? '入金記録の追加に失敗しました')
      return
    }

    const data = await response.json()
    const paymentRecord = data.paymentRecord as PaymentRecordData
    setInvoice((current) =>
      current
        ? {
            ...current,
            paymentRecords: [paymentRecord, ...current.paymentRecords],
          }
        : current
    )
    setPaymentForm(EMPTY_PAYMENT_FORM)
    setError(null)
  }

  async function confirmPayment() {
    if (!invoice) return

    const response = await fetch(`/api/invoices/${invoice.id}/confirm-payment`, {
      method: 'POST',
    })
    if (!response.ok) {
      const data = await response.json()
      setError(data.error ?? '入金確認に失敗しました')
      return
    }

    await loadInvoice()
    router.refresh()
  }

  async function runSimpleAction(action: 'issue' | 'cancel') {
    if (!invoice) return

    const response = await fetch(`/api/invoices/${invoice.id}/${action}`, {
      method: 'POST',
    })
    if (!response.ok) {
      const data = await response.json()
      setError(data.error ?? '更新に失敗しました')
      return
    }

    await loadInvoice()
    router.refresh()
  }

  async function downloadPdf() {
    if (!invoice) return
    const response = await fetch(`/api/invoices/${invoice.id}/pdf`)
    if (!response.ok) {
      setError('PDFダウンロードに失敗しました')
      return
    }
    if (response.url) {
      window.location.assign(response.url)
    }
  }

  async function deleteDraftInvoice() {
    if (!invoice) return
    const response = await fetch(`/api/invoices/${invoice.id}`, {
      method: 'DELETE',
    })
    if (!response.ok) {
      setError('削除に失敗しました')
      return
    }
    router.push('/company/invoices')
  }

  if (!invoice) {
    return <div className="py-6 text-sm text-stone-500">{error ?? '読み込み中...'}</div>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-sm text-stone-500">{invoice.invoiceNumber}</p>
          <h1 className="font-serif text-2xl font-bold text-stone-900">{invoice.clientName}</h1>
        </div>
        <InvoiceStatusBadge status={invoice.status} />
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <section className="rounded-lg border border-stone-200 bg-white p-4">
            <h2 className="font-serif text-lg font-bold text-stone-900">請求書プレビュー</h2>
            <dl className="mt-4 grid gap-3 text-sm text-stone-700 md:grid-cols-2">
              <InfoItem label="発行元" value={invoice.issuerName ?? '未発行'} />
              <InfoItem label="登録番号" value={invoice.issuerRegistrationNumber ?? '未設定'} />
              <InfoItem label="取引先" value={invoice.clientNameSnapshot ?? invoice.clientName} />
              <InfoItem label="取引先住所" value={invoice.clientAddressSnapshot ?? invoice.clientAddress ?? '未設定'} />
              <InfoItem label="発行日" value={formatDate(invoice.issueDate)} />
              <InfoItem label="支払期限" value={formatDate(invoice.dueDate)} />
            </dl>
          </section>

          <section className="rounded-lg border border-stone-200 bg-white p-4">
            <h2 className="font-serif text-lg font-bold text-stone-900">明細</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-stone-50 text-left text-stone-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">取引内容</th>
                    <th className="px-3 py-2 font-medium">数量</th>
                    <th className="px-3 py-2 font-medium">単位</th>
                    <th className="px-3 py-2 font-medium">単価</th>
                    <th className="px-3 py-2 font-medium">税率</th>
                    <th className="px-3 py-2 font-medium">金額</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.map((item) => (
                    <tr key={item.id} className="border-t border-stone-200">
                      <td className="px-3 py-2">{item.description}</td>
                      <td className="px-3 py-2">{item.quantity}</td>
                      <td className="px-3 py-2">{item.unit}</td>
                      <td className="px-3 py-2">{formatCurrency(item.unitPrice)}</td>
                      <td className="px-3 py-2">{item.taxRate}%</td>
                      <td className="px-3 py-2">{formatCurrency(item.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-lg border border-stone-200 bg-white p-4">
            <h2 className="font-serif text-lg font-bold text-stone-900">入金記録</h2>
            <div className="mt-4 space-y-3">
              {invoice.paymentRecords.map((record) => (
                <div key={record.id} className="rounded-lg border border-stone-200 p-3 text-sm text-stone-700">
                  <p>{formatDate(record.paymentDate)}</p>
                  <p>{formatCurrency(record.amount)}</p>
                  <p>{record.paymentMethod}</p>
                  <p>{record.notes ?? '備考なし'}</p>
                </div>
              ))}
              {invoice.paymentRecords.length === 0 && (
                <p className="text-sm text-stone-500">入金記録はまだありません</p>
              )}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section className="rounded-lg border border-stone-200 bg-white p-4">
            <h2 className="font-serif text-lg font-bold text-stone-900">合計</h2>
            <dl className="mt-4 space-y-2 text-sm text-stone-700">
              <div className="flex items-center justify-between">
                <dt>請求額</dt>
                <dd>{formatCurrency(invoice.totalAmount)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt>入金済</dt>
                <dd>{formatCurrency(paidAmount)}</dd>
              </div>
              <div className="flex items-center justify-between border-t border-stone-200 pt-2 text-base font-semibold text-stone-900">
                <dt>入金残高</dt>
                <dd>{formatCurrency(remainingAmount)}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-lg border border-stone-200 bg-white p-4 space-y-3">
            {invoice.status === 'draft' && (
              <>
                <button
                  type="button"
                  onClick={() => router.push(`/company/invoices/${invoice.id}/edit`)}
                  className="w-full rounded-lg bg-brand-primary px-4 py-3 text-sm font-medium text-white hover:bg-brand-primary-hover"
                >
                  編集
                </button>
                <button
                  type="button"
                  onClick={() => window.confirm('発行しますか？') && void runSimpleAction('issue')}
                  className="w-full rounded-lg border border-brand-primary px-4 py-3 text-sm font-medium text-brand-primary hover:bg-brand-primary-light"
                >
                  発行する
                </button>
                <button
                  type="button"
                  onClick={() => window.confirm('削除しますか？') && void deleteDraftInvoice()}
                  className="w-full rounded-lg border border-red-300 px-4 py-3 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  削除
                </button>
              </>
            )}

            {(invoice.status === 'issued' || invoice.status === 'payment_confirmed') && (
              <button
                type="button"
                onClick={() => void downloadPdf()}
                className="w-full rounded-lg border border-stone-300 px-4 py-3 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                PDFダウンロード
              </button>
            )}

            {invoice.status === 'issued' && (
              <>
                <button
                  type="button"
                  onClick={() => window.confirm('取消しますか？') && void runSimpleAction('cancel')}
                  className="w-full rounded-lg border border-stone-300 px-4 py-3 text-sm font-medium text-stone-700 hover:bg-stone-50"
                >
                  取消
                </button>

                <div className="space-y-3 rounded-lg border border-stone-200 p-3">
                  <label className="block text-sm text-stone-700">
                    <span className="mb-1 block">入金額</span>
                    <input
                      aria-label="入金額"
                      type="number"
                      value={paymentForm.amount}
                      onChange={(event) => setPaymentForm((current) => ({ ...current, amount: event.target.value }))}
                      className="w-full rounded-lg border border-stone-300 px-3 py-2"
                    />
                  </label>
                  <label className="block text-sm text-stone-700">
                    <span className="mb-1 block">入金日</span>
                    <input
                      aria-label="入金日"
                      type="date"
                      value={paymentForm.paymentDate}
                      onChange={(event) =>
                        setPaymentForm((current) => ({ ...current, paymentDate: event.target.value }))
                      }
                      className="w-full rounded-lg border border-stone-300 px-3 py-2"
                    />
                  </label>
                  <label className="block text-sm text-stone-700">
                    <span className="mb-1 block">入金方法</span>
                    <select
                      aria-label="入金方法"
                      value={paymentForm.paymentMethod}
                      onChange={(event) =>
                        setPaymentForm((current) => ({
                          ...current,
                          paymentMethod: event.target.value as PaymentMethod,
                        }))
                      }
                      className="w-full rounded-lg border border-stone-300 px-3 py-2"
                    >
                      <option value="bank_transfer">bank_transfer</option>
                      <option value="cash">cash</option>
                      <option value="other">other</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => void addPaymentRecord()}
                    className="w-full rounded-lg bg-stone-900 px-4 py-3 text-sm font-medium text-white hover:bg-stone-800"
                  >
                    入金記録追加
                  </button>
                </div>

                <button
                  type="button"
                  disabled={remainingAmount > 0}
                  onClick={() => void confirmPayment()}
                  className="w-full rounded-lg bg-emerald-600 px-4 py-3 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  入金確認
                </button>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm font-medium text-stone-500">{label}</dt>
      <dd className="mt-1 text-sm text-stone-900">{value}</dd>
    </div>
  )
}

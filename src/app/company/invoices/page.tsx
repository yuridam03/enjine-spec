'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

import { InvoiceStatusBadge } from '@/components/invoices/InvoiceStatusBadge'
import { formatCurrency, formatDate } from '@/components/invoices/utils'
import type { InvoiceListItem } from '@/components/invoices/types'

const STATUS_OPTIONS = [
  { value: '', label: '全て' },
  { value: 'draft', label: '下書き' },
  { value: 'issued', label: '発行済' },
  { value: 'payment_confirmed', label: '入金確認済' },
  { value: 'cancelled', label: '取消' },
] as const

export default function CompanyInvoicesPage() {
  const router = useRouter()
  const [status, setStatus] = useState('')
  const [clientName, setClientName] = useState('')
  const [issueDateFrom, setIssueDateFrom] = useState('')
  const [issueDateTo, setIssueDateTo] = useState('')
  const [page, setPage] = useState(1)
  const [invoices, setInvoices] = useState<InvoiceListItem[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      setIsLoading(true)
      const params = new URLSearchParams({
        page: String(page),
        per_page: '20',
      })
      if (status) params.set('status', status)
      if (clientName) params.set('client_name', clientName)
      if (issueDateFrom) params.set('issue_date_from', issueDateFrom)
      if (issueDateTo) params.set('issue_date_to', issueDateTo)

      const response = await fetch(`/api/invoices?${params.toString()}`, {
        signal: controller.signal,
      })
      if (!response.ok) {
        setInvoices([])
        setIsLoading(false)
        return
      }

      const data = await response.json()
      setInvoices(data.invoices ?? [])
      setIsLoading(false)
    }

    void load()

    return () => controller.abort()
  }, [clientName, issueDateFrom, issueDateTo, page, status])

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-bold text-stone-900">請求書一覧</h1>
          <p className="text-sm text-stone-500">作成済み請求書の確認、発行、入金管理を行う。</p>
        </div>
        <button
          type="button"
          onClick={() => router.push('/company/invoices/new')}
          className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover"
        >
          新規作成
        </button>
      </div>

      <div className="grid gap-3 rounded-lg border border-stone-200 bg-white p-4 md:grid-cols-4">
        <label className="text-sm text-stone-700">
          <span className="mb-1 block">ステータス</span>
          <select
            aria-label="ステータス"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value)
              setPage(1)
            }}
            className="w-full rounded-lg border border-stone-300 px-3 py-2"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="text-sm text-stone-700">
          <span className="mb-1 block">取引先名</span>
          <input
            aria-label="取引先名検索"
            value={clientName}
            onChange={(event) => {
              setClientName(event.target.value)
              setPage(1)
            }}
            className="w-full rounded-lg border border-stone-300 px-3 py-2"
          />
        </label>

        <label className="text-sm text-stone-700">
          <span className="mb-1 block">発行日開始</span>
          <input
            aria-label="発行日開始"
            type="date"
            value={issueDateFrom}
            onChange={(event) => {
              setIssueDateFrom(event.target.value)
              setPage(1)
            }}
            className="w-full rounded-lg border border-stone-300 px-3 py-2"
          />
        </label>

        <label className="text-sm text-stone-700">
          <span className="mb-1 block">発行日終了</span>
          <input
            aria-label="発行日終了"
            type="date"
            value={issueDateTo}
            onChange={(event) => {
              setIssueDateTo(event.target.value)
              setPage(1)
            }}
            className="w-full rounded-lg border border-stone-300 px-3 py-2"
          />
        </label>
      </div>

      <div className="space-y-4">
        {isLoading ? (
          <div className="rounded-lg border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            読み込み中...
          </div>
        ) : invoices.length === 0 ? (
          <div className="rounded-lg border border-dashed border-stone-300 bg-stone-50 p-8 text-center text-sm text-stone-500">
            請求書はまだありません
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
            <table className="min-w-full text-sm">
              <thead className="bg-stone-50 text-left text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-medium">請求書番号</th>
                  <th className="px-4 py-3 font-medium">取引先</th>
                  <th className="px-4 py-3 font-medium">発行日</th>
                  <th className="px-4 py-3 font-medium">合計金額</th>
                  <th className="px-4 py-3 font-medium">ステータス</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => (
                  <tr key={invoice.id} className="border-t border-stone-200">
                    <td className="px-4 py-3 font-medium text-brand-primary">
                      <Link href={`/company/invoices/${invoice.id}`}>{invoice.invoiceNumber}</Link>
                    </td>
                    <td className="px-4 py-3 text-stone-900">{invoice.clientName}</td>
                    <td className="px-4 py-3 text-stone-700">{formatDate(invoice.issueDate)}</td>
                    <td className="px-4 py-3 text-stone-700">{formatCurrency(invoice.totalAmount)}</td>
                    <td className="px-4 py-3">
                      <InvoiceStatusBadge status={invoice.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page === 1}
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 disabled:opacity-50"
          >
            前へ
          </button>
          <button
            type="button"
            onClick={() => setPage((current) => current + 1)}
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
          >
            次へ
          </button>
        </div>
      </div>
    </div>
  )
}

'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

import {
  getPurchaseOrderStatusLabel,
  PurchaseOrderStatusBadge,
} from '@/components/purchase-orders/PurchaseOrderStatusBadge'
import type { PurchaseOrderListItem } from '@/components/purchase-orders/types'
import { formatCurrency } from '@/components/purchase-orders/utils'

const TABS = [
  { value: 'ordering', label: '発注' },
  { value: 'receiving', label: '受注' },
] as const

const STATUS_OPTION_VALUES = ['', 'draft', 'sent', 'approved', 'rejected', 'completed', 'cancelled'] as const

export default function PurchaseOrdersPage() {
  const router = useRouter()
  const [role, setRole] = useState<'ordering' | 'receiving'>('ordering')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderListItem[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      setIsLoading(true)
      const params = new URLSearchParams({ role, page: String(page), limit: '20' })
      if (status) params.set('status', status)

      const response = await fetch(`/api/purchase-orders?${params.toString()}`, {
        signal: controller.signal,
      })
      if (!response.ok) {
        setPurchaseOrders([])
        setIsLoading(false)
        return
      }

      const data = await response.json()
      setPurchaseOrders(data.purchaseOrders ?? [])
      setIsLoading(false)
    }

    void load()

    return () => controller.abort()
  }, [page, role, status])

  function handleRoleChange(nextRole: 'ordering' | 'receiving') {
    setRole(nextRole)
    setPage(1)
  }

  function handleStatusChange(nextStatus: string) {
    setStatus(nextStatus)
    setPage(1)
  }

  const statusOptions = STATUS_OPTION_VALUES.map((value) => ({
    value,
    label: value === '' ? '全て' : getPurchaseOrderStatusLabel(value, role),
  }))

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-bold text-stone-900">発注書一覧</h1>
          <p className="text-sm text-stone-500">発注書の作成・受領・ステータス更新をここで扱う。</p>
        </div>
        {role === 'ordering' && (
          <button
            type="button"
            onClick={() => router.push('/purchase-orders/new')}
            className="inline-flex items-center justify-center rounded-lg bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover"
          >
            新規発注書作成
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-lg border border-stone-200 bg-white p-4 md:flex-row md:items-center md:justify-between">
        <div className="flex gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => handleRoleChange(tab.value)}
              className={`rounded-full px-4 py-2 text-sm font-medium ${
                role === tab.value
                  ? 'bg-brand-primary text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <label className="text-sm text-stone-700">
          <span className="sr-only">ステータス</span>
          <select
            aria-label="ステータス"
            value={status}
            onChange={(event) => handleStatusChange(event.target.value)}
            className="rounded-lg border border-stone-300 px-3 py-2"
          >
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {isLoading ? (
        <div className="rounded-lg border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
          読み込み中...
        </div>
      ) : purchaseOrders.length === 0 ? (
        <div className="rounded-lg border border-dashed border-stone-300 bg-stone-50 p-8 text-center text-sm text-stone-500">
          発注書はまだありません
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
            <table className="min-w-full text-sm">
              <thead className="bg-stone-50 text-left text-stone-500">
                <tr>
                  <th className="px-4 py-3 font-medium">発注書番号</th>
                  <th className="px-4 py-3 font-medium">工事名</th>
                  <th className="px-4 py-3 font-medium">相手企業名</th>
                  <th className="px-4 py-3 font-medium">金額（税込）</th>
                  <th className="px-4 py-3 font-medium">ステータス</th>
                  <th className="px-4 py-3 font-medium">作成日</th>
                </tr>
              </thead>
              <tbody>
                {purchaseOrders.map((purchaseOrder) => {
                  const partnerName =
                    role === 'ordering'
                      ? purchaseOrder.receivingCompany?.name
                      : purchaseOrder.orderingCompany?.name

                  return (
                    <tr key={purchaseOrder.id} className="border-t border-stone-200">
                      <td className="px-4 py-3 font-medium text-brand-primary">
                        <Link href={`/purchase-orders/${purchaseOrder.id}`} prefetch={false}>
                          {purchaseOrder.orderNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-stone-900">
                        {purchaseOrder.project?.title ?? purchaseOrder.title}
                      </td>
                      <td className="px-4 py-3 text-stone-700">{partnerName ?? '-'}</td>
                      <td className="px-4 py-3 text-stone-700">{formatCurrency(purchaseOrder.totalAmount)}</td>
                      <td className="px-4 py-3">
                        <PurchaseOrderStatusBadge status={purchaseOrder.status} audience={role} />
                      </td>
                      <td className="px-4 py-3 text-stone-500">
                        {new Date(purchaseOrder.createdAt).toLocaleDateString('ja-JP')}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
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
              className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 disabled:opacity-50"
            >
              次へ
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

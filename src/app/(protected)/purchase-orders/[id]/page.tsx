'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'

import { PurchaseOrderItemsTable } from '@/components/purchase-orders/PurchaseOrderItemsTable'
import { PurchaseOrderStatusBadge } from '@/components/purchase-orders/PurchaseOrderStatusBadge'
import { TaxSummary } from '@/components/purchase-orders/TaxSummary'
import type { PurchaseOrderDetailData } from '@/components/purchase-orders/types'
import { formatDate, summarizeItems } from '@/components/purchase-orders/utils'

interface CurrentUser {
  companyId: string | null
  role: string
}

export default function PurchaseOrderDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null)
  const [purchaseOrder, setPurchaseOrder] = useState<PurchaseOrderDetailData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadPurchaseOrder = useCallback(async () => {
    try {
      const [userResponse, detailResponse] = await Promise.all([
        fetch('/api/users/me'),
        fetch(`/api/purchase-orders/${params.id}`),
      ])

      if (userResponse.ok) {
        const userData = await userResponse.json()
        setCurrentUser({
          companyId: userData.user.companyId ?? null,
          role: userData.user.role,
        })
      }

      if (!detailResponse.ok) {
        setError('発注書の取得に失敗しました')
        return
      }

      const detailData = await detailResponse.json()
      setPurchaseOrder(detailData.purchaseOrder)
      setError(null)
    } catch {
      setError('発注書の取得に失敗しました')
    }
  }, [params.id])

  useEffect(() => {
    queueMicrotask(() => {
      void loadPurchaseOrder()
    })
  }, [loadPurchaseOrder])

  const summary = useMemo(() => summarizeItems(purchaseOrder?.items ?? []), [purchaseOrder])

  if (!purchaseOrder) {
    return <div className="px-4 py-6 text-sm text-stone-500">{error ?? '読み込み中...'}</div>
  }

  const order = purchaseOrder

  const isOrderingCompany = currentUser?.companyId === order.orderingCompanyId
  const isReceivingCompany = currentUser?.companyId === order.receivingCompanyId
  const isAdmin = currentUser?.role === 'admin'
  const partnerCompany = isReceivingCompany ? order.orderingCompany : order.receivingCompany
  const statusAudience = isReceivingCompany ? 'receiving' : 'ordering'

  async function runAction(action: string, body?: Record<string, unknown>) {
    const response = await fetch(`/api/purchase-orders/${order.id}/${action}`, {
      method: 'POST',
      ...(body
        ? {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : {}),
    })

    if (!response.ok) {
      try {
        const data = await response.json()
        setError(data.error ?? '更新に失敗しました')
      } catch {
        setError('更新に失敗しました')
      }
      return
    }

    if (action === 'revert') {
      router.push(`/purchase-orders/${order.id}/edit`)
      return
    }

    await loadPurchaseOrder()
    router.refresh()
  }

  async function handlePdf() {
    const method = order.pdfUrl ? 'GET' : 'POST'
    const response = await fetch(`/api/purchase-orders/${order.id}/pdf`, { method })
    if (!response.ok) {
      setError('PDF処理に失敗しました')
      return
    }
    const data = await response.json()
    if (!order.pdfUrl && data.pdfUrl) {
      setPurchaseOrder({ ...order, pdfUrl: data.pdfUrl })
      return
    }
    if (data.downloadUrl) {
      window.location.assign(data.downloadUrl)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="text-sm text-stone-500">{order.orderNumber}</p>
          <h1 className="font-serif text-2xl font-bold text-stone-900">{order.title}</h1>
        </div>
        <PurchaseOrderStatusBadge status={order.status} audience={statusAudience} />
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {order.status === 'rejected' && order.rejectionReason && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {order.rejectionReason}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <section className="rounded-lg border border-stone-200 bg-white p-4 space-y-3">
            <h2 className="font-serif text-lg font-bold text-stone-900">発注情報</h2>
            <InfoItem label="発注元" value={order.orderingCompany?.name ?? '-'} />
            <InfoItem label="受注先" value={order.receivingCompany?.name ?? '-'} />
            <InfoItem label="工事内容" value={order.description ?? '未設定'} />
            <InfoItem label="現場住所" value={order.workLocation ?? '未設定'} />
            <InfoItem
              label="工期"
              value={`${formatDate(order.workPeriodStart)} 〜 ${formatDate(order.workPeriodEnd)}`}
            />
            <InfoItem label="支払条件" value={order.paymentTerms ?? '未設定'} />
            <InfoItem label="支払情報" value={order.paymentInformation ?? '未設定'} />
            <InfoItem label="納品条件" value={order.deliveryConditions ?? '未設定'} />
            <InfoItem label="特記事項" value={order.specialConditions ?? '未設定'} />
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-lg font-bold text-stone-900">明細</h2>
            <PurchaseOrderItemsTable items={order.items} />
          </section>
        </div>

        <div className="space-y-4">
          <TaxSummary summary={summary} />

          <div className="rounded-lg border border-stone-200 bg-white p-4 space-y-3">
            {order.status === 'draft' && isOrderingCompany && (
              <>
                <button
                  type="button"
                  onClick={() => router.push(`/purchase-orders/${order.id}/edit`)}
                  className="w-full rounded-lg bg-brand-primary px-4 py-3 text-sm font-medium text-white hover:bg-brand-primary-hover"
                >
                  編集
                </button>
                <button
                  type="button"
                  onClick={() => window.confirm('送信しますか？') && void runAction('send')}
                  className="w-full rounded-lg border border-brand-primary px-4 py-3 text-sm font-medium text-brand-primary hover:bg-brand-primary-light"
                >
                  送信
                </button>
                <button
                  type="button"
                  onClick={() => window.confirm('削除しますか？') && void fetch(`/api/purchase-orders/${order.id}`, { method: 'DELETE' }).then(() => router.push('/purchase-orders'))}
                  className="w-full rounded-lg border border-red-300 px-4 py-3 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  削除
                </button>
              </>
            )}

            {order.status === 'sent' && isReceivingCompany && isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => window.confirm('承認しますか？') && void runAction('approve')}
                  className="w-full rounded-lg bg-green-600 px-4 py-3 text-sm font-medium text-white hover:bg-green-700"
                >
                  承認
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const reason = window.prompt('差し戻し理由を入力してください')
                    if (reason) void runAction('reject', { reason })
                  }}
                  className="w-full rounded-lg border border-red-300 px-4 py-3 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  差し戻し
                </button>
              </>
            )}

            {order.status === 'sent' && isOrderingCompany && isAdmin && (
              <button
                type="button"
                onClick={() => window.confirm('取消しますか？') && void runAction('cancel')}
                className="w-full rounded-lg border border-stone-300 px-4 py-3 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                取消
              </button>
            )}

            {order.status === 'approved' && isOrderingCompany && isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => window.confirm('完了にしますか？') && void runAction('complete')}
                  className="w-full rounded-lg bg-stone-900 px-4 py-3 text-sm font-medium text-white hover:bg-stone-800"
                >
                  完了
                </button>
                <button
                  type="button"
                  onClick={() => window.confirm('取消しますか？') && void runAction('cancel')}
                  className="w-full rounded-lg border border-stone-300 px-4 py-3 text-sm font-medium text-stone-700 hover:bg-stone-50"
                >
                  取消
                </button>
              </>
            )}

            {order.status === 'rejected' && isOrderingCompany && (
              <button
                type="button"
                onClick={() => void runAction('revert')}
                className="w-full rounded-lg bg-brand-primary px-4 py-3 text-sm font-medium text-white hover:bg-brand-primary-hover"
              >
                修正して再送信
              </button>
            )}

            <button
              type="button"
              onClick={() => void handlePdf()}
              className="w-full rounded-lg border border-stone-300 px-4 py-3 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              {order.pdfUrl ? 'PDFダウンロード' : 'PDF生成'}
            </button>
          </div>

          <div className="rounded-lg border border-stone-200 bg-white p-4 text-sm">
            <p className="font-medium text-stone-900">関連情報</p>
            <div className="mt-2 space-y-2">
              <Link href={`/projects/${order.projectId}`} className="block text-brand-primary hover:underline">
                プロジェクト詳細
              </Link>
              {partnerCompany && (
                <Link href={`/companies/${partnerCompany.id}`} className="block text-brand-primary hover:underline">
                  相手企業プロフィール
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm font-medium text-stone-500">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap text-sm text-stone-900">{value}</dd>
    </div>
  )
}

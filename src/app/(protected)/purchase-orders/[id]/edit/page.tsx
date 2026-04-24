'use client'

import { useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'

import { PurchaseOrderForm } from '@/components/purchase-orders/PurchaseOrderForm'
import type { ApprovedApplicationOption, PurchaseOrderDetailData } from '@/components/purchase-orders/types'

export default function PurchaseOrderEditPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const [purchaseOrder, setPurchaseOrder] = useState<PurchaseOrderDetailData | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    async function load() {
      const response = await fetch(`/api/purchase-orders/${params.id}`)
      if (!response.ok) {
        router.push('/purchase-orders')
        return
      }

      const data = await response.json()
      if (data.purchaseOrder.status !== 'draft') {
        router.push(`/purchase-orders/${params.id}`)
        return
      }

      setPurchaseOrder(data.purchaseOrder)
    }

    void load()
  }, [params.id, router])

  const applications = useMemo<ApprovedApplicationOption[]>(
    () =>
      purchaseOrder
        ? [
            {
              id: purchaseOrder.applicationId,
              project: {
                id: purchaseOrder.project?.id ?? purchaseOrder.projectId,
                title: purchaseOrder.project?.title ?? purchaseOrder.title,
              },
              applicantCompany: {
                id: purchaseOrder.receivingCompany?.id ?? purchaseOrder.receivingCompanyId,
                name: purchaseOrder.receivingCompany?.name ?? '受注先企業',
              },
            },
          ]
        : [],
    [purchaseOrder]
  )

  async function handleSubmit(payload: {
    applicationId: string
    title: string
    description?: string
    workLocation?: string
    workPeriodStart?: string
    workPeriodEnd?: string
    paymentTerms?: string
    paymentInformation?: string
    deliveryConditions?: string
    specialConditions?: string
    items: Array<{
      description: string
      quantity: number
      unit: string
      unitPrice: number
      taxRate: number
    }>
  }) {
    if (!purchaseOrder) return

    setIsSubmitting(true)
    setServerError(null)

    const response = await fetch(`/api/purchase-orders/${purchaseOrder.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        updatedAt: purchaseOrder.updatedAt,
      }),
    })

    if (!response.ok) {
      if (response.status === 409) {
        setServerError('他のユーザーが編集しました')
      } else {
        const data = await response.json()
        setServerError(data.error ?? '保存に失敗しました')
      }
      setIsSubmitting(false)
      return
    }

    router.push(`/purchase-orders/${purchaseOrder.id}`)
  }

  if (!purchaseOrder) {
    return <div className="px-4 py-6 text-sm text-stone-500">読み込み中...</div>
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-stone-900">発注書編集</h1>
        <p className="text-sm text-stone-500">下書き状態の発注書だけ編集できる。</p>
      </div>

      <PurchaseOrderForm
        mode="edit"
        applications={applications}
        initialData={purchaseOrder}
        onSubmit={handleSubmit}
        submitLabel="保存"
        isSubmitting={isSubmitting}
        serverError={serverError}
      />
    </div>
  )
}

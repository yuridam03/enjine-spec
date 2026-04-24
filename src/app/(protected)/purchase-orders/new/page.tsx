'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

import { normalizeApprovedApplicationOptions } from '@/components/purchase-orders/application-prefill'
import { PurchaseOrderForm } from '@/components/purchase-orders/PurchaseOrderForm'
import type { ApprovedApplicationOption } from '@/components/purchase-orders/types'

export default function PurchaseOrderNewPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [applications, setApplications] = useState<ApprovedApplicationOption[]>([])
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    async function load() {
      try {
        const response = await fetch('/api/applications/approved')
        if (!response.ok) {
          setApplications([])
          return
        }

        const data: unknown = await response.json()
        const rawApplications =
          data && typeof data === 'object' && 'applications' in data
            ? (data as { applications?: unknown }).applications
            : []

        setApplications(normalizeApprovedApplicationOptions(rawApplications))
      } catch {
        setApplications([])
      }
    }

    void load()
  }, [])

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
    setIsSubmitting(true)
    setServerError(null)

    const response = await fetch('/api/purchase-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      const data = await response.json()
      setServerError(data.error ?? '保存に失敗しました')
      setIsSubmitting(false)
      return
    }

    const data = await response.json()
    router.push(`/purchase-orders/${data.purchaseOrder.id}`)
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-stone-900">新規発注書作成</h1>
        <p className="text-sm text-stone-500">承認済みマッチングから発注書内容を入力し、確認へ進む。</p>
      </div>

      <PurchaseOrderForm
        mode="create"
        applications={applications}
        initialApplicationId={searchParams.get('applicationId')}
        onSubmit={handleSubmit}
        submitLabel="確認"
        isSubmitting={isSubmitting}
        serverError={serverError}
      />
    </div>
  )
}

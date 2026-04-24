'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'

import { InvoiceForm } from '@/components/invoices/InvoiceForm'
import type { InvoiceDetailData, InvoiceFormPayload } from '@/components/invoices/types'

export default function CompanyInvoiceEditPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const [invoice, setInvoice] = useState<InvoiceDetailData | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    async function load() {
      const response = await fetch(`/api/invoices/${params.id}`)
      if (!response.ok) {
        router.push('/company/invoices')
        return
      }

      const data = await response.json()
      if (data.invoice.status !== 'draft') {
        router.push(`/company/invoices/${params.id}`)
        return
      }

      setInvoice(data.invoice)
    }

    void load()
  }, [params.id])

  async function handleSubmit(payload: InvoiceFormPayload, action: 'draft' | 'issue') {
    if (!invoice) return

    setIsSubmitting(true)
    setServerError(null)

    const response = await fetch(`/api/invoices/${invoice.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        updatedAt: invoice.updatedAt,
      }),
    })

    if (!response.ok) {
      const data = await response.json()
      setServerError(data.error ?? '保存に失敗しました')
      setIsSubmitting(false)
      return
    }

    if (action === 'issue') {
      const issueResponse = await fetch(`/api/invoices/${invoice.id}/issue`, {
        method: 'POST',
      })
      if (!issueResponse.ok) {
        const issueData = await issueResponse.json()
        setServerError(issueData.error ?? '発行に失敗しました')
        setIsSubmitting(false)
        return
      }
    }

    router.push(`/company/invoices/${invoice.id}`)
  }

  if (!invoice) {
    return <div className="py-6 text-sm text-stone-500">読み込み中...</div>
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-stone-900">請求書編集</h1>
        <p className="text-sm text-stone-500">下書き状態の請求書だけ編集できる。</p>
      </div>

      <InvoiceForm
        mode="edit"
        initialData={invoice}
        submitDraftLabel="保存"
        submitIssueLabel="発行する"
        isSubmitting={isSubmitting}
        serverError={serverError}
        onSubmit={handleSubmit}
      />
    </div>
  )
}

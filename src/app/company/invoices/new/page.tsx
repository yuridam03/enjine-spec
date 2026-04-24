'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

import { InvoiceForm } from '@/components/invoices/InvoiceForm'
import type { InvoiceFormPayload } from '@/components/invoices/types'

export default function CompanyInvoiceNewPage() {
  const router = useRouter()
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(payload: InvoiceFormPayload, action: 'draft' | 'issue') {
    setIsSubmitting(true)
    setServerError(null)

    const response = await fetch('/api/invoices', {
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
    const invoiceId = data.invoice.id as string

    if (action === 'issue') {
      const issueResponse = await fetch(`/api/invoices/${invoiceId}/issue`, {
        method: 'POST',
      })

      if (!issueResponse.ok) {
        const issueData = await issueResponse.json()
        setServerError(issueData.error ?? '発行に失敗しました')
        setIsSubmitting(false)
        return
      }
    }

    router.push(`/company/invoices/${invoiceId}`)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-stone-900">請求書作成</h1>
        <p className="text-sm text-stone-500">明細と請求先を入力して下書き保存または発行する。</p>
      </div>

      <InvoiceForm
        mode="create"
        submitDraftLabel="下書き保存"
        submitIssueLabel="発行する"
        isSubmitting={isSubmitting}
        serverError={serverError}
        onSubmit={handleSubmit}
      />
    </div>
  )
}

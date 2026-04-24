'use client'

import { useMemo, useState } from 'react'

import { formatCurrency, createEmptyInvoiceItem, normalizeInvoiceItems, summarizeInvoiceItems } from './utils'
import type { InvoiceDetailData, InvoiceFormPayload, InvoiceItemFormValue } from './types'

interface InvoiceFormProps {
  mode: 'create' | 'edit'
  initialData?: InvoiceDetailData
  submitDraftLabel: string
  submitIssueLabel: string
  isSubmitting: boolean
  serverError: string | null
  onSubmit: (payload: InvoiceFormPayload, action: 'draft' | 'issue') => Promise<void>
}

type ClientType = 'manual' | 'platform'

export function InvoiceForm({
  mode,
  initialData,
  submitDraftLabel,
  submitIssueLabel,
  isSubmitting,
  serverError,
  onSubmit,
}: InvoiceFormProps) {
  const [clientType, setClientType] = useState<ClientType>(
    initialData?.clientCompanyId ? 'platform' : 'manual'
  )
  const [clientCompanyId, setClientCompanyId] = useState(initialData?.clientCompanyId ?? '')
  const [clientName, setClientName] = useState(initialData?.clientName ?? '')
  const [clientAddress, setClientAddress] = useState(initialData?.clientAddress ?? '')
  const [projectId, setProjectId] = useState(initialData?.projectId ?? '')
  const [issueDate, setIssueDate] = useState(initialData?.issueDate ?? '')
  const [dueDate, setDueDate] = useState(initialData?.dueDate ?? '')
  const [notes, setNotes] = useState(initialData?.notes ?? '')
  const [items, setItems] = useState<InvoiceItemFormValue[]>(
    initialData?.items?.length ? initialData.items : [createEmptyInvoiceItem(0)]
  )

  const normalizedItems = useMemo(() => normalizeInvoiceItems(items), [items])
  const totals = useMemo(() => summarizeInvoiceItems(normalizedItems), [normalizedItems])

  function updateItem(index: number, patch: Partial<InvoiceItemFormValue>) {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item))
    )
  }

  function addItem() {
    setItems((current) => [...current, createEmptyInvoiceItem(current.length)])
  }

  function removeItem(index: number) {
    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))
  }

  async function submit(action: 'draft' | 'issue') {
    await onSubmit(
      {
        clientCompanyId: clientType === 'platform' ? clientCompanyId || null : null,
        clientName: clientName.trim(),
        clientAddress: clientAddress.trim() || null,
        projectId: projectId.trim() || null,
        issueDate,
        dueDate: dueDate || null,
        notes: notes.trim() || null,
        items: normalizedItems.map((item) => ({
          description: item.description.trim(),
          quantity: item.quantity,
          unit: item.unit.trim(),
          unitPrice: item.unitPrice,
          taxRate: item.taxRate,
        })),
      },
      action
    )
  }

  return (
    <div className="space-y-6">
      {serverError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {serverError}
        </div>
      )}

      <section className="space-y-4 rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="font-serif text-lg font-bold text-stone-900">請求先情報</h2>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">取引先種別</span>
          <select
            aria-label="取引先種別"
            value={clientType}
            onChange={(event) => setClientType(event.target.value as ClientType)}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          >
            <option value="manual">手動入力</option>
            <option value="platform">プラットフォーム企業</option>
          </select>
        </label>

        {clientType === 'platform' && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-stone-700">取引先企業ID</span>
            <input
              aria-label="取引先企業ID"
              value={clientCompanyId}
              onChange={(event) => setClientCompanyId(event.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </label>
        )}

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">取引先名</span>
          <input
            aria-label="取引先名"
            value={clientName}
            onChange={(event) => setClientName(event.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">取引先住所</span>
          <input
            aria-label="取引先住所"
            value={clientAddress}
            onChange={(event) => setClientAddress(event.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
        </label>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-stone-700">発行日</span>
            <input
              aria-label="発行日"
              type="date"
              value={issueDate}
              onChange={(event) => setIssueDate(event.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-stone-700">支払期限</span>
            <input
              aria-label="支払期限"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">案件ID</span>
          <input
            aria-label="案件ID"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">備考</span>
          <textarea
            aria-label="備考"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={4}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
        </label>
      </section>

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-bold text-stone-900">明細</h2>
          <button
            type="button"
            onClick={addItem}
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            明細を追加
          </button>
        </div>

        <div className="space-y-4">
          {normalizedItems.map((item, index) => (
            <div key={`${item.id ?? 'new'}-${index}`} className="rounded-lg border border-stone-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-medium text-stone-900">明細{index + 1}</p>
                {normalizedItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeItem(index)}
                    className="text-sm font-medium text-red-600 hover:text-red-700"
                  >
                    明細{index + 1}を削除
                  </button>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="block md:col-span-2">
                  <span className="mb-1 block text-sm font-medium text-stone-700">取引内容</span>
                  <input
                    aria-label={`明細${index + 1} 取引内容`}
                    value={item.description}
                    onChange={(event) => updateItem(index, { description: event.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-stone-700">数量</span>
                  <input
                    aria-label={`明細${index + 1} 数量`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.quantity}
                    onChange={(event) => updateItem(index, { quantity: Number(event.target.value) })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-stone-700">単位</span>
                  <input
                    aria-label={`明細${index + 1} 単位`}
                    value={item.unit}
                    onChange={(event) => updateItem(index, { unit: event.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-stone-700">単価</span>
                  <input
                    aria-label={`明細${index + 1} 単価`}
                    type="number"
                    min="0"
                    step="1"
                    value={item.unitPrice}
                    onChange={(event) => updateItem(index, { unitPrice: Number(event.target.value) })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-stone-700">税率</span>
                  <select
                    aria-label={`明細${index + 1} 税率`}
                    value={item.taxRate}
                    onChange={(event) =>
                      updateItem(index, { taxRate: Number(event.target.value) as 8 | 10 })
                    }
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  >
                    <option value="10">10%</option>
                    <option value="8">8%</option>
                  </select>
                </label>
              </div>

              <p className="mt-3 text-sm text-stone-500">小計 {formatCurrency(item.amount)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-stone-200 bg-white p-4">
        <h2 className="font-serif text-lg font-bold text-stone-900">合計</h2>
        <dl className="mt-3 space-y-2 text-sm text-stone-700">
          <div className="flex items-center justify-between">
            <dt>税抜合計</dt>
            <dd>{formatCurrency(totals.subtotalAmount)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt>消費税(10%)</dt>
            <dd>{formatCurrency(totals.taxAmount10)}</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt>消費税(8%)</dt>
            <dd>{formatCurrency(totals.taxAmount8)}</dd>
          </div>
          <div className="flex items-center justify-between border-t border-stone-200 pt-2 text-base font-semibold text-stone-900">
            <dt>税込合計</dt>
            <dd>{formatCurrency(totals.totalAmount)}</dd>
          </div>
        </dl>
      </section>

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => void submit('draft')}
          className="rounded-lg border border-stone-300 px-5 py-3 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
        >
          {submitDraftLabel}
        </button>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={() => void submit('issue')}
          className="rounded-lg bg-brand-primary px-5 py-3 text-sm font-medium text-white hover:bg-brand-primary-hover disabled:opacity-50"
        >
          {mode === 'edit' && initialData?.status !== 'draft' ? '発行済' : submitIssueLabel}
        </button>
      </div>
    </div>
  )
}

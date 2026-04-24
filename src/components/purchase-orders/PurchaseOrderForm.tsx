'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import { buildApplicationPrefill, resolveApprovedApplicationId } from './application-prefill'
import type { ApprovedApplicationOption, PurchaseOrderDetailData, PurchaseOrderItemFormValue } from './types'
import { PurchaseOrderItemsForm } from './PurchaseOrderItemsForm'
import { TaxSummary } from './TaxSummary'
import { getApplicationLabel, normalizeItems, summarizeItems } from './utils'

interface PurchaseOrderFormProps {
  mode: 'create' | 'edit'
  applications: ApprovedApplicationOption[]
  initialData?: PurchaseOrderDetailData
  initialApplicationId?: string | null
  onSubmit: (payload: {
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
  }) => Promise<void>
  submitLabel: string
  isSubmitting: boolean
  serverError: string | null
}

interface FormErrors {
  applicationId?: string
  title?: string
}

interface UserEditedFields {
  title: boolean
  description: boolean
  workLocation: boolean
  workPeriodStart: boolean
  workPeriodEnd: boolean
}

const INITIAL_USER_EDITED_FIELDS: UserEditedFields = {
  title: false,
  description: false,
  workLocation: false,
  workPeriodStart: false,
  workPeriodEnd: false,
}

export function PurchaseOrderForm({
  mode,
  applications,
  initialData,
  initialApplicationId,
  onSubmit,
  submitLabel,
  isSubmitting,
  serverError,
}: PurchaseOrderFormProps) {
  const [applicationId, setApplicationId] = useState(
    initialData?.applicationId ?? initialApplicationId ?? ''
  )
  const [title, setTitle] = useState(initialData?.title ?? '')
  const [description, setDescription] = useState(initialData?.description ?? '')
  const [workLocation, setWorkLocation] = useState(initialData?.workLocation ?? '')
  const [workPeriodStart, setWorkPeriodStart] = useState(initialData?.workPeriodStart ?? '')
  const [workPeriodEnd, setWorkPeriodEnd] = useState(initialData?.workPeriodEnd ?? '')
  const [paymentTerms, setPaymentTerms] = useState(initialData?.paymentTerms ?? '')
  const [paymentInformation, setPaymentInformation] = useState(initialData?.paymentInformation ?? '')
  const [deliveryConditions, setDeliveryConditions] = useState(initialData?.deliveryConditions ?? '')
  const [specialConditions, setSpecialConditions] = useState(initialData?.specialConditions ?? '')
  const [items, setItems] = useState<PurchaseOrderItemFormValue[]>(
    initialData?.items?.length ? normalizeItems(initialData.items) : []
  )
  const [errors, setErrors] = useState<FormErrors>({})
  const [userEditedFields, setUserEditedFields] = useState<UserEditedFields>(INITIAL_USER_EDITED_FIELDS)
  const lastInitialApplicationId = useRef<string | null | undefined>(initialApplicationId)

  const normalizedItems = useMemo(() => normalizeItems(items), [items])
  const summary = useMemo(() => summarizeItems(normalizedItems), [normalizedItems])
  const selectedApplicationId = useMemo(
    () =>
      mode === 'edit'
        ? (initialData?.applicationId ?? applicationId)
        : resolveApprovedApplicationId(applications, applicationId, initialApplicationId),
    [applicationId, applications, initialApplicationId, initialData?.applicationId, mode]
  )
  const selectedApplication = useMemo(
    () => applications.find((application) => application.id === selectedApplicationId),
    [applications, selectedApplicationId]
  )

  useEffect(() => {
    if (mode !== 'create') {
      return
    }

    if (initialApplicationId !== lastInitialApplicationId.current) {
      lastInitialApplicationId.current = initialApplicationId
      setApplicationId(initialApplicationId ?? '')
    }
  }, [initialApplicationId, mode])

  useEffect(() => {
    if (mode !== 'create') {
      return
    }

    if (applicationId !== selectedApplicationId) {
      setApplicationId(selectedApplicationId)
    }
  }, [applicationId, mode, selectedApplicationId])

  useEffect(() => {
    if (mode !== 'create' || !selectedApplication) {
      return
    }

    const prefill = buildApplicationPrefill(selectedApplication)

    if (!userEditedFields.title) {
      setTitle(prefill.title)
    }
    if (!userEditedFields.description) {
      setDescription(prefill.description)
    }
    if (!userEditedFields.workLocation) {
      setWorkLocation(prefill.workLocation)
    }
    if (!userEditedFields.workPeriodStart) {
      setWorkPeriodStart(prefill.workPeriodStart)
    }
    if (!userEditedFields.workPeriodEnd) {
      setWorkPeriodEnd(prefill.workPeriodEnd)
    }

    setErrors((currentErrors) => {
      const nextErrors = { ...currentErrors }
      if (selectedApplicationId) {
        delete nextErrors.applicationId
      }
      if (!userEditedFields.title && prefill.title.trim()) {
        delete nextErrors.title
      }
      return nextErrors
    })
  }, [mode, selectedApplication, selectedApplicationId, userEditedFields])

  function markFieldEdited(field: keyof UserEditedFields) {
    setUserEditedFields((currentFields) =>
      currentFields[field] ? currentFields : { ...currentFields, [field]: true }
    )
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const nextErrors: FormErrors = {}
    if (!selectedApplicationId) nextErrors.applicationId = 'マッチングを選択してください'
    if (!title.trim()) nextErrors.title = '工事名は必須です'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    await onSubmit({
      applicationId: selectedApplicationId,
      title: title.trim(),
      description: description.trim() || undefined,
      workLocation: workLocation.trim() || undefined,
      workPeriodStart: workPeriodStart || undefined,
      workPeriodEnd: workPeriodEnd || undefined,
      paymentTerms: paymentTerms.trim() || undefined,
      paymentInformation: paymentInformation.trim() || undefined,
      deliveryConditions: deliveryConditions.trim() || undefined,
      specialConditions: specialConditions.trim() || undefined,
      items: normalizedItems
        .filter((item) => item.description.trim().length > 0 || item.amount > 0)
        .map((item) => ({
          description: item.description.trim(),
          quantity: item.quantity,
          unit: item.unit.trim(),
          unitPrice: item.unitPrice,
          taxRate: item.taxRate,
        })),
    })
  }

  return (
    <form className="space-y-6" onSubmit={handleSubmit}>
      {serverError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {serverError}
        </div>
      )}

      <div className="rounded-lg border border-stone-200 bg-white p-4 space-y-4">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">マッチング</span>
          {mode === 'edit' ? (
            <div aria-label="マッチング" className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-700">
              {applications.find((application) => application.id === applicationId)
                ? getApplicationLabel(applications.find((application) => application.id === applicationId)!)
                : initialData?.project?.title ?? '未設定'}
            </div>
          ) : (
            <select
              aria-label="マッチング"
              value={selectedApplicationId}
              onChange={(event) => {
                setApplicationId(event.target.value)
                setErrors((currentErrors) => {
                  if (!currentErrors.applicationId) {
                    return currentErrors
                  }

                  const nextErrors = { ...currentErrors }
                  delete nextErrors.applicationId
                  return nextErrors
                })
              }}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            >
              <option value="">選択してください</option>
              {applications.map((application) => (
              <option key={application.id} value={application.id}>
                  {getApplicationLabel(application)}
              </option>
              ))}
            </select>
          )}
          {errors.applicationId && <p className="mt-1 text-sm text-red-600">{errors.applicationId}</p>}
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">工事名</span>
          <input
            aria-label="工事名"
            value={title}
            onChange={(event) => {
              markFieldEdited('title')
              setTitle(event.target.value)
              setErrors((currentErrors) => {
                if (!currentErrors.title) {
                  return currentErrors
                }

                const nextErrors = { ...currentErrors }
                delete nextErrors.title
                return nextErrors
              })
            }}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
          {errors.title && <p className="mt-1 text-sm text-red-600">{errors.title}</p>}
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">工事内容</span>
          <textarea
            aria-label="工事内容"
            value={description}
            onChange={(event) => {
              markFieldEdited('description')
              setDescription(event.target.value)
            }}
            className="min-h-24 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">現場住所</span>
          <input
            aria-label="現場住所"
            value={workLocation}
            onChange={(event) => {
              markFieldEdited('workLocation')
              setWorkLocation(event.target.value)
            }}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
        </label>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-stone-700">開始日</span>
            <input
              aria-label="開始日"
              type="date"
              value={workPeriodStart}
              onChange={(event) => {
                markFieldEdited('workPeriodStart')
                setWorkPeriodStart(event.target.value)
              }}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-stone-700">終了日</span>
            <input
              aria-label="終了日"
              type="date"
              value={workPeriodEnd}
              onChange={(event) => {
                markFieldEdited('workPeriodEnd')
                setWorkPeriodEnd(event.target.value)
              }}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">支払条件</span>
          <input
            aria-label="支払条件"
            value={paymentTerms}
            onChange={(event) => setPaymentTerms(event.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">支払情報</span>
          <textarea
            aria-label="支払情報"
            value={paymentInformation}
            onChange={(event) => setPaymentInformation(event.target.value)}
            className="min-h-24 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">納品条件</span>
          <input
            aria-label="納品条件"
            value={deliveryConditions}
            onChange={(event) => setDeliveryConditions(event.target.value)}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">特記事項</span>
          <textarea
            aria-label="特記事項"
            value={specialConditions}
            onChange={(event) => setSpecialConditions(event.target.value)}
            className="min-h-24 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
          />
        </label>
      </div>

      <div className="space-y-3">
        <h2 className="font-serif text-lg font-bold text-stone-900">明細</h2>
        <PurchaseOrderItemsForm items={normalizedItems} onChange={setItems} />
      </div>

      <TaxSummary summary={summary} />

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-brand-primary px-5 py-3 text-sm font-medium text-white hover:bg-brand-primary-hover disabled:opacity-50"
        >
          {isSubmitting ? '処理中...' : submitLabel}
        </button>
      </div>
    </form>
  )
}

'use client'

import { useState } from 'react'
import { DocumentUpload } from './DocumentUpload'
import type { NewBadgeType } from '@/types/domain'

// ── Types ───────────────────────────────────────────────────────────────

export interface BadgeFormField {
  name: string
  label: string
  type: 'text' | 'textarea' | 'select'
  placeholder?: string
  required?: boolean
  options?: { value: string; label: string }[]
  helpText?: string
}

export interface BadgeFormConfig {
  badgeType: NewBadgeType
  title: string
  description: string
  fields: BadgeFormField[]
  documentUpload: {
    enabled: boolean
    maxFiles: number
    acceptedTypes: string[]
    instructions: string
  }
}

interface BadgeApplicationFormProps {
  config: BadgeFormConfig
  onSubmitSuccess?: () => void
  /** Extra key-value pairs merged into formData on submit (e.g. verificationType for insurance) */
  extraFormData?: Record<string, string>
}

// ── Component ───────────────────────────────────────────────────────────

export function BadgeApplicationForm({ config, onSubmitSuccess, extraFormData }: BadgeApplicationFormProps) {
  const [formValues, setFormValues] = useState<Record<string, string>>({})
  const [files, setFiles] = useState<File[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  function handleFieldChange(name: string, value: string) {
    setFormValues((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => {
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  function validate(): boolean {
    const newErrors: Record<string, string> = {}
    for (const field of config.fields) {
      if (field.required && !formValues[field.name]?.trim()) {
        newErrors[field.name] = `${field.label}は必須です`
      }
    }
    if (config.documentUpload.enabled && files.length === 0) {
      newErrors['_documents'] = '書類を1つ以上アップロードしてください'
    }
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) return

    setSubmitting(true)
    setSubmitError(null)

    const formData = new FormData()
    formData.append('badgeType', config.badgeType)
    formData.append('formData', JSON.stringify({ ...formValues, ...extraFormData }))
    for (const file of files) {
      formData.append('documents', file)
    }

    try {
      const res = await fetch('/api/badge-applications', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '申請に失敗しました')
      }

      setSubmitted(true)
      onSubmitSuccess?.()
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '申請に失敗しました')
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <div className="text-center py-8">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full mb-4">
          <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h3 className="text-lg font-bold text-stone-900">申請が完了しました</h3>
        <p className="mt-2 text-sm text-stone-600">
          審査結果はメールおよびアプリ内通知でお知らせします。
        </p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-stone-900">{config.title}</h2>
        <p className="mt-1 text-sm text-stone-600">{config.description}</p>
      </div>

      {/* Dynamic fields */}
      {config.fields.map((field) => (
        <div key={field.name}>
          <label htmlFor={field.name} className="block text-sm font-medium text-stone-700 mb-1">
            {field.label}
            {field.required && <span className="text-red-500 ml-1">*</span>}
          </label>

          {field.type === 'text' && (
            <input
              id={field.name}
              type="text"
              placeholder={field.placeholder}
              value={formValues[field.name] ?? ''}
              onChange={(e) => handleFieldChange(field.name, e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
            />
          )}

          {field.type === 'textarea' && (
            <textarea
              id={field.name}
              placeholder={field.placeholder}
              value={formValues[field.name] ?? ''}
              onChange={(e) => handleFieldChange(field.name, e.target.value)}
              rows={4}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary resize-none"
            />
          )}

          {field.type === 'select' && (
            <select
              id={field.name}
              value={formValues[field.name] ?? ''}
              onChange={(e) => handleFieldChange(field.name, e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
            >
              <option value="">選択してください</option>
              {field.options?.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          {field.helpText && (
            <p className="mt-1 text-xs text-stone-400">{field.helpText}</p>
          )}

          {errors[field.name] && (
            <p className="mt-1 text-sm text-red-600">{errors[field.name]}</p>
          )}
        </div>
      ))}

      {/* Document upload */}
      {config.documentUpload.enabled && (
        <div>
          <label className="block text-sm font-medium text-stone-700 mb-2">
            提出書類
          </label>
          <DocumentUpload
            maxFiles={config.documentUpload.maxFiles}
            acceptedTypes={config.documentUpload.acceptedTypes}
            instructions={config.documentUpload.instructions}
            files={files}
            onFilesChange={(newFiles) => {
              setFiles(newFiles)
              if (newFiles.length > 0) {
                setErrors((prev) => {
                  const next = { ...prev }
                  delete next['_documents']
                  return next
                })
              }
            }}
            disabled={submitting}
          />
          {errors['_documents'] && (
            <p className="mt-1 text-sm text-red-600">{errors['_documents']}</p>
          )}
        </div>
      )}

      {/* Submit error */}
      {submitError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3">
          <p className="text-sm text-red-700">{submitError}</p>
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={submitting}
        className="w-full py-3 px-4 bg-brand-primary text-white font-medium rounded-lg hover:bg-brand-primary-dark transition-colors disabled:opacity-50"
      >
        {submitting ? '送信中...' : '申請する'}
      </button>
    </form>
  )
}

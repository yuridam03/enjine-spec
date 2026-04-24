'use client'

import { useState } from 'react'

interface ConstructionRecordFormProps {
  initialValues?: {
    content: string
    count: number
    yearsOfExperience: number
  }
  onSubmit: (data: {
    content: string
    count: number
    yearsOfExperience: number
  }) => Promise<void>
  onCancel: () => void
  isSubmitting: boolean
}

export function ConstructionRecordForm({
  initialValues,
  onSubmit,
  onCancel,
  isSubmitting,
}: ConstructionRecordFormProps) {
  const [content, setContent] = useState(initialValues?.content ?? '')
  const [count, setCount] = useState(initialValues?.count?.toString() ?? '')
  const [yearsOfExperience, setYearsOfExperience] = useState(
    initialValues?.yearsOfExperience?.toString() ?? ''
  )
  const [errors, setErrors] = useState<Record<string, string>>({})

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {}

    const trimmedContent = content.trim()
    if (!trimmedContent) {
      newErrors.content = '施工内容は必須です'
    } else if (trimmedContent.length > 500) {
      newErrors.content = '施工内容は500文字以内で入力してください'
    }

    const countNum = Number(count)
    if (!count) {
      newErrors.count = '施工回数は必須です'
    } else if (!Number.isInteger(countNum) || countNum < 1) {
      newErrors.count = '施工回数は1以上の整数で入力してください'
    }

    const yearsNum = Number(yearsOfExperience)
    if (yearsOfExperience === '') {
      newErrors.yearsOfExperience = '経験年数は必須です'
    } else if (!Number.isInteger(yearsNum) || yearsNum < 0) {
      newErrors.yearsOfExperience = '経験年数は0以上の整数で入力してください'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return
    if (!validate()) return

    await onSubmit({
      content: content.trim(),
      count: Number(count),
      yearsOfExperience: Number(yearsOfExperience),
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-stone-200 bg-stone-50 p-4">
      <div>
        <label htmlFor="cr-content" className="mb-1 block text-sm font-medium text-stone-700">
          施工内容 <span className="text-red-500">*</span>
        </label>
        <input
          id="cr-content"
          type="text"
          value={content}
          onChange={(e) => {
            setContent(e.target.value)
            setErrors((prev) => ({ ...prev, content: '' }))
          }}
          maxLength={500}
          placeholder="例: 木造住宅新築、マンション大規模修繕"
          disabled={isSubmitting}
          className={`w-full rounded-md border px-4 py-2 text-base focus:outline-none focus:ring-1 ${
            errors.content
              ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
              : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
          }`}
        />
        {errors.content && <p className="mt-1 text-sm text-red-600">{errors.content}</p>}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="cr-count" className="mb-1 block text-sm font-medium text-stone-700">
            施工回数 <span className="text-red-500">*</span>
          </label>
          <input
            id="cr-count"
            type="number"
            value={count}
            onChange={(e) => {
              setCount(e.target.value)
              setErrors((prev) => ({ ...prev, count: '' }))
            }}
            min={1}
            step={1}
            placeholder="件"
            disabled={isSubmitting}
            className={`w-full rounded-md border px-4 py-2 text-base focus:outline-none focus:ring-1 ${
              errors.count
                ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
            }`}
          />
          {errors.count && <p className="mt-1 text-sm text-red-600">{errors.count}</p>}
        </div>

        <div>
          <label htmlFor="cr-years" className="mb-1 block text-sm font-medium text-stone-700">
            経験年数 <span className="text-red-500">*</span>
          </label>
          <input
            id="cr-years"
            type="number"
            value={yearsOfExperience}
            onChange={(e) => {
              setYearsOfExperience(e.target.value)
              setErrors((prev) => ({ ...prev, yearsOfExperience: '' }))
            }}
            min={0}
            step={1}
            placeholder="年"
            disabled={isSubmitting}
            className={`w-full rounded-md border px-4 py-2 text-base focus:outline-none focus:ring-1 ${
              errors.yearsOfExperience
                ? 'border-red-500 focus:border-red-500 focus:ring-red-500'
                : 'border-stone-300 focus:border-brand-primary focus:ring-brand-primary'
            }`}
          />
          {errors.yearsOfExperience && (
            <p className="mt-1 text-sm text-red-600">{errors.yearsOfExperience}</p>
          )}
        </div>
      </div>

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover disabled:bg-brand-primary/50"
        >
          {isSubmitting ? '保存中...' : initialValues ? '更新' : '追加'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
        >
          キャンセル
        </button>
      </div>
    </form>
  )
}

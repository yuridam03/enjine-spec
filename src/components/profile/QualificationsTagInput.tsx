'use client'

import { useState, useCallback } from 'react'

interface QualificationsTagInputProps {
  value: string[]
  onChange: (qualifications: string[]) => void
  disabled?: boolean
}

export function QualificationsTagInput({
  value,
  onChange,
  disabled = false,
}: QualificationsTagInputProps) {
  const [inputValue, setInputValue] = useState('')
  const [error, setError] = useState<string | null>(null)

  const addQualification = useCallback(() => {
    const trimmed = inputValue.trim()
    if (!trimmed) return

    if (trimmed.length > 100) {
      setError('資格名は100文字以内で入力してください')
      return
    }
    if (value.includes(trimmed)) {
      setError('既に追加済みです')
      return
    }
    if (value.length >= 50) {
      setError('資格は最大50件までです')
      return
    }

    setError(null)
    setInputValue('')
    onChange([...value, trimmed])
  }, [inputValue, value, onChange])

  const removeQualification = useCallback(
    (index: number) => {
      onChange(value.filter((_, i) => i !== index))
    },
    [value, onChange]
  )

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        addQualification()
      }
    },
    [addQualification]
  )

  return (
    <div>
      <div className="flex gap-2">
        <input
          type="text"
          value={inputValue}
          onChange={(e) => {
            setInputValue(e.target.value)
            setError(null)
          }}
          onKeyDown={handleKeyDown}
          placeholder="資格名を入力"
          disabled={disabled}
          className="flex-1 rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary disabled:bg-stone-100"
        />
        <button
          type="button"
          onClick={addQualification}
          disabled={disabled}
          className="rounded-md bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover disabled:bg-stone-400"
        >
          追加
        </button>
      </div>

      {error && (
        <p className="mt-1 text-sm text-red-600">{error}</p>
      )}

      {value.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {value.map((q, index) => (
            <span
              key={`${q}-${index}`}
              className="inline-flex items-center gap-1 rounded-full bg-brand-primary-light px-3 py-1 text-sm text-brand-primary"
            >
              {q}
              <button
                type="button"
                onClick={() => removeQualification(index)}
                disabled={disabled}
                className="ml-1 text-brand-primary hover:text-brand-primary disabled:text-stone-400"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

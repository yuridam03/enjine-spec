'use client'

import { useState, useCallback } from 'react'
import { RECEIVING_INTEREST_LABELS, type ReceivingInterest } from '@/lib/companies/receiving-interest'

interface ReceivingInterestSelectorProps {
  companyId: string
  currentInterest: ReceivingInterest
  setAt: string
}

const OPTIONS = [
  { value: 'urgent' as const, label: RECEIVING_INTEREST_LABELS.urgent, color: 'red', decayDays: 14 },
  { value: 'soon' as const, label: RECEIVING_INTEREST_LABELS.soon, color: 'yellow', decayDays: 28 },
  { value: 'if_timing' as const, label: RECEIVING_INTEREST_LABELS.if_timing, color: 'gray', decayDays: null },
] as const

const COLOR_CLASSES = {
  red: {
    active: 'border-red-500 bg-red-50 text-red-700',
    inactive: 'border-stone-200 bg-white text-stone-600 hover:border-red-300 hover:bg-red-50/50',
  },
  yellow: {
    active: 'border-yellow-500 bg-yellow-50 text-yellow-700',
    inactive: 'border-stone-200 bg-white text-stone-600 hover:border-yellow-300 hover:bg-yellow-50/50',
  },
  gray: {
    active: 'border-stone-500 bg-stone-100 text-stone-700',
    inactive: 'border-stone-200 bg-white text-stone-600 hover:border-stone-400 hover:bg-stone-50',
  },
} as const

export function ReceivingInterestSelector({
  companyId,
  currentInterest,
  setAt,
}: ReceivingInterestSelectorProps) {
  const [interest, setInterest] = useState<ReceivingInterest>(currentInterest)
  const [interestSetAt, setInterestSetAt] = useState(setAt)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSelect = useCallback(
    async (value: ReceivingInterest) => {
      if (value === interest || loading) return

      const prev = { interest, setAt: interestSetAt }
      setInterest(value)
      setError(null)
      setLoading(true)

      try {
        const res = await fetch(
          `/api/companies/${companyId}/receiving-interest`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ receivingInterest: value }),
          }
        )
        if (!res.ok) throw new Error('Failed')

        const data = await res.json()
        setInterestSetAt(data.company.receivingInterestSetAt)
      } catch {
        setInterest(prev.interest)
        setInterestSetAt(prev.setAt)
        setError('更新に失敗しました。もう一度お試しください。')
      } finally {
        setLoading(false)
      }
    },
    [companyId, interest, loading, interestSetAt]
  )

  const currentOption = OPTIONS.find((o) => o.value === interest)
  const interestSetDate = new Date(interestSetAt)
  const hasValidInterestSetDate = !Number.isNaN(interestSetDate.getTime())
  const decayDate =
    currentOption?.decayDays != null && hasValidInterestSetDate
      ? new Date(
          interestSetDate.getTime() +
            currentOption.decayDays * 24 * 60 * 60 * 1000
        )
      : null

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="mb-3 text-sm font-medium text-stone-500">受注意欲</h2>
      <div className="flex gap-2" role="radiogroup" aria-label="受注意欲">
        {OPTIONS.map((option) => {
          const isActive = interest === option.value
          const colors = COLOR_CLASSES[option.color]
          return (
            <button
              key={option.value}
              onClick={() => handleSelect(option.value)}
              disabled={loading}
              aria-pressed={isActive}
              className={`flex-1 rounded-lg border-2 px-3 py-2 text-sm font-medium transition-colors ${
                isActive ? colors.active : colors.inactive
              } ${loading ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
            >
              {option.label}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-stone-500">
        設定日: {hasValidInterestSetDate ? interestSetDate.toLocaleDateString('ja-JP') : '設定日不明'}
      </p>
      {decayDate && (
        <p className="mt-1 text-xs text-stone-400">
          ※ {decayDate.toLocaleDateString('ja-JP')}{' '}
          に自動的に「タイミング合えば」に変更されます
        </p>
      )}
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  )
}

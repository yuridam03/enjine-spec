'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { AvailabilityCalendar } from './AvailabilityCalendar'
import { getTodayJST } from '@/lib/availability/validation'

function getInitialYearMonth(): { year: number; month: number } {
  const today = getTodayJST()
  const [y, m] = today.split('-').map(Number)
  return { year: y, month: m }
}

export function AvailabilityPage() {
  const initial = getInitialYearMonth()
  const [currentYear, setCurrentYear] = useState(initial.year)
  const [currentMonth, setCurrentMonth] = useState(initial.month)
  const [selectedDates, setSelectedDates] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const fetchAvailability = useCallback(async (year: number, month: number) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setError(null)
    try {
      const from = `${year}-${String(month).padStart(2, '0')}-01`
      const lastDay = new Date(year, month, 0).getDate()
      const to = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

      const res = await fetch(`/api/users/me/availability?from=${from}&to=${to}`, {
        signal: controller.signal,
      })
      if (!res.ok) {
        if (res.status === 401) {
          window.location.href = '/auth/login'
          return
        }
        throw new Error('Failed to fetch')
      }
      const data = await res.json()
      setSelectedDates(new Set(data.dates))
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setError('日程の取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchAvailability(currentYear, currentMonth)
  }, [currentYear, currentMonth, fetchAvailability])

  const handleDateToggle = async (dateStr: string) => {
    if (saving) return

    const wasSelected = selectedDates.has(dateStr)
    const prevDates = new Set(selectedDates)

    // Optimistic update
    const newDates = new Set(selectedDates)
    if (wasSelected) {
      newDates.delete(dateStr)
    } else {
      newDates.add(dateStr)
    }
    setSelectedDates(newDates)
    setError(null)
    setSaving(true)

    try {
      const res = await fetch('/api/users/me/availability', {
        method: wasSelected ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dates: [dateStr] }),
      })

      if (!res.ok) {
        setSelectedDates(prevDates)
        try {
          const json = await res.json()
          setError(json.error || '保存に失敗しました')
        } catch {
          setError('保存に失敗しました')
        }
      }
    } catch {
      setSelectedDates(prevDates)
      setError('通信エラーが発生しました')
    } finally {
      setSaving(false)
    }
  }

  const handlePrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentYear(currentYear - 1)
      setCurrentMonth(12)
    } else {
      setCurrentMonth(currentMonth - 1)
    }
  }

  const handleNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentYear(currentYear + 1)
      setCurrentMonth(1)
    } else {
      setCurrentMonth(currentMonth + 1)
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-stone-900">対応可能日程</h2>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="rounded-lg p-2 text-stone-600 hover:bg-stone-100"
            aria-label="前月"
          >
            &larr;
          </button>
          <span className="text-base font-semibold text-stone-900">
            {currentYear}年{currentMonth}月
          </span>
          <button
            type="button"
            onClick={handleNextMonth}
            className="rounded-lg p-2 text-stone-600 hover:bg-stone-100"
            aria-label="次月"
          >
            &rarr;
          </button>
        </div>

        <AvailabilityCalendar
          year={currentYear}
          month={currentMonth}
          selectedDates={selectedDates}
          onDateToggle={handleDateToggle}
          loading={loading}
        />
      </div>

      <p className="text-xs text-stone-400 text-center">
        日付をタップして対応可能日を設定できます
      </p>
    </div>
  )
}

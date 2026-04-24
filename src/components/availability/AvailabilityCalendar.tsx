'use client'

import {
  getDaysInMonth,
  getFirstDayOfWeek,
  formatDate,
  isToday,
  isPastDate,
} from '@/lib/availability/calendar-utils'

interface AvailabilityCalendarProps {
  year: number
  month: number // 1-12
  selectedDates: Set<string>
  onDateToggle: (date: string) => void
  loading?: boolean
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

export function AvailabilityCalendar({
  year,
  month,
  selectedDates,
  onDateToggle,
  loading = false,
}: AvailabilityCalendarProps) {
  const daysInMonth = getDaysInMonth(year, month)
  const firstDayOfWeek = getFirstDayOfWeek(year, month)

  const cells: (number | null)[] = []
  for (let i = 0; i < firstDayOfWeek; i++) {
    cells.push(null)
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(d)
  }

  return (
    <div className={loading ? 'pointer-events-none opacity-50' : ''}>
      <div className="grid grid-cols-7 gap-1 mb-2">
        {WEEKDAYS.map((day, i) => (
          <div
            key={day}
            className={`text-center text-xs font-medium py-1 ${
              i === 0 ? 'text-red-500' : i === 6 ? 'text-brand-primary' : 'text-stone-500'
            }`}
          >
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, idx) => {
          if (day === null) {
            return <div key={`empty-${idx}`} className="min-h-[44px]" />
          }

          const dateStr = formatDate(year, month, day)
          const past = isPastDate(dateStr)
          const today = isToday(dateStr)
          const selected = selectedDates.has(dateStr)

          return (
            <button
              key={dateStr}
              type="button"
              disabled={past}
              onClick={() => onDateToggle(dateStr)}
              className={`min-h-[44px] min-w-[44px] rounded-lg text-sm font-medium transition-colors ${
                past
                  ? 'text-stone-300 cursor-not-allowed'
                  : selected
                    ? 'bg-brand-primary text-white hover:bg-brand-primary-hover'
                    : 'bg-white text-stone-900 hover:bg-stone-100'
              } ${today ? 'ring-2 ring-brand-primary' : ''}`}
            >
              {day}
            </button>
          )
        })}
      </div>
    </div>
  )
}

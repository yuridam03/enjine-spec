import { getTodayJST } from './validation'

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

export function getFirstDayOfWeek(year: number, month: number): number {
  return new Date(year, month - 1, 1).getDay()
}

export function formatDate(year: number, month: number, day: number): string {
  const m = String(month).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${year}-${m}-${d}`
}

export function isToday(dateStr: string): boolean {
  return dateStr === getTodayJST()
}

export function isPastDate(dateStr: string): boolean {
  return dateStr < getTodayJST()
}

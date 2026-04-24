export interface AvailabilityInput {
  dates: string[]
}

interface ValidateOptions {
  allowPastDates?: boolean
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

export function getTodayJST(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tokyo' })
}

export function isValidDateString(s: string): boolean {
  if (!DATE_REGEX.test(s)) return false
  const [year, month, day] = s.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  )
}

export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  const fromMs = Date.UTC(fy, fm - 1, fd)
  const toMs = Date.UTC(ty, tm - 1, td)
  return (toMs - fromMs) / (1000 * 60 * 60 * 24)
}

export function addDays(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + days))
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function validateAvailabilityInput(
  body: unknown,
  options?: ValidateOptions
): AvailabilityInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const b = body as Record<string, unknown>

  if (!Array.isArray(b.dates)) {
    return { error: 'dates must be an array' }
  }

  if (b.dates.length === 0) {
    return { error: 'dates must not be empty' }
  }

  if (b.dates.length > 93) {
    return { error: 'dates must not exceed 93 items' }
  }

  const allowPast = options?.allowPastDates ?? false
  const today = getTodayJST()
  const seen = new Set<string>()
  const validDates: string[] = []

  for (const d of b.dates) {
    if (typeof d !== 'string' || !isValidDateString(d)) {
      return { error: `Invalid date format: ${d} (expected YYYY-MM-DD)` }
    }

    if (seen.has(d)) {
      return { error: `Duplicate date: ${d}` }
    }
    seen.add(d)

    if (!allowPast && d < today) {
      return { error: `Past date not allowed: ${d}` }
    }

    validDates.push(d)
  }

  return { dates: validDates }
}

export const SALARY_TYPES = [
  { value: 'hourly', label: '時給' },
  { value: 'daily', label: '日給' },
  { value: 'weekly', label: '週給' },
  { value: 'monthly', label: '月給' },
  { value: 'annual', label: '年収' },
  { value: 'piecework', label: '出来高' },
  { value: 'negotiable', label: '応相談' },
] as const

export type JobSalaryType = (typeof SALARY_TYPES)[number]['value']

const NUMERIC_SALARY_TYPES = ['hourly', 'daily', 'weekly', 'monthly', 'annual'] as const

const LEGACY_PREFIX_TO_SALARY_TYPE = {
  時給: 'hourly',
  日給: 'daily',
  週給: 'weekly',
  月給: 'monthly',
  月収: 'monthly',
  年収: 'annual',
} as const

export interface StructuredSalaryInput {
  salaryType?: unknown
  salaryMinAmount?: unknown
  salaryMaxAmount?: unknown
}

export interface StructuredSalaryValue {
  salaryType: JobSalaryType
  salaryMinAmount: number | null
  salaryMaxAmount: number | null
}

export interface StructuredSalarySource {
  salary?: unknown
  salaryType?: unknown
  salaryMinAmount?: unknown
  salaryMaxAmount?: unknown
}

export function isJobSalaryType(value: unknown): value is JobSalaryType {
  return (
    typeof value === 'string' &&
    SALARY_TYPES.some((option) => option.value === value)
  )
}

export function requiresSalaryAmounts(type: JobSalaryType): boolean {
  return (NUMERIC_SALARY_TYPES as readonly string[]).includes(type)
}

export function validateStructuredSalaryInput(
  input: StructuredSalaryInput,
  required: boolean
): StructuredSalaryValue | { error: string } {
  const rawType = input.salaryType
  const rawMin = input.salaryMinAmount
  const rawMax = input.salaryMaxAmount
  const hasAnyField =
    rawType !== undefined || rawMin !== undefined || rawMax !== undefined

  if (!hasAnyField) {
    return required
      ? { error: 'salaryType is required' }
      : { error: 'Structured salary is not set' }
  }

  if (rawType === undefined || rawType === null || rawType === '') {
    return { error: 'salaryType is required' }
  }

  if (!isJobSalaryType(rawType)) {
    return { error: 'salaryType must be one of: hourly, daily, weekly, monthly, annual, piecework, negotiable' }
  }

  const salaryType = rawType
  const numericRequired = requiresSalaryAmounts(salaryType)

  const normalizeAmount = (
    value: unknown,
    fieldName: 'salaryMinAmount' | 'salaryMaxAmount'
  ): number | null | { error: string } => {
    if (value === undefined || value === null || value === '') {
      return null
    }
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
      return { error: `${fieldName} must be an integer >= 0` }
    }
    return value
  }

  const min = normalizeAmount(rawMin, 'salaryMinAmount')
  if (min && typeof min === 'object') return min
  const max = normalizeAmount(rawMax, 'salaryMaxAmount')
  if (max && typeof max === 'object') return max

  if (numericRequired) {
    if (min === null) {
      return { error: 'salaryMinAmount is required' }
    }
    if (max !== null && max < min) {
      return { error: 'salaryMaxAmount must be greater than or equal to salaryMinAmount' }
    }
    return {
      salaryType,
      salaryMinAmount: min,
      salaryMaxAmount: max,
    }
  }

  if (min !== null || max !== null) {
    return { error: `salaryMinAmount and salaryMaxAmount must be null for ${salaryType}` }
  }

  return {
    salaryType,
    salaryMinAmount: null,
    salaryMaxAmount: null,
  }
}

export function formatStructuredSalaryDisplay(value: StructuredSalaryValue): string {
  const label = SALARY_TYPES.find((option) => option.value === value.salaryType)?.label
  if (!label) return ''

  if (!requiresSalaryAmounts(value.salaryType)) {
    return label
  }

  if (value.salaryMinAmount === null) {
    return ''
  }

  const formatAmount = (amount: number) => `${amount.toLocaleString('ja-JP')}円`

  if (value.salaryMaxAmount !== null) {
    return `${label}${formatAmount(value.salaryMinAmount)}〜${formatAmount(value.salaryMaxAmount)}`
  }

  return `${label}${formatAmount(value.salaryMinAmount)}`
}

function normalizeLegacySalaryText(input: string): string {
  return input
    .trim()
    .replace(/[０-９]/g, (char) => String(char.charCodeAt(0) - 0xff10))
    .replace(/，/g, ',')
    .replace(/\s+/g, '')
}

function parseSalaryAmountToken(token: string): number | null {
  const normalized = normalizeLegacySalaryText(token)
  if (!normalized) return null

  const amountText = normalized.endsWith('万')
    ? normalized.slice(0, -1).replace(/,/g, '')
    : normalized.replace(/,/g, '')

  if (!/^\d+(?:\.\d+)?$/.test(amountText)) {
    return null
  }

  const amount = Number.parseFloat(amountText)
  if (!Number.isFinite(amount)) {
    return null
  }

  return normalized.endsWith('万')
    ? Math.round(amount * 10_000)
    : Math.round(amount)
}

export function parseStructuredSalaryDisplay(input: string): StructuredSalaryValue | null {
  const normalized = normalizeLegacySalaryText(input)
  if (!normalized) return null

  if (normalized.startsWith('出来高')) {
    return {
      salaryType: 'piecework',
      salaryMinAmount: null,
      salaryMaxAmount: null,
    }
  }

  if (
    normalized.startsWith('応相談') ||
    normalized.startsWith('要相談') ||
    normalized.includes('面談時に説明')
  ) {
    return {
      salaryType: 'negotiable',
      salaryMinAmount: null,
      salaryMaxAmount: null,
    }
  }

  const prefixEntry = Object.entries(LEGACY_PREFIX_TO_SALARY_TYPE).find(([prefix]) =>
    normalized.startsWith(prefix)
  )
  if (!prefixEntry) {
    return null
  }

  const [prefix, mappedSalaryType] = prefixEntry
  const salaryType = mappedSalaryType as JobSalaryType
  const suffix = normalized.slice(prefix.length).replace(/^[:：]/, '')
  const amountToken = '[0-9]+(?:,[0-9]{3})*(?:\\.[0-9]+)?(?:万)?'

  const rangeMatch = suffix.match(
    new RegExp(`^(${amountToken})(?:円)?[〜~～\\-−ー]+(${amountToken})(?:円)?$`)
  )
  if (rangeMatch) {
    const salaryMinAmount = parseSalaryAmountToken(rangeMatch[1])
    const salaryMaxAmount = parseSalaryAmountToken(rangeMatch[2])
    if (salaryMinAmount === null || salaryMaxAmount === null) return null
    return {
      salaryType,
      salaryMinAmount,
      salaryMaxAmount,
    }
  }

  const minOnlyMatch = suffix.match(
    new RegExp(`^(${amountToken})(?:円)?(?:[〜~～\\-−ー]+|以上)$`)
  )
  if (minOnlyMatch) {
    const salaryMinAmount = parseSalaryAmountToken(minOnlyMatch[1])
    if (salaryMinAmount === null) return null
    return {
      salaryType,
      salaryMinAmount,
      salaryMaxAmount: null,
    }
  }

  const singleMatch = suffix.match(new RegExp(`^(${amountToken})(?:円)?$`))
  if (singleMatch) {
    const salaryMinAmount = parseSalaryAmountToken(singleMatch[1])
    if (salaryMinAmount === null) return null
    return {
      salaryType,
      salaryMinAmount,
      salaryMaxAmount: null,
    }
  }

  return null
}

export function resolveStructuredSalaryValue(
  source: StructuredSalarySource
): StructuredSalaryValue | null {
  const structured = validateStructuredSalaryInput(
    {
      salaryType: source.salaryType,
      salaryMinAmount: source.salaryMinAmount,
      salaryMaxAmount: source.salaryMaxAmount,
    },
    false
  )
  if (!('error' in structured)) {
    return structured
  }

  if (typeof source.salary !== 'string') {
    return null
  }

  return parseStructuredSalaryDisplay(source.salary)
}

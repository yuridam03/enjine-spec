import { normalizePostalCode } from '@/lib/companies/contact-address'

export interface PostalCodeLookupResult {
  postalCode: string
  prefecture: string | null
  city: string | null
  town: string | null
  hasMultipleTowns: boolean
  candidateTowns: string[]
}

export interface PostalCodeAutofillFields {
  prefecture: string
  city: string
  streetAddress: string
}

export function normalizePostalCodeDigits(value: unknown): string | null {
  const normalized = normalizePostalCode(value)
  if (!normalized) return null
  return normalized.replace('-', '')
}

function shouldAutofillField(
  currentValue: string,
  previousAutofilledValue: string
): boolean {
  const trimmedCurrentValue = currentValue.trim()
  const trimmedPreviousAutofilledValue = previousAutofilledValue.trim()

  return (
    trimmedCurrentValue.length === 0 ||
    (trimmedPreviousAutofilledValue.length > 0 &&
      trimmedCurrentValue === trimmedPreviousAutofilledValue)
  )
}

export function applyPostalCodeLookupAutofill(args: {
  current: PostalCodeAutofillFields
  previousAutofilled: PostalCodeAutofillFields
  lookup: Pick<PostalCodeLookupResult, 'prefecture' | 'city' | 'town'>
}): {
  next: PostalCodeAutofillFields
  autofilled: PostalCodeAutofillFields
} {
  const next: PostalCodeAutofillFields = { ...args.current }
  const autofilled: PostalCodeAutofillFields = { ...args.previousAutofilled }

  const assignments: Array<{
    field: keyof PostalCodeAutofillFields
    lookupValue: string | null
  }> = [
    { field: 'prefecture', lookupValue: args.lookup.prefecture },
    { field: 'city', lookupValue: args.lookup.city },
    { field: 'streetAddress', lookupValue: args.lookup.town },
  ]

  for (const assignment of assignments) {
    const previousAutofilledValue = args.previousAutofilled[assignment.field]
    if (
      !shouldAutofillField(args.current[assignment.field], previousAutofilledValue)
    ) {
      continue
    }

    next[assignment.field] = assignment.lookupValue ?? ''
    autofilled[assignment.field] = assignment.lookupValue ?? ''
  }

  return { next, autofilled }
}

export async function fetchPostalCodeLookup(
  postalCode: string
): Promise<PostalCodeLookupResult> {
  const response = await fetch(
    `/api/postal-code/lookup?postalCode=${encodeURIComponent(postalCode)}`,
    {
      method: 'GET',
      cache: 'no-store',
    }
  )

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      error?: string
    }
    throw new Error(payload.error ?? '郵便番号から住所を取得できませんでした')
  }

  return (await response.json()) as PostalCodeLookupResult
}

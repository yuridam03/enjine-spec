import type { AttributionSourceType, AttributionTouchpointType } from '@/types/domain'

import type { AttributionFilterInput, AttributionFilters } from '@/lib/admin/attribution/types'

const VALID_SOURCE_TYPES = new Set<AttributionSourceType>([
  'referral',
  'seo',
  'paid',
  'direct',
  'unknown',
])

const VALID_TOUCHPOINT_TYPES = new Set<AttributionTouchpointType>(['first_touch', 'latest_touch'])

function normalizeDate(value: string | null | undefined): string | null {
  if (!value) {
    return null
  }

  const trimmed = value.trim()
  if (!trimmed || Number.isNaN(Date.parse(trimmed))) {
    return null
  }

  return trimmed
}

function normalizeNullableString(value: string | null | undefined): string | null {
  if (!value) {
    return null
  }

  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function normalizeSourceTypes(input: AttributionFilterInput): AttributionSourceType[] {
  const candidates = [...(input.sourceTypes ?? []), input.sourceType].filter(
    (value): value is string => typeof value === 'string'
  )

  const uniqueSourceTypes: AttributionSourceType[] = []
  for (const candidate of candidates) {
    const trimmed = candidate.trim()
    if (!VALID_SOURCE_TYPES.has(trimmed as AttributionSourceType)) {
      continue
    }

    const sourceType = trimmed as AttributionSourceType
    if (!uniqueSourceTypes.includes(sourceType)) {
      uniqueSourceTypes.push(sourceType)
    }
  }

  return uniqueSourceTypes
}

function normalizeMatchedOnly(value: boolean | string | null | undefined): boolean {
  if (typeof value === 'boolean') {
    return value
  }

  return value === 'true'
}

function normalizeTouchpointType(value: string | null | undefined): AttributionTouchpointType {
  if (value && VALID_TOUCHPOINT_TYPES.has(value as AttributionTouchpointType)) {
    return value as AttributionTouchpointType
  }

  return 'first_touch'
}

export function normalizeAttributionFilters(input: AttributionFilterInput = {}): AttributionFilters {
  return {
    startDate: normalizeDate(input.startDate),
    endDate: normalizeDate(input.endDate),
    sourceTypes: normalizeSourceTypes(input),
    utmCampaign: normalizeNullableString(input.utmCampaign),
    searchKeyword: normalizeNullableString(input.searchKeyword),
    matchedOnly: normalizeMatchedOnly(input.matchedOnly),
    touchpointType: normalizeTouchpointType(input.touchpointType),
  }
}

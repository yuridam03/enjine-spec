import { NextResponse } from 'next/server'

import { normalizeAttributionFilters } from '@/lib/admin/attribution/filters'
import type {
  AttributionAggregationRows,
  AttributionAggregationResult,
  AttributionFilterInput,
  AttributionFilters,
} from '@/lib/admin/attribution/types'

const DEFAULT_PERIOD_DAYS = 30
const CSV_OR_JSON = new Set(['csv', 'json'])
const FORMULA_PREFIX_PATTERN = /^[=+\-@]/

export type AttributionMissingPrerequisite = 'signup_linking'

export type AttributionResponseMeta = {
  isDataReady: boolean
  missingPrerequisites: AttributionMissingPrerequisite[]
}

export type ParsedAttributionRequest = {
  filters: AttributionFilters
  page: number
  limit: number
  internalUserId: string | null
}

function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function defaultPeriod(): Pick<AttributionFilters, 'startDate' | 'endDate'> {
  const endDate = new Date()
  const startDate = new Date(endDate)
  startDate.setUTCDate(startDate.getUTCDate() - DEFAULT_PERIOD_DAYS)

  return {
    startDate: formatDateOnly(startDate),
    endDate: formatDateOnly(endDate),
  }
}

function parsePositiveInt(value: string | null, fallback: number): number {
  if (!value) {
    return fallback
  }

  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

export function parseAttributionRequest(searchParams: URLSearchParams): ParsedAttributionRequest {
  const period = defaultPeriod()
  const input: AttributionFilterInput = {
    startDate: searchParams.get('startDate') ?? period.startDate,
    endDate: searchParams.get('endDate') ?? period.endDate,
    sourceType: searchParams.get('sourceType'),
    sourceTypes: searchParams.getAll('sourceType'),
    utmCampaign: searchParams.get('utmCampaign'),
    searchKeyword: searchParams.get('searchKeyword'),
    matchedOnly: searchParams.get('matchedOnly'),
    touchpointType: searchParams.get('touchpointType'),
  }

  return {
    filters: normalizeAttributionFilters(input),
    page: parsePositiveInt(searchParams.get('page'), 1),
    limit: Math.min(parsePositiveInt(searchParams.get('limit'), 20), 100),
    internalUserId: searchParams.get('internal_user_id')?.trim() || null,
  }
}

export function parseExportFormat(searchParams: URLSearchParams): 'csv' | 'json' {
  const format = searchParams.get('format') ?? 'json'
  return CSV_OR_JSON.has(format) ? (format as 'csv' | 'json') : 'json'
}

export function unauthorizedAdminResponse() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

export function buildAttributionResponseMeta(
  rows: AttributionAggregationRows,
  aggregation: AttributionAggregationResult
): AttributionResponseMeta {
  const missingPrerequisites: AttributionMissingPrerequisite[] = []
  const hasUnlinkedTouchData = rows.firstTouchRows.length > 0 || rows.latestTouchRows.length > 0
  const hasLinkedCvData =
    rows.signupLinkRows.length > 0 ||
    aggregation.journeys.some((journey) => Boolean(journey.signupLinkedAt))

  if (hasUnlinkedTouchData && !hasLinkedCvData) {
    missingPrerequisites.push('signup_linking')
  }

  return {
    isDataReady: missingPrerequisites.length === 0,
    missingPrerequisites,
  }
}

export function escapeCsvCell(value: string | null): string {
  if (value === null) {
    return ''
  }

  const escaped = FORMULA_PREFIX_PATTERN.test(value) ? `'${value}` : value
  const normalized = escaped.replaceAll('"', '""')
  return /[",\n\r]/.test(normalized) ? `"${normalized}"` : normalized
}

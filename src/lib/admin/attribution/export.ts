import type { AttributionAggregationResult, AttributionUserJourneyDetail } from '@/lib/admin/attribution/types'
import type { AttributionFilters } from '@/lib/admin/attribution/types'
import { escapeCsvCell } from '@/lib/admin/attribution/http'

const CSV_HEADERS = [
  'internal_user_id',
  'first_touch_attribution_id',
  'first_touch_source_type',
  'first_touch_utm_campaign',
  'first_touch_search_keyword',
  'first_touch_attributed_at',
  'first_touch_landing_page',
  'first_touch_landing_path',
  'latest_touch_attribution_id',
  'latest_touch_source_type',
  'latest_touch_utm_campaign',
  'latest_touch_search_keyword',
  'latest_touch_attributed_at',
  'latest_touch_landing_page',
  'latest_touch_landing_path',
  'signup_linked_at',
  'matched_application_id',
  'matched_application_created_at',
  'matched_application_updated_at',
] as const

function csvRow(values: Array<string | null>) {
  return values.map((value) => escapeCsvCell(value)).join(',')
}

function journeyToCsvRow(journey: AttributionUserJourneyDetail) {
  return csvRow([
    journey.internal_user_id,
    journey.firstTouch?.attributionId ?? null,
    journey.firstTouch?.sourceType ?? null,
    journey.firstTouch?.utmCampaign ?? null,
    journey.firstTouch?.searchKeyword ?? null,
    journey.firstTouch?.attributedAt ?? null,
    journey.firstTouch?.landingPage ?? null,
    journey.firstTouch?.landingPath ?? null,
    journey.latestTouch?.attributionId ?? null,
    journey.latestTouch?.sourceType ?? null,
    journey.latestTouch?.utmCampaign ?? null,
    journey.latestTouch?.searchKeyword ?? null,
    journey.latestTouch?.attributedAt ?? null,
    journey.latestTouch?.landingPage ?? null,
    journey.latestTouch?.landingPath ?? null,
    journey.signupLinkedAt,
    journey.matchedApplication?.applicationId ?? null,
    journey.matchedApplication?.createdAt ?? null,
    journey.matchedApplication?.updatedAt ?? null,
  ])
}

export function serializeAttributionCsvExport(aggregation: AttributionAggregationResult) {
  return [CSV_HEADERS.join(','), ...aggregation.journeys.map(journeyToCsvRow)].join('\n')
}

export function buildAttributionJsonExport(
  aggregation: AttributionAggregationResult,
  filters: AttributionFilters,
  meta: { isDataReady: boolean; missingPrerequisites: string[] }
) {
  return {
    overview: {
      totals: aggregation.overview.totals,
      funnel: aggregation.funnel,
    },
    breakdowns: {
      channel: aggregation.overview.channelBreakdown,
      campaign: aggregation.overview.campaignBreakdown,
      searchKeyword: aggregation.overview.searchKeywordBreakdown,
    },
    users: aggregation.journeys,
    filters,
    meta,
  }
}

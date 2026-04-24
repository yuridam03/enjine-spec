import type {
  AttributionAggregationResult,
  AttributionAggregationRows,
  AttributionApplicationRow,
  AttributionBreakdown,
  AttributionCampaignBreakdown,
  AttributionChannelBreakdown,
  AttributionJourneyMatch,
  AttributionJourneyTouchpoint,
  AttributionSearchKeywordBreakdown,
  AttributionSignupLinkRow,
  AttributionTouchRow,
  AttributionUserJourneyDetail,
} from '@/lib/admin/attribution/types'

function compareAscending(
  left: string,
  right: string
): number {
  return left.localeCompare(right)
}

function compareTouchRows(left: AttributionTouchRow, right: AttributionTouchRow): number {
  return (
    compareAscending(left.attributed_at, right.attributed_at) ||
    compareAscending(left.attribution_id, right.attribution_id)
  )
}

function compareLatestTouchRows(left: AttributionTouchRow, right: AttributionTouchRow): number {
  return (
    compareAscending(right.attributed_at, left.attributed_at) ||
    compareAscending(left.attribution_id, right.attribution_id)
  )
}

function compareSignupLinks(left: AttributionSignupLinkRow, right: AttributionSignupLinkRow): number {
  return (
    compareAscending(left.linked_at, right.linked_at) ||
    compareAscending(left.attribution_id, right.attribution_id)
  )
}

function compareApplications(
  left: AttributionApplicationRow,
  right: AttributionApplicationRow
): number {
  return (
    compareAscending(left.updated_at, right.updated_at) ||
    compareAscending(left.created_at, right.created_at) ||
    compareAscending(left.application_id, right.application_id)
  )
}

function uniqueFirstTouches(rows: AttributionTouchRow[]): Map<string, AttributionTouchRow> {
  const sortedRows = [...rows].sort(compareTouchRows)
  const touchMap = new Map<string, AttributionTouchRow>()

  for (const row of sortedRows) {
    if (!touchMap.has(row.internal_user_id)) {
      touchMap.set(row.internal_user_id, row)
    }
  }

  return touchMap
}

function uniqueLatestTouches(rows: AttributionTouchRow[]): Map<string, AttributionTouchRow> {
  const sortedRows = [...rows].sort(compareLatestTouchRows)
  const touchMap = new Map<string, AttributionTouchRow>()

  for (const row of sortedRows) {
    if (!touchMap.has(row.internal_user_id)) {
      touchMap.set(row.internal_user_id, row)
    }
  }

  return touchMap
}

function uniqueSignupLinks(rows: AttributionSignupLinkRow[]): Map<string, AttributionSignupLinkRow> {
  const sortedRows = [...rows]
    .filter((row) => row.link_type === 'signup')
    .sort(compareSignupLinks)
  const linkMap = new Map<string, AttributionSignupLinkRow>()

  for (const row of sortedRows) {
    if (!linkMap.has(row.internal_user_id)) {
      linkMap.set(row.internal_user_id, row)
    }
  }

  return linkMap
}

function matchedApplications(rows: AttributionApplicationRow[]): Map<string, AttributionApplicationRow> {
  const sortedRows = [...rows]
    .filter(
      (row) => row.status === 'approved' && row.assigned_user_ids.includes(row.internal_user_id)
    )
    .sort(compareApplications)
  const applicationMap = new Map<string, AttributionApplicationRow>()

  for (const row of sortedRows) {
    if (!applicationMap.has(row.internal_user_id)) {
      applicationMap.set(row.internal_user_id, row)
    }
  }

  return applicationMap
}

function toJourneyTouchpoint(row: AttributionTouchRow | null): AttributionJourneyTouchpoint | null {
  if (!row) {
    return null
  }

  return {
    attributionId: row.attribution_id,
    sourceType: row.source_type,
    utmCampaign: row.utm_campaign,
    searchKeyword: row.search_keyword,
    attributedAt: row.attributed_at,
    landingPage: row.landing_page,
    landingPath: row.landing_path,
  }
}

function toJourneyMatch(row: AttributionApplicationRow | null): AttributionJourneyMatch | null {
  if (!row) {
    return null
  }

  return {
    applicationId: row.application_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function toBreakdown(
  total: number,
  signedUp: number,
  matched: number
): AttributionBreakdown {
  return {
    firstTouchUsers: total,
    signedUpUsers: signedUp,
    matchedUsers: matched,
    signupConversionRate: total === 0 ? 0 : signedUp / total,
    matchConversionRate: total === 0 ? 0 : matched / total,
  }
}

function buildJourneys(
  firstTouches: Map<string, AttributionTouchRow>,
  latestTouches: Map<string, AttributionTouchRow>,
  signupLinks: Map<string, AttributionSignupLinkRow>,
  applications: Map<string, AttributionApplicationRow>
): AttributionUserJourneyDetail[] {
  return [...firstTouches.entries()]
    .sort((left, right) => compareAscending(left[0], right[0]))
    .map(([internalUserId, firstTouch]) => ({
      internal_user_id: internalUserId,
      firstTouch: toJourneyTouchpoint(firstTouch),
      latestTouch: toJourneyTouchpoint(latestTouches.get(internalUserId) ?? null),
      signupLinkedAt: signupLinks.get(internalUserId)?.linked_at ?? null,
      matchedApplication: toJourneyMatch(applications.get(internalUserId) ?? null),
    }))
}

function buildChannelBreakdown(
  journeys: AttributionUserJourneyDetail[]
): AttributionChannelBreakdown[] {
  const breakdownMap = new Map<string, AttributionChannelBreakdown>()

  for (const journey of journeys) {
    const sourceType = journey.firstTouch?.sourceType
    if (!sourceType) {
      continue
    }

    const current = breakdownMap.get(sourceType) ?? {
      sourceType,
      ...toBreakdown(0, 0, 0),
    }

    current.firstTouchUsers += 1
    if (journey.signupLinkedAt) {
      current.signedUpUsers += 1
    }
    if (journey.matchedApplication) {
      current.matchedUsers += 1
    }

    Object.assign(current, toBreakdown(current.firstTouchUsers, current.signedUpUsers, current.matchedUsers))
    breakdownMap.set(sourceType, current)
  }

  return [...breakdownMap.values()].sort((left, right) =>
    compareAscending(left.sourceType, right.sourceType)
  )
}

function buildCampaignBreakdown(
  journeys: AttributionUserJourneyDetail[]
): AttributionCampaignBreakdown[] {
  const breakdownMap = new Map<string, AttributionCampaignBreakdown>()

  for (const journey of journeys) {
    const utmCampaign = journey.firstTouch?.utmCampaign
    if (!utmCampaign) {
      continue
    }

    const current = breakdownMap.get(utmCampaign) ?? {
      utmCampaign,
      ...toBreakdown(0, 0, 0),
    }

    current.firstTouchUsers += 1
    if (journey.signupLinkedAt) {
      current.signedUpUsers += 1
    }
    if (journey.matchedApplication) {
      current.matchedUsers += 1
    }

    Object.assign(current, toBreakdown(current.firstTouchUsers, current.signedUpUsers, current.matchedUsers))
    breakdownMap.set(utmCampaign, current)
  }

  return [...breakdownMap.values()].sort((left, right) =>
    compareAscending(left.utmCampaign, right.utmCampaign)
  )
}

function buildSearchKeywordBreakdown(
  journeys: AttributionUserJourneyDetail[]
): AttributionSearchKeywordBreakdown[] {
  const breakdownMap = new Map<string, AttributionSearchKeywordBreakdown>()

  for (const journey of journeys) {
    const searchKeyword = journey.firstTouch?.searchKeyword
    if (!searchKeyword) {
      continue
    }

    const current = breakdownMap.get(searchKeyword) ?? {
      searchKeyword,
      ...toBreakdown(0, 0, 0),
    }

    current.firstTouchUsers += 1
    if (journey.signupLinkedAt) {
      current.signedUpUsers += 1
    }
    if (journey.matchedApplication) {
      current.matchedUsers += 1
    }

    Object.assign(current, toBreakdown(current.firstTouchUsers, current.signedUpUsers, current.matchedUsers))
    breakdownMap.set(searchKeyword, current)
  }

  return [...breakdownMap.values()].sort((left, right) =>
    compareAscending(left.searchKeyword, right.searchKeyword)
  )
}

export function buildAttributionAggregation({
  firstTouchRows,
  latestTouchRows,
  signupLinkRows,
  applicationRows,
}: AttributionAggregationRows): AttributionAggregationResult {
  const firstTouches = uniqueFirstTouches(firstTouchRows)
  const latestTouches = uniqueLatestTouches(latestTouchRows)
  const signupLinks = uniqueSignupLinks(signupLinkRows)
  const applications = matchedApplications(applicationRows)

  const journeys = buildJourneys(firstTouches, latestTouches, signupLinks, applications)
  const funnel = toBreakdown(
    journeys.length,
    journeys.filter((journey) => Boolean(journey.signupLinkedAt)).length,
    journeys.filter((journey) => Boolean(journey.matchedApplication)).length
  )

  return {
    overview: {
      totals: funnel,
      channelBreakdown: buildChannelBreakdown(journeys),
      campaignBreakdown: buildCampaignBreakdown(journeys),
      searchKeywordBreakdown: buildSearchKeywordBreakdown(journeys),
    },
    funnel,
    journeys,
  }
}

import type {
  ApplicationStatus,
  AttributionLinkType,
  AttributionSourceType,
  AttributionTouchpointType,
} from '@/types/domain'

export type AttributionFilters = {
  startDate: string | null
  endDate: string | null
  sourceTypes: AttributionSourceType[]
  utmCampaign: string | null
  searchKeyword: string | null
  matchedOnly: boolean
  touchpointType: AttributionTouchpointType
}

export type AttributionFilterInput = {
  startDate?: string | null
  endDate?: string | null
  sourceType?: string | null
  sourceTypes?: string[] | null
  utmCampaign?: string | null
  searchKeyword?: string | null
  matchedOnly?: boolean | string | null
  touchpointType?: string | null
}

export type AttributionTouchRow = {
  attribution_id: string
  internal_user_id: string
  touchpoint_type: AttributionTouchpointType
  source_type: AttributionSourceType
  utm_campaign: string | null
  search_keyword: string | null
  attributed_at: string
  landing_page: string
  landing_path: string | null
}

export type AttributionSignupLinkRow = {
  attribution_id: string
  internal_user_id: string
  linked_at: string
  link_type: AttributionLinkType
  session_key?: string | null
}

export type AttributionApplicationRow = {
  application_id: string
  internal_user_id: string
  status: ApplicationStatus
  assigned_user_ids: string[]
  created_at: string
  updated_at: string
}

export type AttributionJourneyTouchpoint = {
  attributionId: string
  sourceType: AttributionSourceType
  utmCampaign: string | null
  searchKeyword: string | null
  attributedAt: string
  landingPage: string
  landingPath: string | null
}

export type AttributionJourneyMatch = {
  applicationId: string
  createdAt: string
  updatedAt: string
}

export type AttributionUserJourneyDetail = {
  internal_user_id: string
  firstTouch: AttributionJourneyTouchpoint | null
  latestTouch: AttributionJourneyTouchpoint | null
  signupLinkedAt: string | null
  matchedApplication: AttributionJourneyMatch | null
}

export type AttributionFunnelSummary = {
  firstTouchUsers: number
  signedUpUsers: number
  matchedUsers: number
  signupConversionRate: number
  matchConversionRate: number
}

export type AttributionBreakdown = {
  firstTouchUsers: number
  signedUpUsers: number
  matchedUsers: number
  signupConversionRate: number
  matchConversionRate: number
}

export type AttributionChannelBreakdown = AttributionBreakdown & {
  sourceType: AttributionSourceType
}

export type AttributionCampaignBreakdown = AttributionBreakdown & {
  utmCampaign: string
}

export type AttributionSearchKeywordBreakdown = AttributionBreakdown & {
  searchKeyword: string
}

export type AttributionOverview = {
  totals: AttributionFunnelSummary
  channelBreakdown: AttributionChannelBreakdown[]
  campaignBreakdown: AttributionCampaignBreakdown[]
  searchKeywordBreakdown: AttributionSearchKeywordBreakdown[]
}

export type AttributionAggregationResult = {
  overview: AttributionOverview
  funnel: AttributionFunnelSummary
  journeys: AttributionUserJourneyDetail[]
}

export type AttributionAggregationRows = {
  firstTouchRows: AttributionTouchRow[]
  latestTouchRows: AttributionTouchRow[]
  signupLinkRows: AttributionSignupLinkRow[]
  applicationRows: AttributionApplicationRow[]
}

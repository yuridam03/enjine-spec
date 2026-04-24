import { projectRowToResponse } from './helpers'
import type { ProjectRow } from './helpers'
import type { ProjectAttachment } from './attachments'
import { formatBusinessCategoriesForCompany } from './detail-display'

export interface ProjectSearchFilters {
  jobCategory?: string
  location?: string
  compensationMin?: number
  compensationMax?: number
  dateFrom?: string
  dateTo?: string
  verifiedOnly: boolean
  sort: 'newest' | 'compensation_desc' | 'recommended'
  cursor?: string
  limit: number
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/
const VALID_SORTS = ['newest', 'compensation_desc', 'recommended'] as const

export function parseSearchParams(searchParams: URLSearchParams): ProjectSearchFilters {
  const jobCategory = searchParams.get('jobCategory')?.trim() || undefined
  const location = searchParams.get('location')?.trim() || undefined

  // compensationMin / Max
  let compensationMin: number | undefined
  const minStr = searchParams.get('compensationMin')
  if (minStr) {
    const n = parseInt(minStr, 10)
    if (!isNaN(n) && n > 0) compensationMin = n
  }

  let compensationMax: number | undefined
  const maxStr = searchParams.get('compensationMax')
  if (maxStr) {
    const n = parseInt(maxStr, 10)
    if (!isNaN(n) && n > 0) compensationMax = n
  }

  // dates
  const dateFromRaw = searchParams.get('dateFrom')
  const dateFrom = dateFromRaw && DATE_REGEX.test(dateFromRaw) ? dateFromRaw : undefined

  const dateToRaw = searchParams.get('dateTo')
  const dateTo = dateToRaw && DATE_REGEX.test(dateToRaw) ? dateToRaw : undefined

  const verifiedOnly = searchParams.get('verifiedOnly') !== 'false'

  // sort
  const sortRaw = searchParams.get('sort') as string | null
  const sort = VALID_SORTS.includes(sortRaw as typeof VALID_SORTS[number])
    ? (sortRaw as ProjectSearchFilters['sort'])
    : 'newest'

  // cursor
  const cursor = searchParams.get('cursor')?.trim() || undefined

  // limit
  let limit = 20
  const limitStr = searchParams.get('limit')
  if (limitStr) {
    const n = parseInt(limitStr, 10)
    if (!isNaN(n)) {
      limit = Math.max(1, Math.min(50, n))
    }
  }

  return {
    jobCategory,
    location,
    compensationMin,
    compensationMax,
    dateFrom,
    dateTo,
    verifiedOnly,
    sort,
    cursor,
    limit,
  }
}

export interface ProjectSearchFilterValues {
  jobCategory: string
  location: string
  compensationMin: string
  compensationMax: string
  dateFrom: string
  dateTo: string
  verifiedOnly: boolean
}

export const DEFAULT_PROJECT_SEARCH_FILTERS: ProjectSearchFilterValues = {
  jobCategory: '',
  location: '',
  compensationMin: '',
  compensationMax: '',
  dateFrom: '',
  dateTo: '',
  verifiedOnly: true,
}

export function parseProjectSearchFilterValues(
  searchParams: URLSearchParams,
): ProjectSearchFilterValues {
  const parsed = parseSearchParams(searchParams)

  return {
    jobCategory: parsed.jobCategory ?? '',
    location: parsed.location ?? '',
    compensationMin: parsed.compensationMin != null ? String(parsed.compensationMin) : '',
    compensationMax: parsed.compensationMax != null ? String(parsed.compensationMax) : '',
    dateFrom: parsed.dateFrom ?? '',
    dateTo: parsed.dateTo ?? '',
    verifiedOnly: parsed.verifiedOnly,
  }
}

type BuildProjectSearchOptions = {
  sort?: ProjectSearchFilters['sort']
  cursor?: string
  limit?: number
}

export function buildProjectSearchParams(
  filters: ProjectSearchFilterValues,
  options: BuildProjectSearchOptions = {},
): URLSearchParams {
  const params = new URLSearchParams()

  if (filters.jobCategory) params.set('jobCategory', filters.jobCategory)
  if (filters.location) params.set('location', filters.location)
  if (filters.compensationMin) params.set('compensationMin', filters.compensationMin)
  if (filters.compensationMax) params.set('compensationMax', filters.compensationMax)
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom)
  if (filters.dateTo) params.set('dateTo', filters.dateTo)
  if (!filters.verifiedOnly) params.set('verifiedOnly', 'false')
  if (options.sort && options.sort !== 'newest') {
    params.set('sort', options.sort)
  }
  if (options.cursor) params.set('cursor', options.cursor)
  if (options.limit && options.limit !== 20) params.set('limit', String(options.limit))

  return params
}

export function hasMeaningfulProjectSearchFilters(
  filters: Partial<ProjectSearchFilterValues> | undefined,
): boolean {
  if (!filters) {
    return false
  }

  return (
    Boolean(filters.jobCategory) ||
    Boolean(filters.location) ||
    Boolean(filters.compensationMin) ||
    Boolean(filters.compensationMax) ||
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo) ||
    filters.verifiedOnly === false
  )
}

export function canonicalizeProjectSearchParams(
  searchParams: URLSearchParams,
): URLSearchParams {
  const parsed = parseSearchParams(searchParams)

  return buildProjectSearchParams(
    parseProjectSearchFilterValues(searchParams),
    {
      sort: parsed.sort,
      cursor: parsed.cursor,
      limit: parsed.limit,
    },
  )
}

export const PROJECT_VERIFIED_COMPANY_GRACE_PERIOD_DAYS = 30

export function buildProjectVerifiedCompanyOrClause(referenceTime = new Date()): string {
  const cutoff = new Date(
    referenceTime.getTime() - PROJECT_VERIFIED_COMPANY_GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString()

  return [
    'identity_verification_status.eq.verified',
    `and(anti_social_check_status.eq.verified,or(anti_social_check_expires_at.is.null,anti_social_check_expires_at.gt.${cutoff}))`,
    'referral_badge.not.is.null',
  ].join(',')
}

/**
 * Extract numeric amount from compensation text.
 * e.g. "日当 25,000円" → 25000, "応相談" → null
 */
export function parseCompensationAmount(compensation: string | null | undefined): number | null {
  if (typeof compensation !== 'string' || !compensation) return null
  const match = compensation.match(/[\d,]+/)
  if (!match) return null
  const num = parseInt(match[0].replace(/,/g, ''), 10)
  return isNaN(num) ? null : num
}

// --- Response types ---

export interface ProjectSearchResultResponse {
  id: string
  companyId: string
  companyName: string
  companyLogoUrl: string | null
  title: string
  description: string
  requiredJobCategories: string[]
  requiredHeadcount: number
  location: string
  startDate: string
  endDate: string
  recruitmentDeadline: string | null
  buildingType: string | null
  compensation: string
  status: string
  createdAt: string
}

export function projectSearchResultToResponse(row: Record<string, unknown>): ProjectSearchResultResponse {
  const company = (row.company ?? row.companies) as Record<string, unknown> | null
  return {
    id: row.id as string,
    companyId: row.company_id as string,
    companyName: company ? (company.name as string) : '',
    companyLogoUrl: company ? ((company.logo_url as string | null) ?? null) : null,
    title: row.title as string,
    description: row.description as string,
    requiredJobCategories: (row.required_job_categories as string[] | null) ?? [],
    requiredHeadcount: row.required_headcount as number,
    location: row.location as string,
    startDate: row.start_date as string,
    endDate: row.end_date as string,
    recruitmentDeadline: (row.recruitment_deadline as string | null) ?? null,
    buildingType: (row.building_type as string | null) ?? null,
    compensation: row.compensation as string,
    status: row.status as string,
    createdAt: row.created_at as string,
  }
}

export interface CompanyProfileResponse {
  id: string
  name: string
  address: string
  strengths: string | null
  specialties: string | null
  logoUrl: string | null
  photoUrls: string[]
  averageRating: number
  identityVerificationStatus: string
  antiSocialCheckStatus: string
  antiSocialCheckExpiresAt: string | null
  referralBadge: string | null
  /** 対応業種（大分類・小分類を整形した表示用テキスト） */
  businessCategoriesLine: string
  websiteUrl: string | null
  /** 対応エリア（都道府県を「、」区切り） */
  serviceAreaLine: string
}

export interface ProjectDetailWithCompanyResponse {
  id: string
  companyId: string
  createdByUserId: string
  title: string
  description: string
  requiredJobCategories: string[]
  requiredHeadcount: number
  location: string
  startDate: string
  endDate: string
  compensation: string
  attachments: ProjectAttachment[]
  requiredQualifications: string[]
  requiredExperienceYears: number | null
  status: string
  rejectionReason: string | null
  createdAt: string
  updatedAt: string
  company: CompanyProfileResponse | null
}

export function projectDetailToResponse(row: Record<string, unknown>): ProjectDetailWithCompanyResponse {
  const base = projectRowToResponse(row as unknown as ProjectRow)
  const company = row.company as Record<string, unknown> | null

  return {
    ...base,
    company: company ? {
      id: company.id as string,
      name: company.name as string,
      address: company.address as string,
      strengths: (company.strengths as string | null) ?? null,
      specialties: (company.specialties as string | null) ?? null,
      logoUrl: (company.logo_url as string | null) ?? null,
      photoUrls: (company.photo_urls as string[] | null) ?? [],
      averageRating: company.average_rating as number,
      identityVerificationStatus: company.identity_verification_status as string,
      antiSocialCheckStatus: company.anti_social_check_status as string,
      antiSocialCheckExpiresAt: (company.anti_social_check_expires_at as string | null) ?? null,
      referralBadge: (company.referral_badge as string | null) ?? null,
      businessCategoriesLine: formatBusinessCategoriesForCompany(
        (company.business_category_large_codes as string[] | null) ?? [],
        (company.business_category_small_codes as string[] | null) ?? [],
      ),
      websiteUrl: (company.website_url as string | null) ?? null,
      serviceAreaLine: (
        (company.service_area_prefectures as string[] | null) ?? []
      ).join('、'),
    } : null,
  }
}

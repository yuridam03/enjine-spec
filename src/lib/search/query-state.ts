import type { BadgeType } from '@/types/domain'

export interface CompanySearchFilterValues {
  jobCategory: string
  qualifications: string
  constructionContent: string
  receivingInterest: string
  location: string
  availableFrom: string
  availableTo: string
  verifiedOnly: boolean
  badgeTypes: BadgeType[]
}

export const DEFAULT_COMPANY_SEARCH_FILTERS: CompanySearchFilterValues = {
  jobCategory: '',
  qualifications: '',
  constructionContent: '',
  receivingInterest: '',
  location: '',
  availableFrom: '',
  availableTo: '',
  verifiedOnly: true,
  badgeTypes: [],
}

function parseBooleanParam(value: string | null): boolean | null {
  if (value === 'true') return true
  if (value === 'false') return false
  return null
}

function parseBadgeTypesParam(searchParams: URLSearchParams): BadgeType[] {
  return (searchParams.get('badgeTypes') || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean) as BadgeType[]
}

function resolveLegacyVerifiedOnly(searchParams: URLSearchParams): boolean | null {
  const legacyValues = [
    searchParams.get('identityVerified'),
    searchParams.get('antiSocialChecked'),
    searchParams.get('hasReferralBadge'),
    searchParams.get('hasAnyBadge'),
  ]

  if (legacyValues.some((value) => value === 'true')) {
    return true
  }

  if (legacyValues.some((value) => value === 'false')) {
    return false
  }

  return null
}

export function resolveCompanyVerifiedOnly(
  searchParams: URLSearchParams,
  badgeTypes: BadgeType[] = parseBadgeTypesParam(searchParams),
): boolean {
  const explicit = parseBooleanParam(searchParams.get('verifiedOnly'))
  if (explicit !== null) {
    return explicit
  }

  if (badgeTypes.length > 0) {
    return false
  }

  const legacy = resolveLegacyVerifiedOnly(searchParams)
  if (legacy !== null) {
    return legacy
  }

  return true
}

export function parseCompanySearchFilterValues(
  searchParams: URLSearchParams,
): CompanySearchFilterValues {
  const badgeTypes = parseBadgeTypesParam(searchParams)

  return {
    jobCategory: searchParams.get('jobCategory') || '',
    qualifications: searchParams.get('qualifications') || '',
    constructionContent: searchParams.get('constructionContent') || '',
    receivingInterest: searchParams.get('receivingInterest') || '',
    location: searchParams.get('location') || '',
    availableFrom: searchParams.get('availableFrom') || '',
    availableTo: searchParams.get('availableFrom') ? searchParams.get('availableTo') || '' : '',
    verifiedOnly: resolveCompanyVerifiedOnly(searchParams, badgeTypes),
    badgeTypes,
  }
}

export function hasMeaningfulCompanyFilters(
  filters: Partial<CompanySearchFilterValues> | undefined,
): boolean {
  if (!filters) {
    return false
  }

  return (
    Boolean(filters.jobCategory) ||
    Boolean(filters.qualifications) ||
    Boolean(filters.constructionContent) ||
    Boolean(filters.receivingInterest) ||
    Boolean(filters.location) ||
    Boolean(filters.availableFrom) ||
    Boolean(filters.availableTo) ||
    filters.verifiedOnly === false ||
    Boolean(filters.badgeTypes && filters.badgeTypes.length > 0)
  )
}

type CompanySearchParamOptions = {
  sort?: string
  page?: number
  limit?: number
}

export function buildCompanySearchParams(
  filters: CompanySearchFilterValues,
  options: CompanySearchParamOptions = {},
): URLSearchParams {
  const params = new URLSearchParams()
  const effectiveVerifiedOnly =
    filters.badgeTypes.length > 0 ? false : filters.verifiedOnly

  if (filters.jobCategory) params.set('jobCategory', filters.jobCategory)
  if (filters.qualifications) params.set('qualifications', filters.qualifications)
  if (filters.constructionContent) params.set('constructionContent', filters.constructionContent)
  if (filters.receivingInterest) params.set('receivingInterest', filters.receivingInterest)
  if (filters.location) params.set('location', filters.location)
  if (filters.availableFrom) {
    params.set('availableFrom', filters.availableFrom)
    if (filters.availableTo) {
      params.set('availableTo', filters.availableTo)
    }
  }
  if (!effectiveVerifiedOnly) {
    params.set('verifiedOnly', 'false')
  }
  if (filters.badgeTypes.length > 0) {
    params.set('badgeTypes', filters.badgeTypes.join(','))
  }
  if (options.sort && options.sort !== 'receiving_interest') {
    params.set('sort', options.sort)
  }
  if (options.page && options.page > 1) {
    params.set('page', String(options.page))
  }
  if (options.limit && options.limit !== 20) {
    params.set('limit', String(options.limit))
  }

  return params
}

export function canonicalizeCompanySearchParams(
  searchParams: URLSearchParams,
): URLSearchParams {
  const filters = parseCompanySearchFilterValues(searchParams)
  const sort = searchParams.get('sort') || 'receiving_interest'
  const page = Number(searchParams.get('page') || '1')
  const limit = Number(searchParams.get('limit') || '20')

  return buildCompanySearchParams(filters, {
    sort,
    page: Number.isFinite(page) ? page : 1,
    limit: Number.isFinite(limit) ? limit : 20,
  })
}

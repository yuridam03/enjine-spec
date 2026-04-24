import type { BadgeType } from '@/types/domain'
import { resolveCompanyVerifiedOnly } from './query-state'

export interface SearchCompaniesParams {
  jobCategory: string | null
  qualifications: string[] | null
  constructionContent: string | null
  receivingInterest: string | null
  location: string | null
  availableFrom: string | null
  availableTo: string | null
  verifiedOnly: boolean
  badgeTypes: BadgeType[] | null
  sort: 'receiving_interest' | 'rating' | 'newest'
  page: number
  limit: number
}

const VALID_SORTS = ['receiving_interest', 'rating', 'newest'] as const
const VALID_RECEIVING_INTERESTS = ['urgent', 'soon', 'if_timing'] as const
const VALID_BADGE_TYPES: BadgeType[] = [
  'identity', 'corporate', 'construction_license', 'insurance', 'ccus', 'greensite', 'antisocial',
]
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

function trimToNull(value: string | null): string | null {
  if (!value) return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

/**
 * Escape ILIKE/LIKE pattern metacharacters (%, _) to prevent
 * user-supplied wildcards from widening search results.
 */
function escapeLikePattern(value: string): string {
  return value.replace(/[%_\\]/g, '\\$&')
}

export function validateSearchParams(
  searchParams: URLSearchParams
): SearchCompaniesParams | { error: string } {
  // jobCategory
  const jobCategory = trimToNull(searchParams.get('jobCategory'))
  if (jobCategory && jobCategory.length > 100) {
    return { error: 'jobCategory must be 100 characters or less' }
  }

  // qualifications
  let qualifications: string[] | null = null
  const qualificationsRaw = searchParams.get('qualifications')
  if (qualificationsRaw !== null) {
    const parsed = qualificationsRaw
      .split(',')
      .map((q) => q.trim())
      .filter((q) => q.length > 0)
    if (parsed.length === 0) {
      qualifications = null
    } else {
      if (parsed.length > 10) {
        return { error: 'qualifications must have 10 items or less' }
      }
      for (const q of parsed) {
        if (q.length > 100) {
          return { error: 'Each qualification must be 100 characters or less' }
        }
      }
      qualifications = parsed
    }
  }

  // constructionContent
  const constructionContent = trimToNull(searchParams.get('constructionContent'))
  if (constructionContent && constructionContent.length > 200) {
    return { error: 'constructionContent must be 200 characters or less' }
  }

  // receivingInterest
  let receivingInterest: string | null = null
  const riRaw = searchParams.get('receivingInterest')
  if (riRaw !== null && riRaw.trim() !== '') {
    if (!(VALID_RECEIVING_INTERESTS as readonly string[]).includes(riRaw.trim())) {
      return { error: 'receivingInterest must be one of: urgent, soon, if_timing' }
    }
    receivingInterest = riRaw.trim()
  }

  // location
  const location = trimToNull(searchParams.get('location'))
  if (location && location.length > 200) {
    return { error: 'location must be 200 characters or less' }
  }

  // availableFrom / availableTo
  let availableFrom: string | null = null
  let availableTo: string | null = null
  const fromRaw = trimToNull(searchParams.get('availableFrom'))
  const toRaw = trimToNull(searchParams.get('availableTo'))

  if (fromRaw) {
    if (!DATE_REGEX.test(fromRaw)) {
      return { error: 'availableFrom must be in YYYY-MM-DD format' }
    }
    availableFrom = fromRaw
  }
  if (toRaw) {
    if (!DATE_REGEX.test(toRaw)) {
      return { error: 'availableTo must be in YYYY-MM-DD format' }
    }
    // availableTo without availableFrom → ignore
    if (availableFrom) {
      availableTo = toRaw
    }
  }
  if (availableFrom && availableTo && availableFrom > availableTo) {
    return { error: 'availableFrom must be before or equal to availableTo' }
  }

  // badgeTypes
  let badgeTypes: BadgeType[] | null = null
  const badgeTypesRaw = searchParams.get('badgeTypes')
  if (badgeTypesRaw !== null) {
    const parsed = badgeTypesRaw
      .split(',')
      .map((bt) => bt.trim())
      .filter((bt) => bt.length > 0)
    if (parsed.length === 0) {
      badgeTypes = null
    } else {
      if (parsed.length > 7) {
        return { error: 'badgeTypes must have 7 items or less' }
      }
      for (const bt of parsed) {
        if (!(VALID_BADGE_TYPES as string[]).includes(bt)) {
          return { error: `badgeTypes contains invalid value: ${bt}` }
        }
      }
      badgeTypes = parsed as BadgeType[]
    }
  }

  const verifiedOnly = resolveCompanyVerifiedOnly(
    searchParams,
    badgeTypes ?? undefined,
  )

  // sort
  const sortRaw = searchParams.get('sort')
  let sort: 'receiving_interest' | 'rating' | 'newest' = 'receiving_interest'
  if (sortRaw !== null && sortRaw.trim() !== '') {
    if (!(VALID_SORTS as readonly string[]).includes(sortRaw.trim())) {
      return { error: 'sort must be one of: receiving_interest, rating, newest' }
    }
    sort = sortRaw.trim() as typeof sort
  }

  // page
  let page = 1
  const pageRaw = searchParams.get('page')
  if (pageRaw !== null && pageRaw.trim() !== '') {
    const n = Number(pageRaw)
    if (!Number.isInteger(n) || n < 1 || n > 100) {
      return { error: 'page must be an integer between 1 and 100' }
    }
    page = n
  }

  // limit
  let limit = 20
  const limitRaw = searchParams.get('limit')
  if (limitRaw !== null && limitRaw.trim() !== '') {
    const n = Number(limitRaw)
    if (!Number.isInteger(n) || n < 1 || n > 50) {
      return { error: 'limit must be an integer between 1 and 50' }
    }
    limit = n
  }

  return {
    jobCategory: jobCategory ? escapeLikePattern(jobCategory) : null,
    qualifications,
    constructionContent: constructionContent ? escapeLikePattern(constructionContent) : null,
    receivingInterest,
    location: location ? escapeLikePattern(location) : null,
    availableFrom,
    availableTo,
    verifiedOnly,
    badgeTypes,
    sort,
    page,
    limit,
  }
}

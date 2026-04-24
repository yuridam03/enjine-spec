import { createAdminClient } from '@/lib/supabase/admin'
import { sanitizeText } from '@/lib/validations/common'

const PUBLIC_COMPANY_LIST_SELECT =
  'id, name, address, strengths, specialties, logo_url, average_rating, identity_verification_status, anti_social_check_status, anti_social_check_expires_at, referral_badge, updated_at'

export interface CompanyListItem {
  id: string
  name: string
  address: string
  strengths: string | null
  specialties: string | null
  logo_url: string | null
  average_rating: number
  identity_verification_status: string
  anti_social_check_status: string
  anti_social_check_expires_at?: string | null
  referral_badge: string | null
  updated_at: string
}

export interface CompanyListResult {
  items: CompanyListItem[]
  totalCount: number
}

export type PublicCompanyListSort = 'rating' | 'updated'
export type PublicCompanyPhotoFilter = 'with' | 'without'

interface GetPublicCompanyListParams {
  keyword?: string
  areas?: string[]
  category?: string
  sort?: PublicCompanyListSort
  photoFilter?: PublicCompanyPhotoFilter
  page: number
  limit: number
}

interface CompanyPhotoRow {
  id: string
  photo_urls: string[] | null
}

function hasCompanyPhotos(photoUrls: string[] | null | undefined): boolean {
  return (photoUrls ?? []).some((url) => typeof url === 'string' && url.trim().length > 0)
}

function buildAreaFilter(areas: string[]): string | null {
  if (areas.length === 0) return null
  return areas.map((area) => `address.ilike.%${area}%`).join(',')
}

export async function getPublicCompanyList({
  keyword,
  areas = [],
  category,
  sort = 'rating',
  photoFilter,
  page,
  limit,
}: GetPublicCompanyListParams): Promise<CompanyListResult> {
  const supabase = createAdminClient()
  const normalizedKeyword = keyword ? sanitizeText(keyword) : ''
  const areaFilter = buildAreaFilter(areas)

  // If category filter is set, first find matching company IDs via users
  let companyIds: string[] | null = null
  if (category) {
    const { data: users, error: usersError } = await supabase
      .from('users')
      .select('company_id')
      .ilike('job_category', `%${category}%`)

    if (usersError || !users) {
      return { items: [], totalCount: 0 }
    }

    companyIds = [...new Set(users.map((u) => u.company_id).filter(Boolean))] as string[]
    if (companyIds.length === 0) {
      return { items: [], totalCount: 0 }
    }
  }

  if (photoFilter) {
    let photoQuery = supabase
      .from('companies')
      .select('id, photo_urls')
      .eq('status', 'active')

    if (areaFilter) {
      photoQuery = photoQuery.or(areaFilter)
    }
    if (normalizedKeyword) {
      photoQuery = photoQuery.ilike('name', `%${normalizedKeyword}%`)
    }
    if (companyIds) {
      photoQuery = photoQuery.in('id', companyIds)
    }

    const { data: companiesWithPhotos, error: photosError } = await photoQuery

    if (photosError || !companiesWithPhotos) {
      return { items: [], totalCount: 0 }
    }

    companyIds = (companiesWithPhotos as CompanyPhotoRow[])
      .filter((company) => photoFilter === 'with'
        ? hasCompanyPhotos(company.photo_urls)
        : !hasCompanyPhotos(company.photo_urls))
      .map((company) => company.id)

    if (companyIds.length === 0) {
      return { items: [], totalCount: 0 }
    }
  }

  // Count query first (to clamp page before data fetch)
  let countQuery = supabase
    .from('companies')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'active')

  if (areaFilter) {
    countQuery = countQuery.or(areaFilter)
  }
  if (normalizedKeyword) {
    countQuery = countQuery.ilike('name', `%${normalizedKeyword}%`)
  }
  if (companyIds) {
    countQuery = countQuery.in('id', companyIds)
  }

  const { count } = await countQuery
  const totalCount = count ?? 0

  if (totalCount === 0) {
    return { items: [], totalCount: 0 }
  }

  // Clamp page to valid range
  const totalPages = Math.ceil(totalCount / limit)
  const clampedPage = Math.min(page, totalPages)

  // Build main query
  let query = supabase
    .from('companies')
    .select(PUBLIC_COMPANY_LIST_SELECT)
    .eq('status', 'active')

  if (areaFilter) {
    query = query.or(areaFilter)
  }
  if (normalizedKeyword) {
    query = query.ilike('name', `%${normalizedKeyword}%`)
  }
  if (companyIds) {
    query = query.in('id', companyIds)
  }

  if (sort === 'updated') {
    query = query
      .order('updated_at', { ascending: false })
      .order('average_rating', { ascending: false })
  } else {
    query = query
      .order('average_rating', { ascending: false })
      .order('updated_at', { ascending: false })
  }

  query = query.order('id', { ascending: false })

  const offset = (clampedPage - 1) * limit
  const { data, error } = await query.range(offset, offset + limit - 1)

  if (error || !data) {
    return { items: [], totalCount: 0 }
  }

  return {
    items: data as CompanyListItem[],
    totalCount,
  }
}

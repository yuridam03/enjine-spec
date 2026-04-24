import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'

const PUBLIC_COMPANY_SELECT =
  'id, name, address, strengths, specialties, logo_url, photo_urls, average_rating, identity_verification_status, anti_social_check_status, anti_social_check_expires_at, referral_badge, website_url, instagram_url, x_url, facebook_url, capital_amount, founded_year, employee_count, service_area_prefectures, business_category_large_codes, business_category_small_codes'

export interface PublicCompanyData {
  id: string
  name: string
  address: string
  strengths: string | null
  specialties: string | null
  website_url?: string | null
  instagram_url?: string | null
  x_url?: string | null
  facebook_url?: string | null
  capital_amount?: number | null
  founded_year?: number | null
  employee_count?: number | null
  service_area_prefectures?: string[] | null
  business_category_large_codes?: string[] | null
  business_category_small_codes?: string[] | null
  logo_url: string | null
  photo_urls: string[]
  average_rating: number
  identity_verification_status: string
  anti_social_check_status: string
  anti_social_check_expires_at?: string | null
  referral_badge: string | null
}

export interface PublicMemberData {
  id: string
  job_category: string | null
  qualifications: string[]
}

export interface PublicReviewData {
  id: string
  rating: number
  comment: string | null
  created_at: string
  reviewer: { name: string; logo_url: string | null } | null
  project: { title: string } | null
}

/**
 * Fetch a company's public data. Returns null if the ID is invalid,
 * the company doesn't exist, or the company isn't active.
 */
export async function fetchPublicCompany(id: string): Promise<PublicCompanyData | null> {
  if (!isValidPrefixedId(id, 'cmp')) return null

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('companies')
    .select(PUBLIC_COMPANY_SELECT)
    .eq('id', id)
    .eq('status', 'active')
    .single()

  if (error || !data) return null
  return data as PublicCompanyData
}

/**
 * Count reviews targeting a company.
 */
export async function fetchCompanyReviewCount(companyId: string): Promise<number> {
  const supabase = createAdminClient()
  const { count, error } = await supabase
    .from('reviews')
    .select('*', { count: 'exact', head: true })
    .eq('target_company_id', companyId)

  if (error) return 0
  return count ?? 0
}

/**
 * Fetch members of a company (job_category + qualifications only).
 */
export async function fetchCompanyMembers(companyId: string): Promise<PublicMemberData[]> {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('users')
    .select('id, job_category, qualifications')
    .eq('company_id', companyId)

  if (error || !data) return []
  return (data as Array<Record<string, unknown>>).map((row) => ({
    id: row.id as string,
    job_category: (row.job_category as string) ?? null,
    qualifications: (row.qualifications as string[]) ?? [],
  }))
}

const REVIEW_SELECT =
  'id, rating, comment, created_at, reviewer:companies!reviewer_company_id(name, logo_url), project:projects!project_id(title)'

/**
 * Fetch reviews targeting a company (newest first, up to `limit`).
 */
export async function fetchCompanyReviews(companyId: string, limit = 20): Promise<PublicReviewData[]> {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('reviews')
    .select(REVIEW_SELECT)
    .eq('target_company_id', companyId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error || !data) return []
  return data as unknown as PublicReviewData[]
}

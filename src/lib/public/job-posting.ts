import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'

export const PUBLIC_JOB_POSTING_LIST_SELECT =
  'id, reference_number, title, state, city, station, salary, job_type, published_at, updated_at, company:companies!inner(id, name, logo_url)'

export const PUBLIC_JOB_POSTING_DETAIL_SELECT =
  'id, reference_number, title, description, state, city, station, salary, job_type, benefits, insurance, prevent_smoke, working_hours, holiday, contract_period, requirements, headcount, education, trial_period, business_contents, job_information, image_urls, published_at, updated_at, company:companies!inner(id, name, address, strengths, specialties, business_category_large_codes, business_category_small_codes, logo_url, average_rating, identity_verification_status, anti_social_check_status, anti_social_check_expires_at, referral_badge)'

export interface PublicJobPostingCompany {
  id: string
  name: string
  address?: string
  strengths?: string | null
  specialties?: string | null
  business_category_large_codes?: string[] | null
  business_category_small_codes?: string[] | null
  logo_url: string | null
  average_rating?: number
  identity_verification_status?: string
  anti_social_check_status?: string
  anti_social_check_expires_at?: string | null
  referral_badge?: string | null
}

export interface PublicJobPostingListItem {
  id: string
  reference_number: string
  title: string
  state: string
  city: string
  station: string | null
  salary: string
  job_type: string
  published_at: string | null
  updated_at: string
  company: PublicJobPostingCompany
}

export interface PublicJobPostingDetailData {
  id: string
  reference_number: string
  title: string
  description: string
  state: string
  city: string
  station: string | null
  salary: string
  job_type: string
  benefits: string
  insurance: string
  prevent_smoke: string
  working_hours: string
  holiday: string
  contract_period: string
  requirements: string | null
  headcount: number | null
  education: string | null
  trial_period: string | null
  business_contents: string | null
  job_information: string | null
  image_urls: string[]
  published_at: string | null
  updated_at: string
  company: PublicJobPostingCompany
}

export interface PublicJobPostingListResult {
  items: PublicJobPostingListItem[]
  totalCount: number
}

interface GetPublicJobPostingListParams {
  page: number
  limit: number
}

export async function getPublicJobPostingList({
  page,
  limit,
}: GetPublicJobPostingListParams): Promise<PublicJobPostingListResult> {
  const supabase = createAdminClient()

  const { count } = await supabase
    .from('job_postings')
    .select('id, companies!inner(id)', { count: 'exact', head: true })
    .eq('status', 'published')
    .eq('companies.status', 'active')

  const totalCount = count ?? 0
  if (totalCount === 0) {
    return { items: [], totalCount: 0 }
  }

  const totalPages = Math.ceil(totalCount / limit)
  const clampedPage = Math.min(page, totalPages)
  const offset = (clampedPage - 1) * limit

  const { data, error } = await supabase
    .from('job_postings')
    .select(PUBLIC_JOB_POSTING_LIST_SELECT)
    .eq('status', 'published')
    .eq('companies.status', 'active')
    .order('published_at', { ascending: false })
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error || !data) {
    return { items: [], totalCount: 0 }
  }

  return {
    items: (data as unknown as PublicJobPostingListItem[]).map((item) => ({
      ...item,
      company: item.company,
    })),
    totalCount,
  }
}

export async function fetchPublicJobPosting(id: string): Promise<PublicJobPostingDetailData | null> {
  if (!isValidPrefixedId(id, 'jpst')) return null

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('job_postings')
    .select(PUBLIC_JOB_POSTING_DETAIL_SELECT)
    .eq('id', id)
    .eq('status', 'published')
    .eq('companies.status', 'active')
    .single()

  if (error || !data) return null
  return {
    ...(data as unknown as PublicJobPostingDetailData),
    image_urls: ((data as { image_urls?: string[] | null }).image_urls ?? []),
  }
}

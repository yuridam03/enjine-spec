import { createAdminClient } from '@/lib/supabase/admin'
import { isValidPrefixedId } from '@/lib/id'
import { normalizeProjectAttachments } from '@/lib/projects/attachments'
import type { ProjectAttachment } from '@/lib/projects/attachments'

export const PUBLIC_PROJECT_SELECT =
  'id, title, description, required_job_categories, required_headcount, location, start_date, end_date, recruitment_deadline, building_type, construction_scope_new_or_renovation, construction_scope_private_or_public, payment_schedule, compensation, attachments, required_qualifications, required_experience_years, status, created_at, company:companies!inner(id, name, address, strengths, specialties, logo_url, photo_urls, average_rating, identity_verification_status, anti_social_check_status, anti_social_check_expires_at, referral_badge, business_category_large_codes, business_category_small_codes, website_url, service_area_prefectures)'

export interface PublicProjectCompany {
  id: string
  name: string
  address: string
  strengths: string | null
  specialties: string | null
  logo_url: string | null
  photo_urls: string[] | null
  average_rating: number
  identity_verification_status: string
  anti_social_check_status: string
  anti_social_check_expires_at: string | null
  referral_badge: string | null
  business_category_large_codes: string[]
  business_category_small_codes: string[]
  website_url: string | null
  service_area_prefectures: string[] | null
}

export interface PublicProjectData {
  id: string
  title: string
  description: string
  required_job_categories: string[]
  required_headcount: number
  location: string
  start_date: string
  end_date: string
  recruitment_deadline: string | null
  building_type: string | null
  construction_scope_new_or_renovation: string | null
  construction_scope_private_or_public: string | null
  payment_schedule: string | null
  compensation: string
  attachments: ProjectAttachment[]
  required_qualifications: string[]
  required_experience_years: number | null
  status: string
  created_at: string
  company: PublicProjectCompany
}

/**
 * Fetch a project's public data. Returns null if the ID is invalid,
 * the project doesn't exist, isn't published, listing is paused, or company isn't active.
 */
export async function fetchPublicProject(id: string): Promise<PublicProjectData | null> {
  if (!isValidPrefixedId(id, 'prj')) return null

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('projects')
    .select(PUBLIC_PROJECT_SELECT)
    .eq('id', id)
    .eq('status', 'published')
    .eq('listing_paused', false)
    .eq('companies.status', 'active')
    .single()

  if (error || !data) return null

  const project = data as Omit<PublicProjectData, 'attachments' | 'company'> & {
    attachments: unknown
    company: Omit<PublicProjectCompany, 'business_category_large_codes' | 'business_category_small_codes'> & {
      business_category_large_codes?: string[] | null
      business_category_small_codes?: string[] | null
    }
  }

  const co = project.company

  return {
    ...project,
    attachments: normalizeProjectAttachments(project.attachments),
    company: {
      ...co,
      photo_urls: co.photo_urls ?? [],
      business_category_large_codes: co.business_category_large_codes ?? [],
      business_category_small_codes: co.business_category_small_codes ?? [],
      website_url: co.website_url ?? null,
      service_area_prefectures: co.service_area_prefectures ?? [],
    },
  }
}

import type { JobPostingStatus, CompanyStatus } from '@/types/domain'

// --- List item types ---

export interface AdminJobPostingListRow {
  id: string
  title: string
  company_id: string
  reference_number: string
  state: string
  city: string
  salary: string
  job_type: string
  status: string
  rejection_reason: string | null
  published_at: string | null
  created_at: string
  updated_at: string
  companies: { name: string }
}

export interface AdminJobPostingListItem {
  id: string
  title: string
  companyId: string
  companyName: string
  referenceNumber: string
  state: string
  city: string
  salary: string
  jobType: string
  status: JobPostingStatus
  rejectionReason: string | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export function adminJobPostingListItemToResponse(row: AdminJobPostingListRow): AdminJobPostingListItem {
  return {
    id: row.id,
    title: row.title,
    companyId: row.company_id,
    companyName: row.companies.name,
    referenceNumber: row.reference_number,
    state: row.state,
    city: row.city,
    salary: row.salary,
    jobType: row.job_type,
    status: row.status as JobPostingStatus,
    rejectionReason: row.rejection_reason,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// --- Detail types ---

export interface AdminJobPostingDetailRow {
  id: string
  company_id: string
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
  image_urls: string[] | null
  is_featured: boolean | null
  recommended_points: string[] | null
  status: string
  rejection_reason: string | null
  published_at: string | null
  expires_at: string | null
  created_at: string
  updated_at: string
}

export interface AdminJobPostingCompanyRow {
  id: string
  name: string
  address: string
  status: string
  strengths: string | null
  specialties: string | null
  business_category_large_codes: string[] | null
  business_category_small_codes: string[] | null
}

export interface AdminJobPostingDetail {
  id: string
  companyId: string
  referenceNumber: string
  title: string
  description: string
  state: string
  city: string
  station: string | null
  salary: string
  jobType: string
  benefits: string
  insurance: string
  preventSmoke: string
  workingHours: string
  holiday: string
  contractPeriod: string
  requirements: string | null
  headcount: number | null
  education: string | null
  trialPeriod: string | null
  businessContents: string | null
  jobInformation: string | null
  imageUrls: string[]
  isFeatured: boolean
  recommendedPoints: string[]
  status: JobPostingStatus
  rejectionReason: string | null
  publishedAt: string | null
  expiresAt: string | null
  createdAt: string
  updatedAt: string
  company: {
    id: string
    name: string
    address: string
    status: CompanyStatus
    strengths: string | null
    specialties: string | null
    businessCategoryLargeCodes: string[]
    businessCategorySmallCodes: string[]
  }
}

export function adminJobPostingDetailToResponse(
  row: AdminJobPostingDetailRow,
  company: AdminJobPostingCompanyRow
): AdminJobPostingDetail {
  return {
    id: row.id,
    companyId: row.company_id,
    referenceNumber: row.reference_number,
    title: row.title,
    description: row.description,
    state: row.state,
    city: row.city,
    station: row.station,
    salary: row.salary,
    jobType: row.job_type,
    benefits: row.benefits,
    insurance: row.insurance,
    preventSmoke: row.prevent_smoke,
    workingHours: row.working_hours,
    holiday: row.holiday,
    contractPeriod: row.contract_period,
    requirements: row.requirements,
    headcount: row.headcount,
    education: row.education,
    trialPeriod: row.trial_period,
    businessContents: row.business_contents,
    jobInformation: row.job_information,
    imageUrls: row.image_urls ?? [],
    isFeatured: row.is_featured ?? false,
    recommendedPoints: row.recommended_points ?? [],
    status: row.status as JobPostingStatus,
    rejectionReason: row.rejection_reason,
    publishedAt: row.published_at,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    company: {
      id: company.id,
      name: company.name,
      address: company.address,
      status: company.status as CompanyStatus,
      strengths: company.strengths,
      specialties: company.specialties,
      businessCategoryLargeCodes: company.business_category_large_codes ?? [],
      businessCategorySmallCodes: company.business_category_small_codes ?? [],
    },
  }
}

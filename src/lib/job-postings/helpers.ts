import { resolveStructuredSalaryValue } from './salary'

export interface JobPostingRow {
  id: string
  company_id: string
  reference_number: string
  title: string
  description: string
  state: string
  city: string
  station: string | null
  salary: string
  salary_type: string | null
  salary_min_amount: number | null
  salary_max_amount: number | null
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
  status: string
  rejection_reason: string | null
  published_at: string | null
  expires_at: string | null
  created_at: string
  updated_at: string
}

export interface JobPostingResponse {
  id: string
  companyId: string
  referenceNumber: string
  title: string
  description: string
  state: string
  city: string
  station: string | null
  salary: string
  salaryType: string | null
  salaryMinAmount: number | null
  salaryMaxAmount: number | null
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
  status: string
  rejectionReason: string | null
  publishedAt: string | null
  expiresAt: string | null
  createdAt: string
  updatedAt: string
  companyBusinessCategoryLargeCodes?: string[]
  companyBusinessCategorySmallCodes?: string[]
}

interface JobPostingCompanyBusinessCategoryOptions {
  companyBusinessCategoryLargeCodes?: string[] | null
  companyBusinessCategorySmallCodes?: string[] | null
}

export function jobPostingRowToResponse(
  row: JobPostingRow,
  options: JobPostingCompanyBusinessCategoryOptions = {},
): JobPostingResponse {
  const structuredSalary = resolveStructuredSalaryValue({
    salary: row.salary,
    salaryType: row.salary_type,
    salaryMinAmount: row.salary_min_amount,
    salaryMaxAmount: row.salary_max_amount,
  })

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
    salaryType: structuredSalary?.salaryType ?? row.salary_type,
    salaryMinAmount: structuredSalary?.salaryMinAmount ?? row.salary_min_amount,
    salaryMaxAmount: structuredSalary?.salaryMaxAmount ?? row.salary_max_amount,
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
    status: row.status,
    rejectionReason: row.rejection_reason,
    publishedAt: row.published_at,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    companyBusinessCategoryLargeCodes: options.companyBusinessCategoryLargeCodes ?? [],
    companyBusinessCategorySmallCodes: options.companyBusinessCategorySmallCodes ?? [],
  }
}

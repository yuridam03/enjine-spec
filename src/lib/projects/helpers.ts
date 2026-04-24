import { normalizeProjectAttachments, type ProjectAttachment } from './attachments'

export interface ProjectResponse {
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
  recruitmentDeadline: string | null
  buildingType: string | null
  constructionScopeNewOrRenovation: string | null
  constructionScopePrivateOrPublic: string | null
  paymentSchedule: string | null
  listingPaused: boolean
  compensation: string
  attachments: ProjectAttachment[]
  requiredQualifications: string[]
  requiredExperienceYears: number | null
  status: string
  rejectionReason: string | null
  createdAt: string
  updatedAt: string
}

export interface ProjectRow {
  id: string
  company_id: string
  created_by_user_id: string
  title: string
  description: string
  required_job_categories: string[] | null
  required_headcount: number
  location: string
  start_date: string
  end_date: string
  recruitment_deadline?: string | null
  building_type?: string | null
  construction_scope_new_or_renovation?: string | null
  construction_scope_private_or_public?: string | null
  payment_schedule?: string | null
  listing_paused?: boolean
  compensation: string
  attachments: ProjectAttachment[] | null
  required_qualifications: string[] | null
  required_experience_years: number | null
  status: string
  rejection_reason: string | null
  created_at: string
  updated_at: string
}

export function projectRowToResponse(row: ProjectRow): ProjectResponse {
  return {
    id: row.id,
    companyId: row.company_id,
    createdByUserId: row.created_by_user_id,
    title: row.title,
    description: row.description,
    requiredJobCategories: row.required_job_categories ?? [],
    requiredHeadcount: row.required_headcount,
    location: row.location,
    startDate: row.start_date,
    endDate: row.end_date,
    recruitmentDeadline: row.recruitment_deadline ?? null,
    buildingType: row.building_type ?? null,
    constructionScopeNewOrRenovation: row.construction_scope_new_or_renovation ?? null,
    constructionScopePrivateOrPublic: row.construction_scope_private_or_public ?? null,
    paymentSchedule: row.payment_schedule ?? null,
    listingPaused: row.listing_paused ?? false,
    compensation: row.compensation,
    attachments: normalizeProjectAttachments(row.attachments),
    requiredQualifications: row.required_qualifications ?? [],
    requiredExperienceYears: row.required_experience_years,
    status: row.status,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

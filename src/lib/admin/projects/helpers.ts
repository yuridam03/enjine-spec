import type { ProjectStatus, CompanyStatus } from '@/types/domain'
import {
  normalizeProjectAttachments,
  type ProjectAttachment,
} from '@/lib/projects/attachments'

// --- List item types ---

export interface AdminProjectListRow {
  id: string
  title: string
  company_id: string
  created_by_user_id: string
  location: string
  start_date: string
  end_date: string
  status: string
  rejection_reason: string | null
  created_at: string
  updated_at: string
  companies: { name: string }
}

export interface AdminProjectListItem {
  id: string
  title: string
  companyId: string
  companyName: string
  createdByUserId: string
  location: string
  startDate: string
  endDate: string
  status: ProjectStatus
  rejectionReason: string | null
  createdAt: string
  updatedAt: string
}

export function adminProjectListItemToResponse(row: AdminProjectListRow): AdminProjectListItem {
  return {
    id: row.id,
    title: row.title,
    companyId: row.company_id,
    companyName: row.companies.name,
    createdByUserId: row.created_by_user_id,
    location: row.location,
    startDate: row.start_date,
    endDate: row.end_date,
    status: row.status as ProjectStatus,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// --- Detail types ---

export interface AdminProjectDetailRow {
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
  compensation: string
  required_qualifications: string[] | null
  required_experience_years: number | null
  status: string
  rejection_reason: string | null
  attachments: unknown
  created_at: string
  updated_at: string
}

export interface AdminProjectCompanyRow {
  id: string
  name: string
  address: string
  status: string
  strengths: string | null
  specialties: string | null
}

export interface AdminProjectDetail {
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
  requiredQualifications: string[]
  requiredExperienceYears: number | null
  status: ProjectStatus
  rejectionReason: string | null
  attachments: ProjectAttachment[]
  createdAt: string
  updatedAt: string
  company: {
    id: string
    name: string
    address: string
    status: CompanyStatus
    strengths: string | null
    specialties: string | null
  }
}

export function adminProjectDetailToResponse(
  row: AdminProjectDetailRow,
  company: AdminProjectCompanyRow
): AdminProjectDetail {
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
    compensation: row.compensation,
    requiredQualifications: row.required_qualifications ?? [],
    requiredExperienceYears: row.required_experience_years,
    status: row.status as ProjectStatus,
    rejectionReason: row.rejection_reason,
    attachments: normalizeProjectAttachments(row.attachments),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    company: {
      id: company.id,
      name: company.name,
      address: company.address,
      status: company.status as CompanyStatus,
      strengths: company.strengths,
      specialties: company.specialties,
    },
  }
}

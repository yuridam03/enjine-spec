import type { ProjectRow } from './helpers'
import type { UpdateProjectInput } from './validation'
import { validateCreateProjectInput } from './validation'

export type ProjectEditResult = 'noop' | 'saved' | 'resubmitted'

export const PROJECT_EDIT_ERROR_CODES = {
  validationFailed: 'VALIDATION_FAILED',
  publishedAssetEditUnsupported: 'PUBLISHED_ASSET_EDIT_UNSUPPORTED',
  statusChanged: 'STATUS_CHANGED',
} as const

const SENTINEL_DATE = '1970-01-01'

function normalizeString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
}

function areStringArraysEqual(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index])
}

export function buildProjectUpdateData(validated: UpdateProjectInput): Record<string, unknown> {
  const updateData: Record<string, unknown> = {}

  if (validated.title !== undefined) updateData.title = validated.title
  if (validated.description !== undefined) updateData.description = validated.description
  if (validated.requiredJobCategories !== undefined) {
    updateData.required_job_categories = validated.requiredJobCategories
  }
  if (validated.requiredHeadcount !== undefined) {
    updateData.required_headcount = validated.requiredHeadcount
  }
  if (validated.location !== undefined) updateData.location = validated.location
  if (validated.startDate !== undefined) updateData.start_date = validated.startDate
  if (validated.endDate !== undefined) updateData.end_date = validated.endDate
  if (validated.recruitmentDeadline !== undefined) {
    updateData.recruitment_deadline = validated.recruitmentDeadline
  }
  if (validated.buildingType !== undefined) {
    updateData.building_type = validated.buildingType
  }
  if (validated.constructionScopeNewOrRenovation !== undefined) {
    updateData.construction_scope_new_or_renovation =
      validated.constructionScopeNewOrRenovation
  }
  if (validated.constructionScopePrivateOrPublic !== undefined) {
    updateData.construction_scope_private_or_public =
      validated.constructionScopePrivateOrPublic
  }
  if (validated.paymentSchedule !== undefined) {
    updateData.payment_schedule = validated.paymentSchedule
  }
  if (validated.compensation !== undefined) updateData.compensation = validated.compensation
  if (validated.requiredQualifications !== undefined) {
    updateData.required_qualifications = validated.requiredQualifications
  }
  if (validated.requiredExperienceYears !== undefined) {
    updateData.required_experience_years = validated.requiredExperienceYears
  }

  return updateData
}

export function hasProjectContentDiff(
  existing: ProjectRow,
  updateData: Record<string, unknown>,
): boolean {
  if ('title' in updateData && normalizeString(updateData.title) !== normalizeString(existing.title)) {
    return true
  }
  if (
    'description' in updateData &&
    normalizeString(updateData.description) !== normalizeString(existing.description)
  ) {
    return true
  }
  if (
    'required_job_categories' in updateData &&
    !areStringArraysEqual(
      normalizeStringArray(updateData.required_job_categories),
      normalizeStringArray(existing.required_job_categories),
    )
  ) {
    return true
  }
  if (
    'required_headcount' in updateData &&
    (updateData.required_headcount as number | null) !== existing.required_headcount
  ) {
    return true
  }
  if (
    'location' in updateData &&
    normalizeString(updateData.location) !== normalizeString(existing.location)
  ) {
    return true
  }
  if ('start_date' in updateData && updateData.start_date !== existing.start_date) {
    return true
  }
  if ('end_date' in updateData && updateData.end_date !== existing.end_date) {
    return true
  }
  if (
    'recruitment_deadline' in updateData &&
    (updateData.recruitment_deadline as string | null) !==
      (existing.recruitment_deadline ?? null)
  ) {
    return true
  }
  if (
    'building_type' in updateData &&
    normalizeString(updateData.building_type) !== normalizeString(existing.building_type ?? '')
  ) {
    return true
  }
  if (
    'compensation' in updateData &&
    normalizeString(updateData.compensation) !== normalizeString(existing.compensation)
  ) {
    return true
  }
  if (
    'required_qualifications' in updateData &&
    !areStringArraysEqual(
      normalizeStringArray(updateData.required_qualifications),
      normalizeStringArray(existing.required_qualifications),
    )
  ) {
    return true
  }
  if (
    'required_experience_years' in updateData &&
    (updateData.required_experience_years as number | null) !== existing.required_experience_years
  ) {
    return true
  }
  if (
    'construction_scope_new_or_renovation' in updateData &&
    normalizeString(updateData.construction_scope_new_or_renovation) !==
      normalizeString(existing.construction_scope_new_or_renovation ?? '')
  ) {
    return true
  }
  if (
    'construction_scope_private_or_public' in updateData &&
    normalizeString(updateData.construction_scope_private_or_public) !==
      normalizeString(existing.construction_scope_private_or_public ?? '')
  ) {
    return true
  }
  if (
    'payment_schedule' in updateData &&
    normalizeString(updateData.payment_schedule) !== normalizeString(existing.payment_schedule ?? '')
  ) {
    return true
  }

  return false
}

export function getMergedProjectForReview(
  existing: ProjectRow,
  updateData: Record<string, unknown>,
): Record<string, unknown> {
  return {
    ...existing,
    title: ('title' in updateData ? updateData.title : existing.title) ?? '',
    description:
      ('description' in updateData ? updateData.description : existing.description) ?? '',
    required_headcount:
      ('required_headcount' in updateData
        ? updateData.required_headcount
        : existing.required_headcount) ?? null,
    location: ('location' in updateData ? updateData.location : existing.location) ?? '',
    start_date: ('start_date' in updateData ? updateData.start_date : existing.start_date) ?? '',
    end_date: ('end_date' in updateData ? updateData.end_date : existing.end_date) ?? '',
    recruitment_deadline:
      'recruitment_deadline' in updateData
        ? updateData.recruitment_deadline
        : (existing.recruitment_deadline ?? null),
    building_type:
      'building_type' in updateData ? updateData.building_type : (existing.building_type ?? null),
    compensation:
      ('compensation' in updateData ? updateData.compensation : existing.compensation) ?? '',
    required_job_categories:
      ('required_job_categories' in updateData
        ? updateData.required_job_categories
        : existing.required_job_categories) ?? [],
    required_qualifications:
      ('required_qualifications' in updateData
        ? updateData.required_qualifications
        : existing.required_qualifications) ?? [],
    required_experience_years:
      ('required_experience_years' in updateData
        ? updateData.required_experience_years
        : existing.required_experience_years) ?? null,
    construction_scope_new_or_renovation:
      'construction_scope_new_or_renovation' in updateData
        ? updateData.construction_scope_new_or_renovation
        : (existing.construction_scope_new_or_renovation ?? null),
    construction_scope_private_or_public:
      'construction_scope_private_or_public' in updateData
        ? updateData.construction_scope_private_or_public
        : (existing.construction_scope_private_or_public ?? null),
    payment_schedule:
      'payment_schedule' in updateData
        ? updateData.payment_schedule
        : (existing.payment_schedule ?? null),
  }
}

export function validateProjectForReviewTransition(
  merged: Record<string, unknown>,
  companyStatus: string,
): string | null {
  if (companyStatus !== 'active') {
    return '本登録企業のみ案件を投稿できます'
  }

  if (merged.start_date === SENTINEL_DATE || merged.end_date === SENTINEL_DATE) {
    return '審査に提出するには全必須項目の入力が必要です: 作業期間が未設定です'
  }

  const payload = {
    title: merged.title,
    description: merged.description,
    requiredHeadcount: merged.required_headcount,
    location: merged.location,
    startDate: merged.start_date,
    endDate: merged.end_date,
    compensation: merged.compensation,
    requiredJobCategories: merged.required_job_categories ?? [],
    requiredQualifications: merged.required_qualifications ?? [],
    requiredExperienceYears: merged.required_experience_years ?? undefined,
    recruitmentDeadline: merged.recruitment_deadline ?? undefined,
    buildingType: merged.building_type ?? undefined,
    constructionScopeNewOrRenovation:
      merged.construction_scope_new_or_renovation ?? undefined,
    constructionScopePrivateOrPublic:
      merged.construction_scope_private_or_public ?? undefined,
    paymentSchedule: merged.payment_schedule ?? undefined,
  }

  const validated = validateCreateProjectInput(payload, false)
  if ('error' in validated) {
    return `審査に提出するには全必須項目の入力が必要です: ${validated.error}`
  }

  return null
}

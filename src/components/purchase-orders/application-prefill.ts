import type { ApprovedApplicationOption } from './types'

const SENTINEL_DATE = '1970-01-01'

function normalizeNullableText(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function normalizeDateValue(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0) {
    return null
  }

  return value.slice(0, 10)
}

export function normalizeApprovedApplicationOption(
  value: unknown,
): ApprovedApplicationOption | null {
  if (!value || typeof value !== 'object') {
    return null
  }

  const candidate = value as {
    id?: unknown
    project?: Record<string, unknown>
    applicantCompany?: Record<string, unknown>
  }

  if (
    typeof candidate.id !== 'string' ||
    !candidate.project ||
    typeof candidate.project.id !== 'string' ||
    typeof candidate.project.title !== 'string' ||
    !candidate.applicantCompany ||
    typeof candidate.applicantCompany.id !== 'string' ||
    typeof candidate.applicantCompany.name !== 'string'
  ) {
    return null
  }

  return {
    id: candidate.id,
    project: {
      id: candidate.project.id,
      title: candidate.project.title,
      description: normalizeNullableText(candidate.project.description),
      location: normalizeNullableText(candidate.project.location),
      startDate: normalizeDateValue(candidate.project.startDate),
      endDate: normalizeDateValue(candidate.project.endDate),
      compensation: normalizeNullableText(candidate.project.compensation),
    },
    applicantCompany: {
      id: candidate.applicantCompany.id,
      name: candidate.applicantCompany.name,
    },
  }
}

export function normalizeApprovedApplicationOptions(
  value: unknown,
): ApprovedApplicationOption[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .map((entry) => normalizeApprovedApplicationOption(entry))
    .filter((entry): entry is ApprovedApplicationOption => entry !== null)
}

export function resolveApprovedApplicationId(
  applications: ApprovedApplicationOption[],
  ...candidateIds: Array<string | null | undefined>
): string {
  for (const candidateId of candidateIds) {
    if (!candidateId) {
      continue
    }

    if (applications.some((application) => application.id === candidateId)) {
      return candidateId
    }
  }

  return applications[0]?.id ?? ''
}

function normalizePrefillDate(value: string | null | undefined): string {
  if (!value || value === SENTINEL_DATE) {
    return ''
  }

  return value
}

export interface ApplicationPrefillValues {
  title: string
  description: string
  workLocation: string
  workPeriodStart: string
  workPeriodEnd: string
}

export function buildApplicationPrefill(
  application: ApprovedApplicationOption | undefined,
): ApplicationPrefillValues {
  return {
    title: application?.project.title ?? '',
    description: application?.project.description ?? '',
    workLocation: application?.project.location ?? '',
    workPeriodStart: normalizePrefillDate(application?.project.startDate),
    workPeriodEnd: normalizePrefillDate(application?.project.endDate),
  }
}

import type { JobPostingRow } from './helpers'
import { createNotificationsForAdmins } from './notifications'
import {
  formatStructuredSalaryDisplay,
  resolveStructuredSalaryValue,
  validateStructuredSalaryInput,
} from './salary'
import type { UpdateJobPostingInput } from './validation'
import { validateSubmitJobPosting } from './validation'

export type JobPostingEditResult = 'noop' | 'saved' | 'resubmitted'

export const JOB_POSTING_EDIT_ERROR_CODES = {
  validationFailed: 'VALIDATION_FAILED',
  publishedAssetEditUnsupported: 'PUBLISHED_ASSET_EDIT_UNSUPPORTED',
  statusChanged: 'STATUS_CHANGED',
} as const

function normalizeString(value: unknown): string | null {
  if (value == null) return null
  return typeof value === 'string' ? value.trim() : null
}

export function buildJobPostingUpdateData(
  existing: JobPostingRow,
  validated: UpdateJobPostingInput,
): {
  updateData: Record<string, unknown>
  userVisibleChanged: boolean
} {
  const updateData: Record<string, unknown> = {}
  let userVisibleChanged = false

  const applyIfChanged = <T,>(key: string, nextValue: T, currentValue: T) => {
    updateData[key] = nextValue
    if (nextValue !== currentValue) {
      userVisibleChanged = true
    }
  }

  if (validated.title !== undefined) applyIfChanged('title', validated.title, existing.title)
  if (validated.description !== undefined) {
    applyIfChanged('description', validated.description, existing.description)
  }
  if (validated.state !== undefined) applyIfChanged('state', validated.state, existing.state)
  if (validated.city !== undefined) applyIfChanged('city', validated.city, existing.city)
  if (validated.station !== undefined) {
    applyIfChanged('station', validated.station, existing.station)
  }
  if (validated.jobType !== undefined) applyIfChanged('job_type', validated.jobType, existing.job_type)
  if (validated.benefits !== undefined) {
    applyIfChanged('benefits', validated.benefits, existing.benefits)
  }
  if (validated.insurance !== undefined) {
    applyIfChanged('insurance', validated.insurance, existing.insurance)
  }
  if (validated.preventSmoke !== undefined) {
    applyIfChanged('prevent_smoke', validated.preventSmoke, existing.prevent_smoke)
  }
  if (validated.workingHours !== undefined) {
    applyIfChanged('working_hours', validated.workingHours, existing.working_hours)
  }
  if (validated.holiday !== undefined) {
    applyIfChanged('holiday', validated.holiday, existing.holiday)
  }
  if (validated.contractPeriod !== undefined) {
    applyIfChanged('contract_period', validated.contractPeriod, existing.contract_period)
  }
  if (validated.requirements !== undefined) {
    applyIfChanged('requirements', validated.requirements, existing.requirements)
  }
  if (validated.headcount !== undefined) {
    applyIfChanged('headcount', validated.headcount, existing.headcount)
  }
  if (validated.education !== undefined) {
    applyIfChanged('education', validated.education, existing.education)
  }
  if (validated.trialPeriod !== undefined) {
    applyIfChanged('trial_period', validated.trialPeriod, existing.trial_period)
  }
  if (validated.businessContents !== undefined) {
    applyIfChanged('business_contents', validated.businessContents, existing.business_contents)
  }
  if (validated.jobInformation !== undefined) {
    applyIfChanged('job_information', validated.jobInformation, existing.job_information)
  }
  if (validated.imageUrls !== undefined) {
    updateData.image_urls = validated.imageUrls
    if (JSON.stringify(validated.imageUrls) !== JSON.stringify(existing.image_urls ?? [])) {
      userVisibleChanged = true
    }
  }

  const existingStructuredSalary = resolveStructuredSalaryValue({
    salary: existing.salary,
    salaryType: existing.salary_type,
    salaryMinAmount: existing.salary_min_amount,
    salaryMaxAmount: existing.salary_max_amount,
  })

  const isSalaryUpdate =
    validated.salaryType !== undefined ||
    validated.salaryMinAmount !== undefined ||
    validated.salaryMaxAmount !== undefined

  if (isSalaryUpdate) {
    const effectiveSalary = validateStructuredSalaryInput(
      {
        salaryType: validated.salaryType ?? existingStructuredSalary?.salaryType,
        salaryMinAmount:
          validated.salaryMinAmount !== undefined
            ? validated.salaryMinAmount
            : existingStructuredSalary?.salaryMinAmount,
        salaryMaxAmount:
          validated.salaryMaxAmount !== undefined
            ? validated.salaryMaxAmount
            : existingStructuredSalary?.salaryMaxAmount,
      },
      true,
    )

    if ('error' in effectiveSalary) {
      throw new Error(effectiveSalary.error)
    }

    updateData.salary_type = effectiveSalary.salaryType
    updateData.salary_min_amount = effectiveSalary.salaryMinAmount
    updateData.salary_max_amount = effectiveSalary.salaryMaxAmount
    updateData.salary = formatStructuredSalaryDisplay(effectiveSalary)

    if (
      effectiveSalary.salaryType !== existingStructuredSalary?.salaryType ||
      effectiveSalary.salaryMinAmount !== existingStructuredSalary?.salaryMinAmount ||
      effectiveSalary.salaryMaxAmount !== existingStructuredSalary?.salaryMaxAmount
    ) {
      userVisibleChanged = true
    }
  } else if (existing.salary_type == null && existingStructuredSalary) {
    updateData.salary_type = existingStructuredSalary.salaryType
    updateData.salary_min_amount = existingStructuredSalary.salaryMinAmount
    updateData.salary_max_amount = existingStructuredSalary.salaryMaxAmount
  }

  return { updateData, userVisibleChanged }
}

export function getMergedJobPostingForReview(
  existing: JobPostingRow,
  updateData: Record<string, unknown>,
): Record<string, unknown> {
  return {
    ...existing,
    title: ('title' in updateData ? updateData.title : existing.title) ?? '',
    description: ('description' in updateData ? updateData.description : existing.description) ?? '',
    state: ('state' in updateData ? updateData.state : existing.state) ?? '',
    city: ('city' in updateData ? updateData.city : existing.city) ?? '',
    station: ('station' in updateData ? updateData.station : existing.station) ?? null,
    salary: ('salary' in updateData ? updateData.salary : existing.salary) ?? '',
    salary_type: ('salary_type' in updateData ? updateData.salary_type : existing.salary_type) ?? null,
    salary_min_amount:
      ('salary_min_amount' in updateData
        ? updateData.salary_min_amount
        : existing.salary_min_amount) ?? null,
    salary_max_amount:
      ('salary_max_amount' in updateData
        ? updateData.salary_max_amount
        : existing.salary_max_amount) ?? null,
    job_type: ('job_type' in updateData ? updateData.job_type : existing.job_type) ?? '',
    benefits: ('benefits' in updateData ? updateData.benefits : existing.benefits) ?? '',
    insurance: ('insurance' in updateData ? updateData.insurance : existing.insurance) ?? '',
    prevent_smoke:
      ('prevent_smoke' in updateData ? updateData.prevent_smoke : existing.prevent_smoke) ?? '',
    working_hours:
      ('working_hours' in updateData ? updateData.working_hours : existing.working_hours) ?? '',
    holiday: ('holiday' in updateData ? updateData.holiday : existing.holiday) ?? '',
    contract_period:
      ('contract_period' in updateData ? updateData.contract_period : existing.contract_period) ?? '',
    requirements:
      ('requirements' in updateData ? updateData.requirements : existing.requirements) ?? null,
    headcount: ('headcount' in updateData ? updateData.headcount : existing.headcount) ?? null,
    education: ('education' in updateData ? updateData.education : existing.education) ?? null,
    trial_period:
      ('trial_period' in updateData ? updateData.trial_period : existing.trial_period) ?? null,
    business_contents:
      ('business_contents' in updateData
        ? updateData.business_contents
        : existing.business_contents) ?? null,
    job_information:
      ('job_information' in updateData ? updateData.job_information : existing.job_information) ?? null,
    image_urls: ('image_urls' in updateData ? updateData.image_urls : existing.image_urls) ?? [],
  }
}

export function validateJobPostingForReviewTransition(
  merged: Record<string, unknown>,
  companyStatus: string,
): string | null {
  if (companyStatus !== 'active') {
    return '本登録企業のみ求人を提出できます'
  }

  return validateSubmitJobPosting(merged)
}

export function hasJobPostingAssetPayload(updateData: Record<string, unknown>): boolean {
  return 'image_urls' in updateData
}

export async function notifyAdminsOfJobPostingSubmission(title: string, id: string): Promise<void> {
  await createNotificationsForAdmins({
    type: 'job_posting_submitted',
    title: '求人掲載依頼が提出されました',
    body: `「${title}」の審査をお願いします`,
    referenceId: id,
  })
}

export function isJobPostingNullableFieldCleared(
  initialValue: string | null | number | null | undefined,
  currentValue: string,
): boolean {
  return initialValue != null && normalizeString(initialValue) !== null && currentValue.trim() === ''
}

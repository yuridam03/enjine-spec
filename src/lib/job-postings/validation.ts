import { JOB_TYPES, MAX_IMAGES, MAX_TITLE_LENGTH, MAX_DESCRIPTION_LENGTH, MAX_TEXT_LENGTH } from './constants'
import type { JobType } from './constants'
import {
  resolveStructuredSalaryValue,
  validateStructuredSalaryInput,
  type JobSalaryType,
} from './salary'

export interface CreateJobPostingInput {
  title: string
  description?: string
  state?: string
  city?: string
  station?: string
  salaryType?: JobSalaryType
  salaryMinAmount?: number | null
  salaryMaxAmount?: number | null
  jobType?: JobType
  benefits?: string
  insurance?: string
  preventSmoke?: string
  workingHours?: string
  holiday?: string
  contractPeriod?: string
  requirements?: string
  headcount?: number
  education?: string
  trialPeriod?: string
  businessContents?: string
  jobInformation?: string
  imageUrls?: string[]
}

export interface UpdateJobPostingInput {
  title?: string
  description?: string
  state?: string
  city?: string
  station?: string | null
  salaryType?: JobSalaryType
  salaryMinAmount?: number | null
  salaryMaxAmount?: number | null
  jobType?: JobType
  benefits?: string
  insurance?: string
  preventSmoke?: string
  workingHours?: string
  holiday?: string
  contractPeriod?: string
  requirements?: string | null
  headcount?: number | null
  education?: string | null
  trialPeriod?: string | null
  businessContents?: string | null
  jobInformation?: string | null
  imageUrls?: string[]
}

function validateString(
  value: unknown,
  fieldName: string,
  minLen: number,
  maxLen: number
): string | { error: string } {
  if (typeof value !== 'string') {
    return { error: `${fieldName} must be a string` }
  }
  const trimmed = value.trim()
  if (trimmed.length < minLen) {
    return { error: `${fieldName} is required` }
  }
  if (trimmed.length > maxLen) {
    return { error: `${fieldName} must be ${maxLen} characters or less` }
  }
  return trimmed
}

function validateJobType(value: unknown): JobType | { error: string } {
  if (typeof value !== 'string' || !(JOB_TYPES as readonly string[]).includes(value)) {
    return { error: `jobType must be one of: ${JOB_TYPES.join(', ')}` }
  }
  return value as JobType
}

function validateImageUrls(value: unknown): string[] | { error: string } {
  if (!Array.isArray(value)) {
    return { error: 'imageUrls must be an array of strings' }
  }
  if (value.length > MAX_IMAGES) {
    return { error: `imageUrls must have ${MAX_IMAGES} or fewer elements` }
  }
  for (const item of value) {
    if (typeof item !== 'string') {
      return { error: 'imageUrls must be an array of strings' }
    }
  }
  return value as string[]
}

/**
 * Validate job posting creation input.
 * @param isDraft - When true, only title is required. Other fields validated if provided.
 */
export function validateCreateJobPostingInput(
  body: unknown,
  isDraft: boolean = false
): CreateJobPostingInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const b = body as Record<string, unknown>

  // Title is always required
  const title = validateString(b.title, 'title', 1, MAX_TITLE_LENGTH)
  if (typeof title === 'object') return title

  if (isDraft) {
    return validateDraftFields(b, title)
  }

  return validateFullFields(b, title)
}

function validateDraftFields(
  b: Record<string, unknown>,
  title: string
): CreateJobPostingInput | { error: string } {
  const result: CreateJobPostingInput = { title }

  // Optional string fields: validate only if non-empty string provided
  const optionalStringFields: Array<{ key: string; field: keyof CreateJobPostingInput; maxLen: number }> = [
    { key: 'description', field: 'description', maxLen: MAX_DESCRIPTION_LENGTH },
    { key: 'state', field: 'state', maxLen: MAX_TEXT_LENGTH },
    { key: 'city', field: 'city', maxLen: MAX_TEXT_LENGTH },
    { key: 'station', field: 'station', maxLen: MAX_TEXT_LENGTH },
    { key: 'benefits', field: 'benefits', maxLen: MAX_TEXT_LENGTH },
    { key: 'insurance', field: 'insurance', maxLen: MAX_TEXT_LENGTH },
    { key: 'preventSmoke', field: 'preventSmoke', maxLen: MAX_TEXT_LENGTH },
    { key: 'workingHours', field: 'workingHours', maxLen: MAX_TEXT_LENGTH },
    { key: 'holiday', field: 'holiday', maxLen: MAX_TEXT_LENGTH },
    { key: 'contractPeriod', field: 'contractPeriod', maxLen: MAX_TEXT_LENGTH },
    { key: 'requirements', field: 'requirements', maxLen: MAX_TEXT_LENGTH },
    { key: 'education', field: 'education', maxLen: MAX_TEXT_LENGTH },
    { key: 'trialPeriod', field: 'trialPeriod', maxLen: MAX_TEXT_LENGTH },
    { key: 'businessContents', field: 'businessContents', maxLen: MAX_TEXT_LENGTH },
    { key: 'jobInformation', field: 'jobInformation', maxLen: MAX_TEXT_LENGTH },
  ]

  for (const { key, field, maxLen } of optionalStringFields) {
    if (b[key] !== undefined) {
      if (typeof b[key] !== 'string') {
        return { error: `${key} must be a string` }
      }
      if ((b[key] as string).trim().length > 0) {
        const v = validateString(b[key], key, 1, maxLen)
        if (typeof v === 'object') return v
        ;(result as unknown as Record<string, unknown>)[field] = v
      }
    }
  }

  // Optional: jobType
  if (b.jobType !== undefined) {
    const v = validateJobType(b.jobType)
    if (typeof v === 'object') return v
    result.jobType = v
  }

  if (
    b.salaryType !== undefined ||
    b.salaryMinAmount !== undefined ||
    b.salaryMaxAmount !== undefined
  ) {
    const salary = validateStructuredSalaryInput(
      {
        salaryType: b.salaryType,
        salaryMinAmount: b.salaryMinAmount,
        salaryMaxAmount: b.salaryMaxAmount,
      },
      false
    )
    if ('error' in salary) return salary
    result.salaryType = salary.salaryType
    result.salaryMinAmount = salary.salaryMinAmount
    result.salaryMaxAmount = salary.salaryMaxAmount
  }

  // Optional: headcount
  if (b.headcount !== undefined) {
    if (typeof b.headcount !== 'number' || !Number.isInteger(b.headcount) || b.headcount < 1) {
      return { error: 'headcount must be a positive integer' }
    }
    result.headcount = b.headcount
  }

  // Optional: imageUrls
  if (b.imageUrls !== undefined) {
    const v = validateImageUrls(b.imageUrls)
    if (!Array.isArray(v)) return v
    result.imageUrls = v
  }

  return result
}

function validateFullFields(
  b: Record<string, unknown>,
  title: string
): CreateJobPostingInput | { error: string } {
  const description = validateString(b.description, 'description', 1, MAX_DESCRIPTION_LENGTH)
  if (typeof description === 'object') return description

  const state = validateString(b.state, 'state', 1, MAX_TEXT_LENGTH)
  if (typeof state === 'object') return state

  const city = validateString(b.city, 'city', 1, MAX_TEXT_LENGTH)
  if (typeof city === 'object') return city

  const jobType = validateJobType(b.jobType)
  if (typeof jobType === 'object') return jobType

  const salary = validateStructuredSalaryInput(
    {
      salaryType: b.salaryType,
      salaryMinAmount: b.salaryMinAmount,
      salaryMaxAmount: b.salaryMaxAmount,
    },
    true
  )
  if ('error' in salary) return salary

  const benefits = validateString(b.benefits, 'benefits', 1, MAX_TEXT_LENGTH)
  if (typeof benefits === 'object') return benefits

  const insurance = validateString(b.insurance, 'insurance', 1, MAX_TEXT_LENGTH)
  if (typeof insurance === 'object') return insurance

  const preventSmoke = validateString(b.preventSmoke, 'preventSmoke', 1, MAX_TEXT_LENGTH)
  if (typeof preventSmoke === 'object') return preventSmoke

  const workingHours = validateString(b.workingHours, 'workingHours', 1, MAX_TEXT_LENGTH)
  if (typeof workingHours === 'object') return workingHours

  const holiday = validateString(b.holiday, 'holiday', 1, MAX_TEXT_LENGTH)
  if (typeof holiday === 'object') return holiday

  const contractPeriod = validateString(b.contractPeriod, 'contractPeriod', 1, MAX_TEXT_LENGTH)
  if (typeof contractPeriod === 'object') return contractPeriod

  const result: CreateJobPostingInput = {
    title,
    description,
    state,
    city,
    salaryType: salary.salaryType,
    salaryMinAmount: salary.salaryMinAmount,
    salaryMaxAmount: salary.salaryMaxAmount,
    jobType,
    benefits,
    insurance,
    preventSmoke,
    workingHours,
    holiday,
    contractPeriod,
  }

  // Optional fields
  const optionalFields: Array<{ key: string; field: keyof CreateJobPostingInput; maxLen: number }> = [
    { key: 'station', field: 'station', maxLen: MAX_TEXT_LENGTH },
    { key: 'requirements', field: 'requirements', maxLen: MAX_TEXT_LENGTH },
    { key: 'education', field: 'education', maxLen: MAX_TEXT_LENGTH },
    { key: 'trialPeriod', field: 'trialPeriod', maxLen: MAX_TEXT_LENGTH },
    { key: 'businessContents', field: 'businessContents', maxLen: MAX_TEXT_LENGTH },
    { key: 'jobInformation', field: 'jobInformation', maxLen: MAX_TEXT_LENGTH },
  ]

  for (const { key, field, maxLen } of optionalFields) {
    if (b[key] !== undefined) {
      if (typeof b[key] !== 'string') {
        return { error: `${key} must be a string` }
      }
      if ((b[key] as string).trim().length > 0) {
        const v = validateString(b[key], key, 1, maxLen)
        if (typeof v === 'object') return v
        ;(result as unknown as Record<string, unknown>)[field] = v
      }
    }
  }

  // Optional: headcount
  if (b.headcount !== undefined) {
    if (typeof b.headcount !== 'number' || !Number.isInteger(b.headcount) || b.headcount < 1) {
      return { error: 'headcount must be a positive integer' }
    }
    result.headcount = b.headcount
  }

  // Optional: imageUrls
  if (b.imageUrls !== undefined) {
    const v = validateImageUrls(b.imageUrls)
    if (!Array.isArray(v)) return v
    result.imageUrls = v
  }

  return result
}

export function validateUpdateJobPostingInput(
  body: unknown
): UpdateJobPostingInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const b = body as Record<string, unknown>
  const result: UpdateJobPostingInput = {}
  let hasField = false

  // String fields
  const stringFields: Array<{ key: string; field: keyof UpdateJobPostingInput; maxLen: number }> = [
    { key: 'title', field: 'title', maxLen: MAX_TITLE_LENGTH },
    { key: 'description', field: 'description', maxLen: MAX_DESCRIPTION_LENGTH },
    { key: 'state', field: 'state', maxLen: MAX_TEXT_LENGTH },
    { key: 'city', field: 'city', maxLen: MAX_TEXT_LENGTH },
    { key: 'benefits', field: 'benefits', maxLen: MAX_TEXT_LENGTH },
    { key: 'insurance', field: 'insurance', maxLen: MAX_TEXT_LENGTH },
    { key: 'preventSmoke', field: 'preventSmoke', maxLen: MAX_TEXT_LENGTH },
    { key: 'workingHours', field: 'workingHours', maxLen: MAX_TEXT_LENGTH },
    { key: 'holiday', field: 'holiday', maxLen: MAX_TEXT_LENGTH },
    { key: 'contractPeriod', field: 'contractPeriod', maxLen: MAX_TEXT_LENGTH },
  ]

  for (const { key, field, maxLen } of stringFields) {
    if (b[key] !== undefined) {
      const v = validateString(b[key], key, 1, maxLen)
      if (typeof v === 'object') return v
      ;(result as Record<string, unknown>)[field] = v
      hasField = true
    }
  }

  // Nullable string fields
  const nullableStringFields: Array<{ key: string; field: keyof UpdateJobPostingInput; maxLen: number }> = [
    { key: 'station', field: 'station', maxLen: MAX_TEXT_LENGTH },
    { key: 'requirements', field: 'requirements', maxLen: MAX_TEXT_LENGTH },
    { key: 'education', field: 'education', maxLen: MAX_TEXT_LENGTH },
    { key: 'trialPeriod', field: 'trialPeriod', maxLen: MAX_TEXT_LENGTH },
    { key: 'businessContents', field: 'businessContents', maxLen: MAX_TEXT_LENGTH },
    { key: 'jobInformation', field: 'jobInformation', maxLen: MAX_TEXT_LENGTH },
  ]

  for (const { key, field, maxLen } of nullableStringFields) {
    if (b[key] !== undefined) {
      if (b[key] === null) {
        ;(result as Record<string, unknown>)[field] = null
        hasField = true
      } else {
        const v = validateString(b[key], key, 1, maxLen)
        if (typeof v === 'object') return v
        ;(result as Record<string, unknown>)[field] = v
        hasField = true
      }
    }
  }

  // jobType
  if (b.jobType !== undefined) {
    const v = validateJobType(b.jobType)
    if (typeof v === 'object') return v
    result.jobType = v
    hasField = true
  }

  if (
    b.salaryType !== undefined ||
    b.salaryMinAmount !== undefined ||
    b.salaryMaxAmount !== undefined
  ) {
    const salary = validateStructuredSalaryInput(
      {
        salaryType: b.salaryType,
        salaryMinAmount: b.salaryMinAmount,
        salaryMaxAmount: b.salaryMaxAmount,
      },
      true
    )
    if ('error' in salary) return salary
    result.salaryType = salary.salaryType
    result.salaryMinAmount = salary.salaryMinAmount
    result.salaryMaxAmount = salary.salaryMaxAmount
    hasField = true
  }

  // headcount (nullable)
  if (b.headcount !== undefined) {
    if (b.headcount === null) {
      result.headcount = null
      hasField = true
    } else if (typeof b.headcount !== 'number' || !Number.isInteger(b.headcount) || b.headcount < 1) {
      return { error: 'headcount must be a positive integer' }
    } else {
      result.headcount = b.headcount
      hasField = true
    }
  }

  // imageUrls
  if (b.imageUrls !== undefined) {
    const v = validateImageUrls(b.imageUrls)
    if (!Array.isArray(v)) return v
    result.imageUrls = v
    hasField = true
  }

  if (!hasField) {
    return { error: 'At least one field is required for update' }
  }

  return result
}

/**
 * Validate that a job posting row has all required fields for submission.
 * Used when transitioning from draft to under_review.
 * Returns null if valid, or error message string if invalid.
 */
export function validateSubmitJobPosting(row: Record<string, unknown>): string | null {
  const requiredFields = [
    { key: 'title', label: 'title' },
    { key: 'description', label: 'description' },
    { key: 'state', label: 'state' },
    { key: 'city', label: 'city' },
    { key: 'benefits', label: 'benefits' },
    { key: 'insurance', label: 'insurance' },
    { key: 'prevent_smoke', label: 'preventSmoke' },
    { key: 'working_hours', label: 'workingHours' },
    { key: 'holiday', label: 'holiday' },
    { key: 'contract_period', label: 'contractPeriod' },
  ]

  for (const { key, label } of requiredFields) {
    const val = row[key]
    if (!val || (typeof val === 'string' && val.trim().length === 0)) {
      return `${label} is required for submission`
    }
  }

  // Validate jobType
  const jobType = row.job_type as string
  if (!(JOB_TYPES as readonly string[]).includes(jobType)) {
    return `jobType must be one of: ${JOB_TYPES.join(', ')}`
  }

  const salary = resolveStructuredSalaryValue({
    salary: row.salary,
    salaryType: row.salary_type,
    salaryMinAmount: row.salary_min_amount,
    salaryMaxAmount: row.salary_max_amount,
  })
  if (!salary) {
    return 'salaryType is required'
  }

  const imageUrls = row.image_urls
  if (!Array.isArray(imageUrls) || imageUrls.length < 1) {
    return 'imageUrls must contain at least one image for submission'
  }

  return null
}

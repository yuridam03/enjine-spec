export interface CreateProjectInput {
  title: string
  description?: string
  requiredJobCategories?: string[]
  requiredHeadcount?: number
  location?: string
  startDate?: string
  endDate?: string
  recruitmentDeadline?: string | null
  buildingType?: string | null
  constructionScopeNewOrRenovation?: string | null
  constructionScopePrivateOrPublic?: string | null
  paymentSchedule?: string | null
  compensation?: string
  requiredQualifications?: string[]
  requiredExperienceYears?: number
}

export interface UpdateProjectInput {
  title?: string
  description?: string
  requiredJobCategories?: string[]
  requiredHeadcount?: number
  location?: string
  startDate?: string
  endDate?: string
  recruitmentDeadline?: string | null
  buildingType?: string | null
  constructionScopeNewOrRenovation?: string | null
  constructionScopePrivateOrPublic?: string | null
  paymentSchedule?: string | null
  listingPaused?: boolean
  compensation?: string
  requiredQualifications?: string[]
  requiredExperienceYears?: number | null
  status?: 'closed'
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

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

function validateOptionalDateAllowEmpty(
  value: unknown,
  fieldName: string,
): string | null | { error: string } {
  if (value === undefined || value === null || value === '') {
    return null
  }
  return validateDate(value, fieldName)
}

function validateOptionalBuildingType(
  value: unknown,
): string | null | { error: string } {
  if (value === undefined || value === null || value === '') {
    return null
  }
  if (typeof value !== 'string') {
    return { error: 'buildingType must be a string' }
  }
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.length > 200) {
    return { error: 'buildingType must be 200 characters or less' }
  }
  return trimmed
}

function validateOptionalConstructionNewOrRenovation(
  value: unknown,
): string | null | { error: string } {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string' || (value !== 'new_building' && value !== 'renovation')) {
    return { error: 'constructionScopeNewOrRenovation must be new_building or renovation' }
  }
  return value
}

function validateOptionalConstructionPrivateOrPublic(
  value: unknown,
): string | null | { error: string } {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string' || (value !== 'private' && value !== 'public')) {
    return { error: 'constructionScopePrivateOrPublic must be private or public' }
  }
  return value
}

function validateOptionalPaymentSchedule(value: unknown): string | null | { error: string } {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') {
    return { error: 'paymentSchedule must be a string' }
  }
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.length > 2000) {
    return { error: 'paymentSchedule must be 2000 characters or less' }
  }
  return trimmed
}

function mergeCreateOptionalDetailFields(
  b: Record<string, unknown>,
  result: CreateProjectInput,
): CreateProjectInput | { error: string } {
  if (b.constructionScopeNewOrRenovation !== undefined) {
    const v = validateOptionalConstructionNewOrRenovation(b.constructionScopeNewOrRenovation)
    if (typeof v === 'object') return v
    result.constructionScopeNewOrRenovation = v
  }
  if (b.constructionScopePrivateOrPublic !== undefined) {
    const v = validateOptionalConstructionPrivateOrPublic(b.constructionScopePrivateOrPublic)
    if (typeof v === 'object') return v
    result.constructionScopePrivateOrPublic = v
  }
  if (b.paymentSchedule !== undefined) {
    const v = validateOptionalPaymentSchedule(b.paymentSchedule)
    if (typeof v === 'object') return v
    result.paymentSchedule = v
  }
  return result
}

function validateDate(value: unknown, fieldName: string): string | { error: string } {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) {
    return { error: `${fieldName} must be in YYYY-MM-DD format` }
  }
  // Validate that the date actually exists (e.g., reject 2026-02-30)
  const d = new Date(value + 'T00:00:00Z')
  if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
    return { error: `${fieldName} is not a valid date` }
  }
  return value
}

function validateStringArray(
  value: unknown,
  fieldName: string,
  maxElementLen: number,
  maxElements: number
): string[] | { error: string } {
  if (!Array.isArray(value)) {
    return { error: `${fieldName} must be an array of strings` }
  }
  if (value.length > maxElements) {
    return { error: `${fieldName} must have ${maxElements} or fewer elements` }
  }
  for (const item of value) {
    if (typeof item !== 'string') {
      return { error: `${fieldName} must be an array of strings` }
    }
    if (item.trim().length === 0) {
      return { error: `${fieldName} elements must not be empty` }
    }
    if (item.trim().length > maxElementLen) {
      return { error: `${fieldName} elements must be ${maxElementLen} characters or less` }
    }
  }
  return value.map((s: string) => s.trim())
}

/**
 * Validate project creation input.
 * @param isDraft - When true, only title is required. Other fields are optional
 *                  but still validated for format/length if provided.
 */
export function validateCreateProjectInput(
  body: unknown,
  isDraft: boolean = false
): CreateProjectInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const b = body as Record<string, unknown>

  // Title is always required
  const title = validateString(b.title, 'title', 1, 200)
  if (typeof title === 'object') return title

  if (isDraft) {
    return validateDraftFields(b, title)
  }

  return validateFullFields(b, title)
}

function validateDraftFields(
  b: Record<string, unknown>,
  title: string
): CreateProjectInput | { error: string } {
  const result: CreateProjectInput = { title }

  // Optional string fields: validate only if non-empty string provided
  if (b.description !== undefined && typeof b.description === 'string' && b.description.trim().length > 0) {
    const v = validateString(b.description, 'description', 1, 5000)
    if (typeof v === 'object') return v
    result.description = v
  }

  if (b.location !== undefined && typeof b.location === 'string' && b.location.trim().length > 0) {
    const v = validateString(b.location, 'location', 1, 500)
    if (typeof v === 'object') return v
    result.location = v
  }

  if (b.compensation !== undefined && typeof b.compensation === 'string' && b.compensation.trim().length > 0) {
    const v = validateString(b.compensation, 'compensation', 1, 1000)
    if (typeof v === 'object') return v
    result.compensation = v
  }

  // Optional number: requiredHeadcount
  if (b.requiredHeadcount !== undefined) {
    if (typeof b.requiredHeadcount !== 'number' || !Number.isInteger(b.requiredHeadcount) || b.requiredHeadcount < 1) {
      return { error: 'requiredHeadcount must be an integer >= 1' }
    }
    result.requiredHeadcount = b.requiredHeadcount
  }

  // Optional dates
  if (b.startDate !== undefined && b.startDate !== '') {
    const v = validateDate(b.startDate, 'startDate')
    if (typeof v === 'object') return v
    result.startDate = v
  }

  if (b.endDate !== undefined && b.endDate !== '') {
    const v = validateDate(b.endDate, 'endDate')
    if (typeof v === 'object') return v
    result.endDate = v
  }

  // Date consistency check when both provided
  if (result.startDate && result.endDate && result.endDate < result.startDate) {
    return { error: 'endDate must be on or after startDate' }
  }

  // Optional arrays
  if (b.requiredJobCategories !== undefined) {
    const arr = validateStringArray(b.requiredJobCategories, 'requiredJobCategories', 100, 20)
    if (!Array.isArray(arr)) return arr
    result.requiredJobCategories = arr
  }

  if (b.requiredQualifications !== undefined) {
    const arr = validateStringArray(b.requiredQualifications, 'requiredQualifications', 100, 20)
    if (!Array.isArray(arr)) return arr
    result.requiredQualifications = arr
  }

  // Optional: requiredExperienceYears
  if (b.requiredExperienceYears !== undefined) {
    if (typeof b.requiredExperienceYears !== 'number' || !Number.isInteger(b.requiredExperienceYears) || b.requiredExperienceYears < 0) {
      return { error: 'requiredExperienceYears must be an integer >= 0' }
    }
    result.requiredExperienceYears = b.requiredExperienceYears
  }

  if (b.recruitmentDeadline !== undefined) {
    const v = validateOptionalDateAllowEmpty(b.recruitmentDeadline, 'recruitmentDeadline')
    if (typeof v === 'object') return v
    result.recruitmentDeadline = v
  }

  if (b.buildingType !== undefined) {
    const v = validateOptionalBuildingType(b.buildingType)
    if (typeof v === 'object') return v
    result.buildingType = v
  }

  return mergeCreateOptionalDetailFields(b, result)
}

function validateFullFields(
  b: Record<string, unknown>,
  title: string
): CreateProjectInput | { error: string } {
  const description = validateString(b.description, 'description', 1, 5000)
  if (typeof description === 'object') return description

  // requiredHeadcount: required, integer >= 1
  if (typeof b.requiredHeadcount !== 'number' || !Number.isInteger(b.requiredHeadcount) || b.requiredHeadcount < 1) {
    return { error: 'requiredHeadcount must be an integer >= 1' }
  }

  const location = validateString(b.location, 'location', 1, 500)
  if (typeof location === 'object') return location

  const startDate = validateDate(b.startDate, 'startDate')
  if (typeof startDate === 'object') return startDate

  const endDate = validateDate(b.endDate, 'endDate')
  if (typeof endDate === 'object') return endDate

  if (endDate < startDate) {
    return { error: 'endDate must be on or after startDate' }
  }

  const compensation = validateString(b.compensation, 'compensation', 1, 1000)
  if (typeof compensation === 'object') return compensation

  // Required on submit: requiredJobCategories (non-empty array)
  const jobCats = validateStringArray(
    b.requiredJobCategories ?? [],
    'requiredJobCategories',
    100,
    20
  )
  if (!Array.isArray(jobCats)) return jobCats
  if (jobCats.length === 0) {
    return { error: 'requiredJobCategories is required' }
  }

  const result: CreateProjectInput = {
    title,
    description,
    requiredHeadcount: b.requiredHeadcount,
    location,
    startDate,
    endDate,
    compensation,
    requiredJobCategories: jobCats,
  }

  // Optional: requiredQualifications
  if (b.requiredQualifications !== undefined) {
    const arr = validateStringArray(b.requiredQualifications, 'requiredQualifications', 100, 20)
    if (!Array.isArray(arr)) return arr
    result.requiredQualifications = arr
  }

  // Optional: requiredExperienceYears
  if (b.requiredExperienceYears !== undefined) {
    if (typeof b.requiredExperienceYears !== 'number' || !Number.isInteger(b.requiredExperienceYears) || b.requiredExperienceYears < 0) {
      return { error: 'requiredExperienceYears must be an integer >= 0' }
    }
    result.requiredExperienceYears = b.requiredExperienceYears
  }

  if (b.recruitmentDeadline !== undefined) {
    const v = validateOptionalDateAllowEmpty(b.recruitmentDeadline, 'recruitmentDeadline')
    if (typeof v === 'object') return v
    result.recruitmentDeadline = v
  }

  if (b.buildingType !== undefined) {
    const v = validateOptionalBuildingType(b.buildingType)
    if (typeof v === 'object') return v
    result.buildingType = v
  }

  return mergeCreateOptionalDetailFields(b, result)
}

export function validateUpdateProjectInput(
  body: unknown
): UpdateProjectInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const b = body as Record<string, unknown>
  const result: UpdateProjectInput = {}
  let hasField = false

  if (b.title !== undefined) {
    const v = validateString(b.title, 'title', 1, 200)
    if (typeof v === 'object') return v
    result.title = v
    hasField = true
  }

  if (b.description !== undefined) {
    const v = validateString(b.description, 'description', 1, 5000)
    if (typeof v === 'object') return v
    result.description = v
    hasField = true
  }

  if (b.requiredHeadcount !== undefined) {
    if (typeof b.requiredHeadcount !== 'number' || !Number.isInteger(b.requiredHeadcount) || b.requiredHeadcount < 1) {
      return { error: 'requiredHeadcount must be an integer >= 1' }
    }
    result.requiredHeadcount = b.requiredHeadcount
    hasField = true
  }

  if (b.location !== undefined) {
    const v = validateString(b.location, 'location', 1, 500)
    if (typeof v === 'object') return v
    result.location = v
    hasField = true
  }

  if (b.startDate !== undefined) {
    const v = validateDate(b.startDate, 'startDate')
    if (typeof v === 'object') return v
    result.startDate = v
    hasField = true
  }

  if (b.endDate !== undefined) {
    const v = validateDate(b.endDate, 'endDate')
    if (typeof v === 'object') return v
    result.endDate = v
    hasField = true
  }

  if (b.compensation !== undefined) {
    const v = validateString(b.compensation, 'compensation', 1, 1000)
    if (typeof v === 'object') return v
    result.compensation = v
    hasField = true
  }

  if (b.requiredJobCategories !== undefined) {
    const arr = validateStringArray(b.requiredJobCategories, 'requiredJobCategories', 100, 20)
    if (!Array.isArray(arr)) return arr
    result.requiredJobCategories = arr
    hasField = true
  }

  if (b.requiredQualifications !== undefined) {
    const arr = validateStringArray(b.requiredQualifications, 'requiredQualifications', 100, 20)
    if (!Array.isArray(arr)) return arr
    result.requiredQualifications = arr
    hasField = true
  }

  if (b.requiredExperienceYears !== undefined) {
    if (b.requiredExperienceYears === null) {
      result.requiredExperienceYears = null
      hasField = true
    } else if (typeof b.requiredExperienceYears !== 'number' || !Number.isInteger(b.requiredExperienceYears) || b.requiredExperienceYears < 0) {
      return { error: 'requiredExperienceYears must be an integer >= 0' }
    } else {
      result.requiredExperienceYears = b.requiredExperienceYears
      hasField = true
    }
  }

  // status: only 'closed' is allowed
  if (b.status !== undefined) {
    if (b.status === 'closed') {
      result.status = 'closed'
      hasField = true
    }
    // other status values are silently ignored
  }

  if (b.recruitmentDeadline !== undefined) {
    if (b.recruitmentDeadline === null) {
      result.recruitmentDeadline = null
      hasField = true
    } else {
      const v = validateOptionalDateAllowEmpty(b.recruitmentDeadline, 'recruitmentDeadline')
      if (typeof v === 'object') return v
      result.recruitmentDeadline = v
      hasField = true
    }
  }

  if (b.buildingType !== undefined) {
    if (b.buildingType === null) {
      result.buildingType = null
      hasField = true
    } else {
      const v = validateOptionalBuildingType(b.buildingType)
      if (typeof v === 'object') return v
      result.buildingType = v
      hasField = true
    }
  }

  if (b.constructionScopeNewOrRenovation !== undefined) {
    if (b.constructionScopeNewOrRenovation === null) {
      result.constructionScopeNewOrRenovation = null
      hasField = true
    } else {
      const v = validateOptionalConstructionNewOrRenovation(b.constructionScopeNewOrRenovation)
      if (typeof v === 'object') return v
      result.constructionScopeNewOrRenovation = v
      hasField = true
    }
  }

  if (b.constructionScopePrivateOrPublic !== undefined) {
    if (b.constructionScopePrivateOrPublic === null) {
      result.constructionScopePrivateOrPublic = null
      hasField = true
    } else {
      const v = validateOptionalConstructionPrivateOrPublic(b.constructionScopePrivateOrPublic)
      if (typeof v === 'object') return v
      result.constructionScopePrivateOrPublic = v
      hasField = true
    }
  }

  if (b.paymentSchedule !== undefined) {
    if (b.paymentSchedule === null) {
      result.paymentSchedule = null
      hasField = true
    } else {
      const v = validateOptionalPaymentSchedule(b.paymentSchedule)
      if (typeof v === 'object') return v
      result.paymentSchedule = v
      hasField = true
    }
  }

  if (b.listingPaused !== undefined) {
    if (typeof b.listingPaused !== 'boolean') {
      return { error: 'listingPaused must be a boolean' }
    }
    result.listingPaused = b.listingPaused
    hasField = true
  }

  if (!hasField) {
    return { error: 'At least one field is required for update' }
  }

  return result
}

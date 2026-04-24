export interface CreateConstructionRecordInput {
  content: string
  count: number
  yearsOfExperience: number
}

export interface UpdateConstructionRecordInput {
  content?: string
  count?: number
  yearsOfExperience?: number
}

function validateContent(value: unknown): string | { error: string } {
  if (value === undefined || value === null) {
    return { error: 'content is required' }
  }
  if (typeof value !== 'string') {
    return { error: 'content must be a string' }
  }
  const trimmed = value.trim()
  if (trimmed.length === 0) {
    return { error: 'content is required' }
  }
  if (trimmed.length > 500) {
    return { error: 'content must be 500 characters or less' }
  }
  return trimmed
}

function validateCount(value: unknown): number | { error: string } {
  if (value === undefined || value === null) {
    return { error: 'count is required' }
  }
  if (typeof value !== 'number') {
    return { error: 'count must be a number' }
  }
  if (!Number.isInteger(value)) {
    return { error: 'count must be an integer' }
  }
  if (value < 1) {
    return { error: 'count must be at least 1' }
  }
  return value
}

function validateYearsOfExperience(value: unknown): number | { error: string } {
  if (value === undefined || value === null) {
    return { error: 'yearsOfExperience is required' }
  }
  if (typeof value !== 'number') {
    return { error: 'yearsOfExperience must be a number' }
  }
  if (!Number.isInteger(value)) {
    return { error: 'yearsOfExperience must be an integer' }
  }
  if (value < 0) {
    return { error: 'yearsOfExperience must be 0 or greater' }
  }
  return value
}

export function validateCreateConstructionRecordInput(
  body: unknown
): CreateConstructionRecordInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const b = body as Record<string, unknown>

  const content = validateContent(b.content)
  if (typeof content === 'object') return content

  const count = validateCount(b.count)
  if (typeof count === 'object') return count

  const yearsOfExperience = validateYearsOfExperience(b.yearsOfExperience)
  if (typeof yearsOfExperience === 'object') return yearsOfExperience

  return { content, count, yearsOfExperience }
}

export function validateUpdateConstructionRecordInput(
  body: unknown
): UpdateConstructionRecordInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const b = body as Record<string, unknown>
  const result: UpdateConstructionRecordInput = {}
  let hasField = false

  if (b.content !== undefined) {
    const content = validateContent(b.content)
    if (typeof content === 'object') return content
    result.content = content
    hasField = true
  }

  if (b.count !== undefined) {
    const count = validateCount(b.count)
    if (typeof count === 'object') return count
    result.count = count
    hasField = true
  }

  if (b.yearsOfExperience !== undefined) {
    const yearsOfExperience = validateYearsOfExperience(b.yearsOfExperience)
    if (typeof yearsOfExperience === 'object') return yearsOfExperience
    result.yearsOfExperience = yearsOfExperience
    hasField = true
  }

  if (!hasField) {
    return { error: 'At least one field is required for update' }
  }

  return result
}

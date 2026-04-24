export interface UpdateProfileInput {
  displayName?: string
  jobCategory?: string | null
  qualifications?: string[]
}

export function validateUpdateProfileInput(
  body: unknown
): UpdateProfileInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const b = body as Record<string, unknown>
  const result: UpdateProfileInput = {}
  let hasField = false

  // displayName: string (non-empty if provided)
  if (b.displayName !== undefined) {
    if (typeof b.displayName !== 'string') {
      return { error: 'displayName must be a string' }
    }
    const trimmed = b.displayName.trim()
    if (trimmed.length === 0) {
      return { error: 'displayName is required' }
    }
    if (trimmed.length > 100) {
      return { error: 'displayName must be 100 characters or less' }
    }
    result.displayName = trimmed
    hasField = true
  }

  // jobCategory: string | null (null = clear, empty string → null)
  if (b.jobCategory !== undefined) {
    if (b.jobCategory === null) {
      result.jobCategory = null
      hasField = true
    } else if (typeof b.jobCategory !== 'string') {
      return { error: 'jobCategory must be a string or null' }
    } else {
      const trimmed = b.jobCategory.trim()
      if (trimmed.length === 0) {
        result.jobCategory = null
      } else if (trimmed.length > 100) {
        return { error: 'jobCategory must be 100 characters or less' }
      } else {
        result.jobCategory = trimmed
      }
      hasField = true
    }
  }

  // qualifications: string[] (empty array = clear all)
  if (b.qualifications !== undefined) {
    if (!Array.isArray(b.qualifications)) {
      return { error: 'qualifications must be an array' }
    }

    const cleaned: string[] = []
    const seen = new Set<string>()

    for (const item of b.qualifications) {
      if (typeof item !== 'string') {
        return { error: 'Each qualification must be a string' }
      }
      const trimmed = item.trim()
      if (trimmed.length === 0) continue
      if (trimmed.length > 100) {
        return { error: 'Each qualification must be 100 characters or less' }
      }
      if (seen.has(trimmed)) continue
      seen.add(trimmed)
      cleaned.push(trimmed)
    }

    if (cleaned.length > 50) {
      return { error: 'qualifications must be 50 items or less' }
    }

    result.qualifications = cleaned
    hasField = true
  }

  if (!hasField) {
    return { error: 'At least one field is required for update' }
  }

  return result
}

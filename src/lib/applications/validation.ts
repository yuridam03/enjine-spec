import { createApplicationSchema } from '@/lib/validations/applications'
import { formatZodError } from '@/lib/validations/common'

export interface CreateApplicationInput {
  projectId: string
  assignedUserIds: string[]
  message?: string
}

export function validateCreateApplicationInput(
  body: unknown
): CreateApplicationInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const parsed = createApplicationSchema.safeParse(body)
  if (!parsed.success) {
    return { error: formatZodError(parsed.error) }
  }

  return parsed.data
}

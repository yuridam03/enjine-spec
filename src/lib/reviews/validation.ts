import { z } from 'zod'
import { formatZodError, sanitizeText } from '@/lib/validations/common'

export interface CreateReviewInput {
  projectId: string
  targetCompanyId: string
  rating: number
  comment: string | null
}

export function validateCreateReviewInput(
  body: unknown
): CreateReviewInput | { error: string } {
  if (!body || typeof body !== 'object') {
    return { error: 'Request body is required' }
  }

  const schema = z.object({
    projectId: z
      .string({ error: 'projectId is required' })
      .refine((value) => value.startsWith('prj_') && /^prj_[A-Za-z0-9]{22}$/.test(value), {
        message: 'projectId must be a valid project ID',
      }),
    targetCompanyId: z
      .string({ error: 'targetCompanyId is required' })
      .refine((value) => value.startsWith('cmp_') && /^cmp_[A-Za-z0-9]{22}$/.test(value), {
        message: 'targetCompanyId must be a valid company ID',
      }),
    rating: z
      .number({ error: 'rating is required' })
      .int('rating must be an integer')
      .min(1, 'rating must be between 1 and 5')
      .max(5, 'rating must be between 1 and 5'),
    comment: z.any().optional(),
  })

  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return { error: formatZodError(parsed.error) }
  }

  const comment = parsed.data.comment
  if (comment !== undefined && comment !== null) {
    if (typeof comment !== 'string') {
      return { error: 'comment must be a string' }
    }

    const sanitizedComment = sanitizeText(comment)
    if (sanitizedComment.length === 0) {
      return { error: 'comment must not be empty if provided' }
    }
    if ([...sanitizedComment].length > 1000) {
      return { error: 'comment must not exceed 1000 characters' }
    }

    return {
      ...parsed.data,
      comment: sanitizedComment,
    }
  }

  return {
    ...parsed.data,
    comment: null,
  }
}

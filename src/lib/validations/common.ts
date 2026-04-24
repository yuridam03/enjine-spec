import { z, type ZodError, type ZodType } from 'zod'
import { isValidPrefixedId } from '@/lib/id'

const HTML_TAG_REGEX = /<[^>]*>/g

type ParseSuccess<T> = { success: true; data: T }
type ParseFailure = { success: false; error: string }

function charLength(value: string): number {
  return [...value].length
}

export function stripHtmlTags(value: string): string {
  return value.replace(HTML_TAG_REGEX, '')
}

export function sanitizeText(value: string): string {
  return stripHtmlTags(value).trim()
}

export function formatZodError(error: ZodError): string {
  const issue = error.issues[0]
  if (!issue) return 'Invalid request'
  return issue.message
}

export function prefixedIdSchema(fieldName: string, prefix: string) {
  return z.string().refine((value) => isValidPrefixedId(value, prefix), {
    message: `${fieldName} must be a valid ${prefix} ID`,
  })
}

export function sanitizedRequiredString(fieldName: string, maxLength: number) {
  return z
    .string({
      error: `${fieldName} is required`,
    })
    .transform(sanitizeText)
    .refine((value) => charLength(value) > 0, {
      message: `${fieldName} is required`,
    })
    .refine((value) => charLength(value) <= maxLength, {
      message: `${fieldName} must be ${maxLength} characters or less`,
    })
}

export function sanitizedOptionalString(fieldName: string, maxLength: number) {
  return z
    .union([z.string(), z.null(), z.undefined()])
    .transform((value) => {
      if (value === undefined || value === null) return null
      const sanitized = sanitizeText(value)
      return sanitized.length === 0 ? null : sanitized
    })
    .refine(
      (value) => value === null || charLength(value) <= maxLength,
      {
        message: `${fieldName} must be ${maxLength} characters or less`,
      }
    )
}

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1, 'page must be at least 1').default(1),
  limit: z.coerce.number().int().min(1, 'limit must be at least 1').max(100, 'limit must be 100 or less').default(20),
})

export function parseQuery<T>(
  searchParams: URLSearchParams,
  schema: ZodType<T>
): ParseSuccess<T> | ParseFailure {
  const values: Record<string, string | string[]> = {}

  for (const [key, value] of searchParams.entries()) {
    const current = values[key]
    if (current === undefined) {
      values[key] = value
      continue
    }
    values[key] = Array.isArray(current) ? [...current, value] : [current, value]
  }

  const parsed = schema.safeParse(values)
  if (!parsed.success) {
    return { success: false, error: formatZodError(parsed.error) }
  }

  return { success: true, data: parsed.data }
}

export function parseRouteParams<T>(
  params: unknown,
  schema: ZodType<T>
): ParseSuccess<T> | ParseFailure {
  const parsed = schema.safeParse(params)
  if (!parsed.success) {
    return { success: false, error: formatZodError(parsed.error) }
  }

  return { success: true, data: parsed.data }
}

export async function parseJsonBody<T>(
  request: Request,
  schema: ZodType<T>
): Promise<ParseSuccess<T> | ParseFailure> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return { success: false, error: 'Invalid JSON' }
  }

  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return { success: false, error: formatZodError(parsed.error) }
  }

  return { success: true, data: parsed.data }
}

import { z } from 'zod'
import {
  prefixedIdSchema,
  sanitizedOptionalString,
  sanitizedRequiredString,
} from './common'

const ADMIN_LIST_CURSOR_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})\|[A-Za-z0-9_]+$/

const cursorSchema = z
  .union([z.string(), z.undefined()])
  .transform((value) => (typeof value === 'string' && value.trim().length > 0 ? value.trim() : null))
  .refine((value) => value === null || value.length <= 200, {
    message: 'cursor must be 200 characters or less',
  })
  .refine((value) => value === null || ADMIN_LIST_CURSOR_REGEX.test(value), {
    message: 'cursor must be a valid pagination cursor',
  })

const booleanQueryFlagSchema = z
  .union([z.enum(['true', 'false']), z.undefined()])
  .transform((value) => value === 'true')

export const adminRejectBodySchema = z.object({
  reason: sanitizedRequiredString('Reason', 1000),
})

export const adminOptionalReasonBodySchema = z.object({
  reason: sanitizedOptionalString('Reason', 1000),
})

export const adminCompanyListQuerySchema = z.object({
  status: z.enum(['provisional', 'active', 'suspended'], {
    error: 'status must be one of: provisional, active, suspended',
  }).default('provisional'),
  search: sanitizedOptionalString('search', 200).optional().default(null),
  cursor: cursorSchema.default(null),
  limit: z.coerce.number().int().min(1, 'limit must be at least 1').max(50, 'limit must be 50 or less').default(20),
})

export const adminCompanySearchQuerySchema = z.object({
  query: sanitizedRequiredString('query', 200),
  excludeCompanyId: prefixedIdSchema('excludeCompanyId', 'cmp').nullable().optional().default(null),
  requireCompanyUser: booleanQueryFlagSchema,
})

export const adminCompanyMergeBodySchema = z.object({
  targetCompanyId: prefixedIdSchema('targetCompanyId', 'cmp'),
  reason: sanitizedRequiredString('Reason', 1000),
  confirmationText: z.string().trim().min(1).max(20),
})

export const adminAntisocialChecksQuerySchema = z.object({
  status: z.enum(['paid', 'approved', 'rejected'], {
    error: 'status must be one of: paid, approved, rejected',
  }).default('paid'),
  search: sanitizedOptionalString('search', 200).optional().default(null),
})

export const adminProjectsQuerySchema = z.object({
  status: z.enum(['under_review', 'published', 'rejected', 'all'], {
    error: 'status must be one of: under_review, published, rejected, all',
  }).default('under_review'),
  query: sanitizedOptionalString('query', 200).optional().default(null),
  cursor: cursorSchema.default(null),
  limit: z.coerce.number().int().min(1, 'limit must be at least 1').max(50, 'limit must be 50 or less').default(20),
})

export const adminJobPostingsQuerySchema = z.object({
  status: z.enum(['under_review', 'published', 'rejected', 'closed', 'all'], {
    error: 'status must be one of: under_review, published, rejected, closed, all',
  }).default('under_review'),
  query: sanitizedOptionalString('query', 200).optional().default(null),
  cursor: cursorSchema.default(null),
  limit: z.coerce.number().int().min(1, 'limit must be at least 1').max(50, 'limit must be 50 or less').default(20),
})

export function adminRouteIdSchema(fieldName: string, prefix: string) {
  return z.object({
    [fieldName]: prefixedIdSchema(fieldName, prefix),
  })
}

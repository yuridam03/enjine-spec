import { z } from 'zod'
import { prefixedIdSchema } from './common'

export const createApplicationSchema = z.object({
  projectId: z
    .string({ error: 'projectId is required' })
    .refine((value) => value.startsWith('prj_') && /^prj_[A-Za-z0-9]{22}$/.test(value), {
      message: 'projectId must be a valid project ID',
    }),
  assignedUserIds: z.array(
    z
      .string({ error: 'Each assignedUserIds element must be a valid user ID' })
      .refine((value) => value.startsWith('usr_') && /^usr_[A-Za-z0-9]{22}$/.test(value), {
        message: 'Each assignedUserIds element must be a valid user ID',
      }),
    { error: 'assignedUserIds must be a non-empty array' }
  )
    .min(1, 'assignedUserIds must be a non-empty array')
    .max(50, 'assignedUserIds must not exceed 50 elements')
    .transform((value) => [...new Set(value)]),
  message: z.string().max(2000, 'message must be 2000 characters or less').optional(),
})

export const applicationIdParamsSchema = z.object({
  id: prefixedIdSchema('id', 'apl'),
})

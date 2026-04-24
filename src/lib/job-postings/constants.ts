export const MAX_IMAGES = 6

export const JOB_TYPES = [
  'full_time',
  'contract',
  'dispatch',
  'part_time',
  'freelance',
] as const

export type JobType = (typeof JOB_TYPES)[number]

export const JOB_POSTING_STATUSES = [
  'draft',
  'under_review',
  'published',
  'rejected',
  'closed',
] as const

export type JobPostingStatus = (typeof JOB_POSTING_STATUSES)[number]

export const MAX_TITLE_LENGTH = 200
export const MAX_DESCRIPTION_LENGTH = 5000
export const MAX_TEXT_LENGTH = 1000

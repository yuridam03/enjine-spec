/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import { validateCreateReviewInput } from '@/lib/reviews/validation'

const VALID_PROJECT_ID = 'prj_SEED000000000000000001'
const VALID_COMPANY_ID = 'cmp_SEED000000000000000001'

const validInput = {
  projectId: VALID_PROJECT_ID,
  targetCompanyId: VALID_COMPANY_ID,
  rating: 5,
  comment: 'Great work!',
}

describe('validateCreateReviewInput', () => {
  it('passes with valid input', () => {
    const result = validateCreateReviewInput(validInput)
    expect(result).toEqual({
      projectId: VALID_PROJECT_ID,
      targetCompanyId: VALID_COMPANY_ID,
      rating: 5,
      comment: 'Great work!',
    })
  })

  it('returns error when body is null', () => {
    const result = validateCreateReviewInput(null)
    expect(result).toHaveProperty('error')
  })

  it('returns error when body is not an object', () => {
    const result = validateCreateReviewInput('string')
    expect(result).toHaveProperty('error')
  })

  // projectId
  it('returns error when projectId is missing', () => {
    const result = validateCreateReviewInput({ ...validInput, projectId: undefined })
    expect(result).toHaveProperty('error')
    expect((result as { error: string }).error).toContain('projectId')
  })

  it('returns error when projectId has invalid format', () => {
    const result = validateCreateReviewInput({ ...validInput, projectId: 'invalid-id' })
    expect(result).toHaveProperty('error')
    expect((result as { error: string }).error).toContain('projectId')
  })

  // targetCompanyId
  it('returns error when targetCompanyId is missing', () => {
    const result = validateCreateReviewInput({ ...validInput, targetCompanyId: undefined })
    expect(result).toHaveProperty('error')
    expect((result as { error: string }).error).toContain('targetCompanyId')
  })

  it('returns error when targetCompanyId has invalid format', () => {
    const result = validateCreateReviewInput({ ...validInput, targetCompanyId: 'bad' })
    expect(result).toHaveProperty('error')
    expect((result as { error: string }).error).toContain('targetCompanyId')
  })

  // rating
  it('returns error when rating is missing', () => {
    const result = validateCreateReviewInput({ ...validInput, rating: undefined })
    expect(result).toHaveProperty('error')
    expect((result as { error: string }).error).toContain('rating')
  })

  it('returns error when rating is not a number', () => {
    const result = validateCreateReviewInput({ ...validInput, rating: 'five' })
    expect(result).toHaveProperty('error')
    expect((result as { error: string }).error).toContain('rating')
  })

  it('returns error when rating is not an integer', () => {
    const result = validateCreateReviewInput({ ...validInput, rating: 3.5 })
    expect(result).toHaveProperty('error')
    expect((result as { error: string }).error).toContain('integer')
  })

  it('returns error when rating is below 1', () => {
    const result = validateCreateReviewInput({ ...validInput, rating: 0 })
    expect(result).toHaveProperty('error')
    expect((result as { error: string }).error).toContain('between 1 and 5')
  })

  it('returns error when rating is above 5', () => {
    const result = validateCreateReviewInput({ ...validInput, rating: 6 })
    expect(result).toHaveProperty('error')
    expect((result as { error: string }).error).toContain('between 1 and 5')
  })

  // comment
  it('returns error when comment exceeds 1000 characters', () => {
    const longComment = 'あ'.repeat(1001)
    const result = validateCreateReviewInput({ ...validInput, comment: longComment })
    expect(result).toHaveProperty('error')
    expect((result as { error: string }).error).toContain('1000')
  })

  it('returns error when comment is empty string', () => {
    const result = validateCreateReviewInput({ ...validInput, comment: '' })
    expect(result).toHaveProperty('error')
    expect((result as { error: string }).error).toContain('empty')
  })

  it('normalizes comment to null when undefined', () => {
    const result = validateCreateReviewInput({ ...validInput, comment: undefined })
    expect(result).not.toHaveProperty('error')
    expect((result as { comment: string | null }).comment).toBeNull()
  })

  it('normalizes comment to null when null', () => {
    const result = validateCreateReviewInput({ ...validInput, comment: null })
    expect(result).not.toHaveProperty('error')
    expect((result as { comment: string | null }).comment).toBeNull()
  })

  it('trims whitespace from comment', () => {
    const result = validateCreateReviewInput({ ...validInput, comment: '  Good job  ' })
    expect(result).not.toHaveProperty('error')
    expect((result as { comment: string | null }).comment).toBe('Good job')
  })

  it('allows comment exactly 1000 characters', () => {
    const exactComment = 'あ'.repeat(1000)
    const result = validateCreateReviewInput({ ...validInput, comment: exactComment })
    expect(result).not.toHaveProperty('error')
    expect((result as { comment: string | null }).comment).toBe(exactComment)
  })

  it('returns error when comment is not a string', () => {
    const result = validateCreateReviewInput({ ...validInput, comment: 123 })
    expect(result).toHaveProperty('error')
    expect((result as { error: string }).error).toContain('comment')
  })
})

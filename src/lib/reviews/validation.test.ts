import { describe, expect, it } from 'vitest'
import { validateCreateReviewInput } from './validation'

describe('validateCreateReviewInput', () => {
  it('sanitizes html tags from comments', () => {
    const result = validateCreateReviewInput({
      projectId: 'prj_TEST000000000000000001',
      targetCompanyId: 'cmp_TEST000000000000000001',
      rating: 5,
      comment: ' <b>Great</b> work ',
    })

    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.comment).toBe('Great work')
    }
  })
})

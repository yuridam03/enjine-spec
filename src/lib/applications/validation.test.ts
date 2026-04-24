import { describe, expect, it } from 'vitest'
import { validateCreateApplicationInput } from './validation'

describe('validateCreateApplicationInput', () => {
  it('deduplicates assigned user ids', () => {
    const result = validateCreateApplicationInput({
      projectId: 'prj_TEST000000000000000001',
      assignedUserIds: [
        'usr_TEST000000000000000001',
        'usr_TEST000000000000000001',
      ],
    })

    expect('error' in result).toBe(false)
    if (!('error' in result)) {
      expect(result.assignedUserIds).toEqual(['usr_TEST000000000000000001'])
    }
  })
})

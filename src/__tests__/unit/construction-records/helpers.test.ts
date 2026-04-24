/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import {
  constructionRecordRowToResponse,
  type ConstructionRecordRow,
} from '@/lib/construction-records/helpers'

const mockRow: ConstructionRecordRow = {
  id: 'crec_SEED000000000000000001',
  user_id: 'usr_SEED000000000000000001',
  content: '木造住宅新築',
  count: 10,
  years_of_experience: 5,
  created_at: '2026-03-13T00:00:00Z',
  updated_at: '2026-03-13T01:00:00Z',
}

describe('constructionRecordRowToResponse', () => {
  it('converts all fields from snake_case to camelCase', () => {
    const result = constructionRecordRowToResponse(mockRow)
    expect(result).toEqual({
      id: 'crec_SEED000000000000000001',
      userId: 'usr_SEED000000000000000001',
      content: '木造住宅新築',
      count: 10,
      yearsOfExperience: 5,
      createdAt: '2026-03-13T00:00:00Z',
      updatedAt: '2026-03-13T01:00:00Z',
    })
  })

  it('preserves numeric zero values', () => {
    const row: ConstructionRecordRow = {
      ...mockRow,
      count: 1,
      years_of_experience: 0,
    }
    const result = constructionRecordRowToResponse(row)
    expect(result.count).toBe(1)
    expect(result.yearsOfExperience).toBe(0)
  })
})

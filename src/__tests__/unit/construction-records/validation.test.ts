/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import {
  validateCreateConstructionRecordInput,
  validateUpdateConstructionRecordInput,
} from '@/lib/construction-records/validation'

describe('validateCreateConstructionRecordInput', () => {
  it('accepts valid input with all fields', () => {
    const result = validateCreateConstructionRecordInput({
      content: '木造住宅新築',
      count: 10,
      yearsOfExperience: 5,
    })
    expect(result).toEqual({
      content: '木造住宅新築',
      count: 10,
      yearsOfExperience: 5,
    })
  })

  it('trims content whitespace', () => {
    const result = validateCreateConstructionRecordInput({
      content: '  マンション大規模修繕  ',
      count: 3,
      yearsOfExperience: 2,
    })
    expect(result).toEqual({
      content: 'マンション大規模修繕',
      count: 3,
      yearsOfExperience: 2,
    })
  })

  it('accepts yearsOfExperience = 0', () => {
    const result = validateCreateConstructionRecordInput({
      content: '初めての施工',
      count: 1,
      yearsOfExperience: 0,
    })
    expect(result).toEqual({
      content: '初めての施工',
      count: 1,
      yearsOfExperience: 0,
    })
  })

  // --- Error cases ---

  it('rejects null body', () => {
    const result = validateCreateConstructionRecordInput(null)
    expect(result).toEqual({ error: 'Request body is required' })
  })

  it('rejects non-object body', () => {
    const result = validateCreateConstructionRecordInput('string')
    expect(result).toEqual({ error: 'Request body is required' })
  })

  it('rejects missing content', () => {
    const result = validateCreateConstructionRecordInput({
      count: 5,
      yearsOfExperience: 3,
    })
    expect(result).toEqual({ error: 'content is required' })
  })

  it('rejects empty content', () => {
    const result = validateCreateConstructionRecordInput({
      content: '   ',
      count: 5,
      yearsOfExperience: 3,
    })
    expect(result).toEqual({ error: 'content is required' })
  })

  it('rejects content exceeding 500 characters', () => {
    const result = validateCreateConstructionRecordInput({
      content: 'あ'.repeat(501),
      count: 5,
      yearsOfExperience: 3,
    })
    expect(result).toEqual({ error: 'content must be 500 characters or less' })
  })

  it('rejects non-string content', () => {
    const result = validateCreateConstructionRecordInput({
      content: 123,
      count: 5,
      yearsOfExperience: 3,
    })
    expect(result).toEqual({ error: 'content must be a string' })
  })

  it('rejects missing count', () => {
    const result = validateCreateConstructionRecordInput({
      content: '木造住宅新築',
      yearsOfExperience: 3,
    })
    expect(result).toEqual({ error: 'count is required' })
  })

  it('rejects non-number count', () => {
    const result = validateCreateConstructionRecordInput({
      content: '木造住宅新築',
      count: '5',
      yearsOfExperience: 3,
    })
    expect(result).toEqual({ error: 'count must be a number' })
  })

  it('rejects count = 0', () => {
    const result = validateCreateConstructionRecordInput({
      content: '木造住宅新築',
      count: 0,
      yearsOfExperience: 3,
    })
    expect(result).toEqual({ error: 'count must be at least 1' })
  })

  it('rejects negative count', () => {
    const result = validateCreateConstructionRecordInput({
      content: '木造住宅新築',
      count: -1,
      yearsOfExperience: 3,
    })
    expect(result).toEqual({ error: 'count must be at least 1' })
  })

  it('rejects decimal count', () => {
    const result = validateCreateConstructionRecordInput({
      content: '木造住宅新築',
      count: 3.5,
      yearsOfExperience: 3,
    })
    expect(result).toEqual({ error: 'count must be an integer' })
  })

  it('rejects missing yearsOfExperience', () => {
    const result = validateCreateConstructionRecordInput({
      content: '木造住宅新築',
      count: 5,
    })
    expect(result).toEqual({ error: 'yearsOfExperience is required' })
  })

  it('rejects non-number yearsOfExperience', () => {
    const result = validateCreateConstructionRecordInput({
      content: '木造住宅新築',
      count: 5,
      yearsOfExperience: '3',
    })
    expect(result).toEqual({ error: 'yearsOfExperience must be a number' })
  })

  it('rejects negative yearsOfExperience', () => {
    const result = validateCreateConstructionRecordInput({
      content: '木造住宅新築',
      count: 5,
      yearsOfExperience: -1,
    })
    expect(result).toEqual({ error: 'yearsOfExperience must be 0 or greater' })
  })

  it('rejects decimal yearsOfExperience', () => {
    const result = validateCreateConstructionRecordInput({
      content: '木造住宅新築',
      count: 5,
      yearsOfExperience: 2.5,
    })
    expect(result).toEqual({ error: 'yearsOfExperience must be an integer' })
  })
})

describe('validateUpdateConstructionRecordInput', () => {
  it('accepts content only', () => {
    const result = validateUpdateConstructionRecordInput({
      content: 'マンション大規模修繕',
    })
    expect(result).toEqual({ content: 'マンション大規模修繕' })
  })

  it('accepts count only', () => {
    const result = validateUpdateConstructionRecordInput({ count: 20 })
    expect(result).toEqual({ count: 20 })
  })

  it('accepts yearsOfExperience only', () => {
    const result = validateUpdateConstructionRecordInput({
      yearsOfExperience: 10,
    })
    expect(result).toEqual({ yearsOfExperience: 10 })
  })

  it('accepts all fields', () => {
    const result = validateUpdateConstructionRecordInput({
      content: '鉄骨造ビル新築',
      count: 15,
      yearsOfExperience: 8,
    })
    expect(result).toEqual({
      content: '鉄骨造ビル新築',
      count: 15,
      yearsOfExperience: 8,
    })
  })

  it('ignores immutable fields (id, userId, createdAt, updatedAt)', () => {
    const result = validateUpdateConstructionRecordInput({
      content: '木造住宅新築',
      id: 'some-id',
      userId: 'some-user-id',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    })
    expect(result).toEqual({ content: '木造住宅新築' })
  })

  it('rejects empty object (no valid fields)', () => {
    const result = validateUpdateConstructionRecordInput({})
    expect(result).toEqual({
      error: 'At least one field is required for update',
    })
  })

  it('rejects object with only immutable fields', () => {
    const result = validateUpdateConstructionRecordInput({
      id: 'some-id',
      userId: 'some-user-id',
    })
    expect(result).toEqual({
      error: 'At least one field is required for update',
    })
  })

  it('rejects null body', () => {
    const result = validateUpdateConstructionRecordInput(null)
    expect(result).toEqual({ error: 'Request body is required' })
  })

  it('validates content when provided', () => {
    const result = validateUpdateConstructionRecordInput({ content: '' })
    expect(result).toEqual({ error: 'content is required' })
  })

  it('validates count when provided', () => {
    const result = validateUpdateConstructionRecordInput({ count: 0 })
    expect(result).toEqual({ error: 'count must be at least 1' })
  })

  it('validates yearsOfExperience when provided', () => {
    const result = validateUpdateConstructionRecordInput({
      yearsOfExperience: -1,
    })
    expect(result).toEqual({ error: 'yearsOfExperience must be 0 or greater' })
  })
})

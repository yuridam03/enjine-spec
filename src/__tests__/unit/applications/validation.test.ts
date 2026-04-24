/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import { validateCreateApplicationInput } from '@/lib/applications/validation'

describe('validateCreateApplicationInput', () => {
  const validProjectId = 'prj_ABCDEFGHIJKLMNOPQRSTUv'
  const validUserId1 = 'usr_ABCDEFGHIJKLMNOPQRSTUv'
  const validUserId2 = 'usr_ABCDEFGHIJKLMNOPQRSTUw'

  it('passes with valid input', () => {
    const result = validateCreateApplicationInput({
      projectId: validProjectId,
      assignedUserIds: [validUserId1, validUserId2],
    })
    expect(result).toEqual({
      projectId: validProjectId,
      assignedUserIds: [validUserId1, validUserId2],
    })
  })

  it('returns error when body is null', () => {
    const result = validateCreateApplicationInput(null)
    expect(result).toEqual({ error: 'Request body is required' })
  })

  it('returns error when body is not an object', () => {
    const result = validateCreateApplicationInput('string')
    expect(result).toEqual({ error: 'Request body is required' })
  })

  it('returns error when projectId is missing', () => {
    const result = validateCreateApplicationInput({
      assignedUserIds: [validUserId1],
    })
    expect(result).toEqual({ error: 'projectId is required' })
  })

  it('returns error when projectId is not a string', () => {
    const result = validateCreateApplicationInput({
      projectId: 123,
      assignedUserIds: [validUserId1],
    })
    expect(result).toEqual({ error: 'projectId is required' })
  })

  it('returns error when projectId is not a valid prefixed ID', () => {
    const result = validateCreateApplicationInput({
      projectId: 'invalid-id',
      assignedUserIds: [validUserId1],
    })
    expect(result).toEqual({ error: 'projectId must be a valid project ID' })
  })

  it('returns error when projectId has wrong prefix', () => {
    const result = validateCreateApplicationInput({
      projectId: 'usr_ABCDEFGHIJKLMNOPQRSTUv', // usr prefix, not prj
      assignedUserIds: [validUserId1],
    })
    expect(result).toEqual({ error: 'projectId must be a valid project ID' })
  })

  it('returns error when assignedUserIds is missing', () => {
    const result = validateCreateApplicationInput({
      projectId: validProjectId,
    })
    expect(result).toEqual({ error: 'assignedUserIds must be a non-empty array' })
  })

  it('returns error when assignedUserIds is empty array', () => {
    const result = validateCreateApplicationInput({
      projectId: validProjectId,
      assignedUserIds: [],
    })
    expect(result).toEqual({ error: 'assignedUserIds must be a non-empty array' })
  })

  it('returns error when assignedUserIds is not an array', () => {
    const result = validateCreateApplicationInput({
      projectId: validProjectId,
      assignedUserIds: 'not-array',
    })
    expect(result).toEqual({ error: 'assignedUserIds must be a non-empty array' })
  })

  it('returns error when assignedUserIds exceeds 50 elements', () => {
    const ids = Array.from({ length: 51 }, (_, i) => {
      const suffix = String(i).padStart(22, 'A')
      return `usr_${suffix}`
    })
    const result = validateCreateApplicationInput({
      projectId: validProjectId,
      assignedUserIds: ids,
    })
    expect(result).toEqual({ error: 'assignedUserIds must not exceed 50 elements' })
  })

  it('returns error when assignedUserIds element is not a valid prefixed ID', () => {
    const result = validateCreateApplicationInput({
      projectId: validProjectId,
      assignedUserIds: ['invalid-user-id'],
    })
    expect(result).toEqual({ error: 'Each assignedUserIds element must be a valid user ID' })
  })

  it('returns error when assignedUserIds element has wrong prefix', () => {
    const result = validateCreateApplicationInput({
      projectId: validProjectId,
      assignedUserIds: ['prj_ABCDEFGHIJKLMNOPQRSTUv'], // prj prefix, not usr
    })
    expect(result).toEqual({ error: 'Each assignedUserIds element must be a valid user ID' })
  })

  it('returns error when assignedUserIds element is not a string', () => {
    const result = validateCreateApplicationInput({
      projectId: validProjectId,
      assignedUserIds: [123],
    })
    expect(result).toEqual({ error: 'Each assignedUserIds element must be a valid user ID' })
  })

  it('deduplicates assignedUserIds', () => {
    const result = validateCreateApplicationInput({
      projectId: validProjectId,
      assignedUserIds: [validUserId1, validUserId1, validUserId2],
    })
    expect(result).toEqual({
      projectId: validProjectId,
      assignedUserIds: [validUserId1, validUserId2],
    })
  })
})

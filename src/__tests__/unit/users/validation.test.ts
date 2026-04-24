// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { validateUpdateProfileInput } from '@/lib/users/validation'

describe('validateUpdateProfileInput', () => {
  // --- 正常系 ---
  it('accepts displayName only', () => {
    const result = validateUpdateProfileInput({ displayName: '山田 太郎' })
    expect('error' in result).toBe(false)
    expect((result as { displayName: string }).displayName).toBe('山田 太郎')
  })

  it('accepts jobCategory only', () => {
    const result = validateUpdateProfileInput({ jobCategory: '大工' })
    expect('error' in result).toBe(false)
    expect((result as { jobCategory: string }).jobCategory).toBe('大工')
  })

  it('accepts qualifications only', () => {
    const result = validateUpdateProfileInput({ qualifications: ['一級建築士'] })
    expect('error' in result).toBe(false)
    expect((result as { qualifications: string[] }).qualifications).toEqual(['一級建築士'])
  })

  it('accepts all fields together', () => {
    const result = validateUpdateProfileInput({
      displayName: '山田 太郎',
      jobCategory: '大工',
      qualifications: ['一級建築士', '電気工事士'],
    })
    expect('error' in result).toBe(false)
    const r = result as { displayName: string; jobCategory: string; qualifications: string[] }
    expect(r.displayName).toBe('山田 太郎')
    expect(r.jobCategory).toBe('大工')
    expect(r.qualifications).toEqual(['一級建築士', '電気工事士'])
  })

  it('trims whitespace from displayName', () => {
    const result = validateUpdateProfileInput({ displayName: '  山田  ' })
    expect((result as { displayName: string }).displayName).toBe('山田')
  })

  it('trims whitespace from jobCategory', () => {
    const result = validateUpdateProfileInput({ jobCategory: '  大工  ' })
    expect((result as { jobCategory: string }).jobCategory).toBe('大工')
  })

  it('trims whitespace from qualification elements', () => {
    const result = validateUpdateProfileInput({ qualifications: ['  一級建築士  '] })
    expect((result as { qualifications: string[] }).qualifications).toEqual(['一級建築士'])
  })

  // --- jobCategory null/empty → null (クリア操作) ---
  it('accepts jobCategory as null (clear operation)', () => {
    const result = validateUpdateProfileInput({ jobCategory: null })
    expect('error' in result).toBe(false)
    expect((result as { jobCategory: null }).jobCategory).toBeNull()
  })

  it('converts empty string jobCategory to null after trim', () => {
    const result = validateUpdateProfileInput({ jobCategory: '   ' })
    expect('error' in result).toBe(false)
    expect((result as { jobCategory: null }).jobCategory).toBeNull()
  })

  // --- qualifications 正常系 ---
  it('accepts empty qualifications array (clear all)', () => {
    const result = validateUpdateProfileInput({ qualifications: [] })
    expect('error' in result).toBe(false)
    expect((result as { qualifications: string[] }).qualifications).toEqual([])
  })

  it('removes empty string elements from qualifications', () => {
    const result = validateUpdateProfileInput({ qualifications: ['一級建築士', '', '  ', '電気工事士'] })
    expect((result as { qualifications: string[] }).qualifications).toEqual(['一級建築士', '電気工事士'])
  })

  it('removes duplicate qualifications preserving order', () => {
    const result = validateUpdateProfileInput({
      qualifications: ['一級建築士', '電気工事士', '一級建築士'],
    })
    expect((result as { qualifications: string[] }).qualifications).toEqual(['一級建築士', '電気工事士'])
  })

  it('returns empty array when all qualifications are empty after trim', () => {
    const result = validateUpdateProfileInput({ qualifications: ['', '  ', ''] })
    expect((result as { qualifications: string[] }).qualifications).toEqual([])
  })

  // --- 異常系 ---
  it('rejects null body', () => {
    const result = validateUpdateProfileInput(null)
    expect('error' in result).toBe(true)
  })

  it('rejects non-object body', () => {
    const result = validateUpdateProfileInput('string')
    expect('error' in result).toBe(true)
  })

  it('rejects empty object (no valid fields)', () => {
    const result = validateUpdateProfileInput({})
    expect('error' in result).toBe(true)
    expect((result as { error: string }).error).toContain('At least one field')
  })

  it('rejects displayName as empty string', () => {
    const result = validateUpdateProfileInput({ displayName: '' })
    expect('error' in result).toBe(true)
  })

  it('rejects displayName as whitespace only', () => {
    const result = validateUpdateProfileInput({ displayName: '   ' })
    expect('error' in result).toBe(true)
  })

  it('rejects displayName exceeding 100 characters', () => {
    const result = validateUpdateProfileInput({ displayName: 'a'.repeat(101) })
    expect('error' in result).toBe(true)
    expect((result as { error: string }).error).toContain('100')
  })

  it('rejects displayName of non-string type', () => {
    const result = validateUpdateProfileInput({ displayName: 123 })
    expect('error' in result).toBe(true)
  })

  it('rejects jobCategory exceeding 100 characters', () => {
    const result = validateUpdateProfileInput({ jobCategory: 'a'.repeat(101) })
    expect('error' in result).toBe(true)
  })

  it('rejects jobCategory of non-string type (not null)', () => {
    const result = validateUpdateProfileInput({ jobCategory: 123 })
    expect('error' in result).toBe(true)
  })

  it('rejects qualifications of non-array type', () => {
    const result = validateUpdateProfileInput({ qualifications: 'string' })
    expect('error' in result).toBe(true)
  })

  it('rejects qualification element exceeding 100 characters', () => {
    const result = validateUpdateProfileInput({ qualifications: ['a'.repeat(101)] })
    expect('error' in result).toBe(true)
    expect((result as { error: string }).error).toContain('100')
  })

  it('rejects qualifications exceeding 50 items (after dedup/trim)', () => {
    const quals = Array.from({ length: 51 }, (_, i) => `資格${i + 1}`)
    const result = validateUpdateProfileInput({ qualifications: quals })
    expect('error' in result).toBe(true)
    expect((result as { error: string }).error).toContain('50')
  })

  it('rejects non-string elements in qualifications', () => {
    const result = validateUpdateProfileInput({ qualifications: [123] })
    expect('error' in result).toBe(true)
  })

  // --- 不正フィールドの除去 ---
  it('silently ignores disallowed fields (company_id, role, phone_number)', () => {
    const result = validateUpdateProfileInput({
      displayName: '山田 太郎',
      company_id: 'hacked',
      companyId: 'hacked2',
      role: 'admin',
      phone_number: '09099999999',
      phoneNumber: '09099999999',
      id: 'hacked-id',
    })
    expect('error' in result).toBe(false)
    const r = result as Record<string, unknown>
    expect(r.displayName).toBe('山田 太郎')
    expect('company_id' in r).toBe(false)
    expect('companyId' in r).toBe(false)
    expect('role' in r).toBe(false)
    expect('phone_number' in r).toBe(false)
    expect('phoneNumber' in r).toBe(false)
    expect('id' in r).toBe(false)
  })

  it('rejects when only disallowed fields are provided', () => {
    const result = validateUpdateProfileInput({ role: 'admin', company_id: '123' })
    expect('error' in result).toBe(true)
    expect((result as { error: string }).error).toContain('At least one field')
  })
})

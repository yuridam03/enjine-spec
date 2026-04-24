import { describe, it, expect } from 'vitest'
import {
  validateCreateProjectInput,
  validateUpdateProjectInput,
} from '@/lib/projects/validation'

// --- Test data ---
const validCreateBody = {
  title: '外壁塗装工事',
  description: '3階建てビルの外壁塗装作業。足場組立含む。',
  requiredJobCategories: ['塗装工', '足場工'],
  requiredHeadcount: 5,
  location: '東京都新宿区西新宿1-1-1',
  startDate: '2026-04-01',
  endDate: '2026-04-30',
  compensation: '日給18,000円〜25,000円',
  requiredQualifications: ['足場の組立て等作業主任者'],
  requiredExperienceYears: 3,
}

describe('validateCreateProjectInput', () => {
  it('accepts valid input with all fields', () => {
    const result = validateCreateProjectInput(validCreateBody)
    expect(result).not.toHaveProperty('error')
    expect(result).toMatchObject({
      title: '外壁塗装工事',
      description: '3階建てビルの外壁塗装作業。足場組立含む。',
      requiredJobCategories: ['塗装工', '足場工'],
      requiredHeadcount: 5,
      location: '東京都新宿区西新宿1-1-1',
      startDate: '2026-04-01',
      endDate: '2026-04-30',
      compensation: '日給18,000円〜25,000円',
      requiredQualifications: ['足場の組立て等作業主任者'],
      requiredExperienceYears: 3,
    })
  })

  it('accepts valid input without optional fields', () => {
    const result = validateCreateProjectInput({
      title: validCreateBody.title,
      description: validCreateBody.description,
      requiredJobCategories: ['塗装工'],
      requiredHeadcount: validCreateBody.requiredHeadcount,
      location: validCreateBody.location,
      startDate: validCreateBody.startDate,
      endDate: validCreateBody.endDate,
      compensation: validCreateBody.compensation,
    })
    expect(result).not.toHaveProperty('error')
    expect(result).toMatchObject({
      title: '外壁塗装工事',
      requiredHeadcount: 5,
    })
  })

  it('rejects empty requiredJobCategories on submit', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredJobCategories: [],
    })
    expect(result).toEqual({ error: 'requiredJobCategories is required' })
  })

  it('rejects missing requiredJobCategories on submit', () => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { requiredJobCategories, ...body } = validCreateBody
    const result = validateCreateProjectInput(body)
    expect(result).toEqual({ error: 'requiredJobCategories is required' })
  })

  it('rejects null body', () => {
    const result = validateCreateProjectInput(null)
    expect(result).toHaveProperty('error')
  })

  it('rejects non-object body', () => {
    const result = validateCreateProjectInput('string')
    expect(result).toHaveProperty('error')
  })

  // Required field checks
  it('rejects missing title', () => {
    const result = validateCreateProjectInput({
      description: 'desc', requiredHeadcount: 1, location: 'loc',
      startDate: '2026-04-01', endDate: '2026-04-30', compensation: 'comp',
    })
    expect(result).toEqual({ error: 'title must be a string' })
  })

  it('rejects missing description', () => {
    const result = validateCreateProjectInput({
      title: 'title', requiredHeadcount: 1, location: 'loc',
      startDate: '2026-04-01', endDate: '2026-04-30', compensation: 'comp',
    })
    expect(result).toEqual({ error: 'description must be a string' })
  })

  it('rejects missing requiredHeadcount', () => {
    const result = validateCreateProjectInput({
      title: 'title', description: 'desc', location: 'loc',
      startDate: '2026-04-01', endDate: '2026-04-30', compensation: 'comp',
    })
    expect(result).toEqual({ error: 'requiredHeadcount must be an integer >= 1' })
  })

  it('rejects missing location', () => {
    const result = validateCreateProjectInput({
      title: 'title', description: 'desc', requiredHeadcount: 1,
      startDate: '2026-04-01', endDate: '2026-04-30', compensation: 'comp',
    })
    expect(result).toEqual({ error: 'location must be a string' })
  })

  it('rejects missing startDate', () => {
    const result = validateCreateProjectInput({
      title: 'title', description: 'desc', requiredHeadcount: 1,
      location: 'loc', endDate: '2026-04-30', compensation: 'comp',
    })
    expect(result).toEqual({ error: 'startDate must be in YYYY-MM-DD format' })
  })

  it('rejects missing endDate', () => {
    const result = validateCreateProjectInput({
      title: 'title', description: 'desc', requiredHeadcount: 1,
      location: 'loc', startDate: '2026-04-01', compensation: 'comp',
    })
    expect(result).toEqual({ error: 'endDate must be in YYYY-MM-DD format' })
  })

  it('rejects missing compensation', () => {
    const result = validateCreateProjectInput({
      title: 'title', description: 'desc', requiredHeadcount: 1,
      location: 'loc', startDate: '2026-04-01', endDate: '2026-04-30',
    })
    expect(result).toEqual({ error: 'compensation must be a string' })
  })

  // String length checks
  it('rejects title over 200 chars', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      title: 'あ'.repeat(201),
    })
    expect(result).toEqual({ error: 'title must be 200 characters or less' })
  })

  it('rejects description over 5000 chars', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      description: 'あ'.repeat(5001),
    })
    expect(result).toEqual({ error: 'description must be 5000 characters or less' })
  })

  it('rejects location over 500 chars', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      location: 'あ'.repeat(501),
    })
    expect(result).toEqual({ error: 'location must be 500 characters or less' })
  })

  it('rejects compensation over 1000 chars', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      compensation: 'あ'.repeat(1001),
    })
    expect(result).toEqual({ error: 'compensation must be 1000 characters or less' })
  })

  // Type checks
  it('rejects non-string title', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      title: 123,
    })
    expect(result).toEqual({ error: 'title must be a string' })
  })

  it('rejects non-number requiredHeadcount', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredHeadcount: 'five',
    })
    expect(result).toEqual({ error: 'requiredHeadcount must be an integer >= 1' })
  })

  it('rejects zero requiredHeadcount', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredHeadcount: 0,
    })
    expect(result).toEqual({ error: 'requiredHeadcount must be an integer >= 1' })
  })

  it('rejects negative requiredHeadcount', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredHeadcount: -1,
    })
    expect(result).toEqual({ error: 'requiredHeadcount must be an integer >= 1' })
  })

  it('rejects float requiredHeadcount', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredHeadcount: 1.5,
    })
    expect(result).toEqual({ error: 'requiredHeadcount must be an integer >= 1' })
  })

  // Date format checks
  it('rejects invalid startDate format', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      startDate: '2026/04/01',
    })
    expect(result).toEqual({ error: 'startDate must be in YYYY-MM-DD format' })
  })

  it('rejects invalid endDate format', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      endDate: 'April 30, 2026',
    })
    expect(result).toEqual({ error: 'endDate must be in YYYY-MM-DD format' })
  })

  it('rejects endDate before startDate', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      startDate: '2026-05-01',
      endDate: '2026-04-30',
    })
    expect(result).toEqual({ error: 'endDate must be on or after startDate' })
  })

  it('accepts endDate equal to startDate', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      startDate: '2026-04-01',
      endDate: '2026-04-01',
    })
    expect(result).not.toHaveProperty('error')
  })

  // Array field checks
  it('rejects non-array requiredJobCategories', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredJobCategories: '塗装工',
    })
    expect(result).toEqual({ error: 'requiredJobCategories must be an array of strings' })
  })

  it('rejects requiredJobCategories with empty string element', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredJobCategories: ['塗装工', ''],
    })
    expect(result).toEqual({ error: 'requiredJobCategories elements must not be empty' })
  })

  it('rejects requiredJobCategories element over 100 chars', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredJobCategories: ['あ'.repeat(101)],
    })
    expect(result).toEqual({ error: 'requiredJobCategories elements must be 100 characters or less' })
  })

  it('rejects requiredJobCategories with over 20 elements', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredJobCategories: Array.from({ length: 21 }, (_, i) => `職種${i}`),
    })
    expect(result).toEqual({ error: 'requiredJobCategories must have 20 or fewer elements' })
  })

  it('rejects empty array requiredJobCategories on submit', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredJobCategories: [],
    })
    expect(result).toEqual({ error: 'requiredJobCategories is required' })
  })

  it('rejects non-array requiredQualifications', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredQualifications: 123,
    })
    expect(result).toEqual({ error: 'requiredQualifications must be an array of strings' })
  })

  it('rejects requiredQualifications with over 20 elements', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredQualifications: Array.from({ length: 21 }, (_, i) => `資格${i}`),
    })
    expect(result).toEqual({ error: 'requiredQualifications must have 20 or fewer elements' })
  })

  // requiredExperienceYears checks
  it('rejects negative requiredExperienceYears', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredExperienceYears: -1,
    })
    expect(result).toEqual({ error: 'requiredExperienceYears must be an integer >= 0' })
  })

  it('rejects float requiredExperienceYears', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredExperienceYears: 1.5,
    })
    expect(result).toEqual({ error: 'requiredExperienceYears must be an integer >= 0' })
  })

  it('accepts zero requiredExperienceYears', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      requiredExperienceYears: 0,
    })
    expect(result).not.toHaveProperty('error')
  })

  it('trims string fields', () => {
    const result = validateCreateProjectInput({
      ...validCreateBody,
      title: '  外壁塗装工事  ',
      location: '  東京都  ',
    })
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.title).toBe('外壁塗装工事')
      expect(result.location).toBe('東京都')
    }
  })

  // --- Draft mode (isDraft=true) ---
  it('draft: accepts title only', () => {
    const result = validateCreateProjectInput({ title: '下書き案件' }, true)
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.title).toBe('下書き案件')
    }
  })

  it('draft: rejects missing title', () => {
    const result = validateCreateProjectInput({}, true)
    expect(result).toHaveProperty('error')
  })

  it('draft: rejects empty title', () => {
    const result = validateCreateProjectInput({ title: '   ' }, true)
    expect(result).toHaveProperty('error')
  })

  it('draft: still validates title length', () => {
    const result = validateCreateProjectInput({ title: 'あ'.repeat(201) }, true)
    expect(result).toEqual({ error: 'title must be 200 characters or less' })
  })

  it('draft: accepts optional fields when provided', () => {
    const result = validateCreateProjectInput({
      title: '下書き',
      description: '説明文',
      location: '東京都',
    }, true)
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.title).toBe('下書き')
      expect(result.description).toBe('説明文')
      expect(result.location).toBe('東京都')
    }
  })

  it('draft: validates provided optional fields for format', () => {
    const result = validateCreateProjectInput({
      title: '下書き',
      startDate: 'invalid-date',
    }, true)
    expect(result).toEqual({ error: 'startDate must be in YYYY-MM-DD format' })
  })

  it('draft: validates provided headcount', () => {
    const result = validateCreateProjectInput({
      title: '下書き',
      requiredHeadcount: 0,
    }, true)
    expect(result).toEqual({ error: 'requiredHeadcount must be an integer >= 1' })
  })

  it('draft: validates endDate >= startDate when both provided', () => {
    const result = validateCreateProjectInput({
      title: '下書き',
      startDate: '2026-05-01',
      endDate: '2026-04-30',
    }, true)
    expect(result).toEqual({ error: 'endDate must be on or after startDate' })
  })

  it('draft: ignores empty string description', () => {
    const result = validateCreateProjectInput({
      title: '下書き',
      description: '',
    }, true)
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.description).toBeUndefined()
    }
  })

  it('draft: ignores empty string location', () => {
    const result = validateCreateProjectInput({
      title: '下書き',
      location: '   ',
    }, true)
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.location).toBeUndefined()
    }
  })
})

describe('validateUpdateProjectInput', () => {
  it('accepts partial update with single field', () => {
    const result = validateUpdateProjectInput({ title: '新しいタイトル' })
    expect(result).not.toHaveProperty('error')
    expect(result).toMatchObject({ title: '新しいタイトル' })
  })

  it('accepts multiple fields', () => {
    const result = validateUpdateProjectInput({
      title: '新しいタイトル',
      description: '新しい説明',
    })
    expect(result).not.toHaveProperty('error')
  })

  it('rejects empty body', () => {
    const result = validateUpdateProjectInput({})
    expect(result).toEqual({ error: 'At least one field is required for update' })
  })

  it('rejects null body', () => {
    const result = validateUpdateProjectInput(null)
    expect(result).toHaveProperty('error')
  })

  it('accepts status=closed', () => {
    const result = validateUpdateProjectInput({ status: 'closed' })
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.status).toBe('closed')
    }
  })

  it('ignores invalid status values', () => {
    const result = validateUpdateProjectInput({ status: 'published', title: 'test' })
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.status).toBeUndefined()
      expect(result.title).toBe('test')
    }
  })

  it('rejects body with only invalid status (no other fields)', () => {
    const result = validateUpdateProjectInput({ status: 'published' })
    expect(result).toEqual({ error: 'At least one field is required for update' })
  })

  it('ignores disallowed fields (companyId, createdByUserId, rejectionReason)', () => {
    const result = validateUpdateProjectInput({
      title: '新タイトル',
      companyId: 'cmp_HACK000000000000000001',
      createdByUserId: 'usr_HACK000000000000000001',
      rejectionReason: 'ハック',
    })
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.title).toBe('新タイトル')
      expect((result as Record<string, unknown>).companyId).toBeUndefined()
      expect((result as Record<string, unknown>).createdByUserId).toBeUndefined()
      expect((result as Record<string, unknown>).rejectionReason).toBeUndefined()
    }
  })

  it('validates title length in update', () => {
    const result = validateUpdateProjectInput({ title: 'あ'.repeat(201) })
    expect(result).toEqual({ error: 'title must be 200 characters or less' })
  })

  it('validates date format in update', () => {
    const result = validateUpdateProjectInput({ startDate: 'not-a-date' })
    expect(result).toEqual({ error: 'startDate must be in YYYY-MM-DD format' })
  })

  it('accepts requiredExperienceYears as null', () => {
    const result = validateUpdateProjectInput({ requiredExperienceYears: null })
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.requiredExperienceYears).toBeNull()
    }
  })

  it('accepts empty array for requiredJobCategories', () => {
    const result = validateUpdateProjectInput({ requiredJobCategories: [] })
    expect(result).not.toHaveProperty('error')
  })
})

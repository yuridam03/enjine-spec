import { describe, it, expect } from 'vitest'
import {
  validateCreateJobPostingInput,
  validateUpdateJobPostingInput,
  validateSubmitJobPosting,
} from '@/lib/job-postings/validation'

// --- Valid full body for submit (all required fields) ---
const validFullBody = {
  title: 'フロントエンドエンジニア募集',
  description: 'Reactを使ったWebアプリ開発。経験者優遇。',
  state: '東京都',
  city: '渋谷区',
  salary: '月給300,000円〜500,000円',
  jobType: 'full_time',
  benefits: '交通費支給、社保完備',
  insurance: '健康保険、厚生年金、雇用保険、労災保険',
  preventSmoke: '屋内全面禁煙',
  workingHours: '9:00〜18:00（休憩1時間）',
  holiday: '土日祝、年末年始',
  contractPeriod: '期間の定めなし',
}

describe('validateCreateJobPostingInput', () => {
  // === Draft mode (isDraft=true): title only required ===
  describe('draft mode', () => {
    it('accepts title only', () => {
      const result = validateCreateJobPostingInput({ title: '下書き求人' }, true)
      expect(result).not.toHaveProperty('error')
      if (!('error' in result)) {
        expect(result.title).toBe('下書き求人')
      }
    })

    it('rejects missing title', () => {
      const result = validateCreateJobPostingInput({}, true)
      expect(result).toHaveProperty('error')
    })

    it('rejects empty title', () => {
      const result = validateCreateJobPostingInput({ title: '   ' }, true)
      expect(result).toHaveProperty('error')
    })

    it('rejects title over 200 chars', () => {
      const result = validateCreateJobPostingInput({ title: 'あ'.repeat(201) }, true)
      expect(result).toEqual({ error: 'title must be 200 characters or less' })
    })

    it('accepts optional fields when provided in draft', () => {
      const result = validateCreateJobPostingInput({
        title: '下書き',
        description: '説明文',
        state: '東京都',
        city: '渋谷区',
      }, true)
      expect(result).not.toHaveProperty('error')
      if (!('error' in result)) {
        expect(result.description).toBe('説明文')
        expect(result.state).toBe('東京都')
        expect(result.city).toBe('渋谷区')
      }
    })

    it('validates provided optional fields for format in draft', () => {
      const result = validateCreateJobPostingInput({
        title: '下書き',
        jobType: 'invalid_type',
      }, true)
      expect(result).toEqual({ error: 'jobType must be one of: full_time, contract, dispatch, part_time, freelance' })
    })

    it('validates headcount when provided in draft', () => {
      const result = validateCreateJobPostingInput({
        title: '下書き',
        headcount: 0,
      }, true)
      expect(result).toEqual({ error: 'headcount must be a positive integer' })
    })

    it('validates imageUrls max count in draft', () => {
      const result = validateCreateJobPostingInput({
        title: '下書き',
        imageUrls: Array.from({ length: 7 }, (_, i) => `https://example.com/img${i}.jpg`),
      }, true)
      expect(result).toEqual({ error: 'imageUrls must have 6 or fewer elements' })
    })

    it('rejects non-string optional field in draft', () => {
      const result = validateCreateJobPostingInput({
        title: '下書き',
        description: 123,
      }, true)
      expect(result).toEqual({ error: 'description must be a string' })
    })

    it('ignores empty string description in draft', () => {
      const result = validateCreateJobPostingInput({
        title: '下書き',
        description: '',
      }, true)
      expect(result).not.toHaveProperty('error')
      if (!('error' in result)) {
        expect(result.description).toBeUndefined()
      }
    })
  })

  // === Submit mode (isDraft=false): all required fields ===
  describe('submit mode', () => {
    it('accepts valid full body', () => {
      const result = validateCreateJobPostingInput(validFullBody)
      expect(result).not.toHaveProperty('error')
      expect(result).toMatchObject({
        title: 'フロントエンドエンジニア募集',
        description: 'Reactを使ったWebアプリ開発。経験者優遇。',
        state: '東京都',
        city: '渋谷区',
        salary: '月給300,000円〜500,000円',
        jobType: 'full_time',
      })
    })

    it('rejects missing description', () => {
      const { description, ...body } = validFullBody
      void description
      const result = validateCreateJobPostingInput(body)
      expect(result).toEqual({ error: 'description must be a string' })
    })

    it('rejects missing state', () => {
      const { state, ...body } = validFullBody
      void state
      const result = validateCreateJobPostingInput(body)
      expect(result).toEqual({ error: 'state must be a string' })
    })

    it('rejects missing city', () => {
      const { city, ...body } = validFullBody
      void city
      const result = validateCreateJobPostingInput(body)
      expect(result).toEqual({ error: 'city must be a string' })
    })

    it('rejects missing salary', () => {
      const { salary, ...body } = validFullBody
      void salary
      const result = validateCreateJobPostingInput(body)
      expect(result).toEqual({ error: 'salary must be a string' })
    })

    it('rejects missing jobType', () => {
      const { jobType, ...body } = validFullBody
      void jobType
      const result = validateCreateJobPostingInput(body)
      expect(result).toEqual({ error: 'jobType must be one of: full_time, contract, dispatch, part_time, freelance' })
    })

    it('rejects invalid jobType', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, jobType: 'intern' })
      expect(result).toEqual({ error: 'jobType must be one of: full_time, contract, dispatch, part_time, freelance' })
    })

    it('rejects missing benefits', () => {
      const { benefits, ...body } = validFullBody
      void benefits
      const result = validateCreateJobPostingInput(body)
      expect(result).toEqual({ error: 'benefits must be a string' })
    })

    it('rejects missing insurance', () => {
      const { insurance, ...body } = validFullBody
      void insurance
      const result = validateCreateJobPostingInput(body)
      expect(result).toEqual({ error: 'insurance must be a string' })
    })

    it('rejects missing preventSmoke', () => {
      const { preventSmoke, ...body } = validFullBody
      void preventSmoke
      const result = validateCreateJobPostingInput(body)
      expect(result).toEqual({ error: 'preventSmoke must be a string' })
    })

    it('rejects missing workingHours', () => {
      const { workingHours, ...body } = validFullBody
      void workingHours
      const result = validateCreateJobPostingInput(body)
      expect(result).toEqual({ error: 'workingHours must be a string' })
    })

    it('rejects missing holiday', () => {
      const { holiday, ...body } = validFullBody
      void holiday
      const result = validateCreateJobPostingInput(body)
      expect(result).toEqual({ error: 'holiday must be a string' })
    })

    it('rejects missing contractPeriod', () => {
      const { contractPeriod, ...body } = validFullBody
      void contractPeriod
      const result = validateCreateJobPostingInput(body)
      expect(result).toEqual({ error: 'contractPeriod must be a string' })
    })
  })

  // === String length limits ===
  describe('string length limits', () => {
    it('rejects description over 5000 chars', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, description: 'あ'.repeat(5001) })
      expect(result).toEqual({ error: 'description must be 5000 characters or less' })
    })

    it('rejects state over 1000 chars', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, state: 'あ'.repeat(1001) })
      expect(result).toEqual({ error: 'state must be 1000 characters or less' })
    })

    it('rejects salary over 1000 chars', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, salary: 'あ'.repeat(1001) })
      expect(result).toEqual({ error: 'salary must be 1000 characters or less' })
    })
  })

  // === Type checks ===
  describe('type checks', () => {
    it('rejects null body', () => {
      const result = validateCreateJobPostingInput(null)
      expect(result).toHaveProperty('error')
    })

    it('rejects non-object body', () => {
      const result = validateCreateJobPostingInput('string')
      expect(result).toHaveProperty('error')
    })

    it('rejects non-string title', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, title: 123 })
      expect(result).toEqual({ error: 'title must be a string' })
    })

    it('rejects non-number headcount', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, headcount: 'three' })
      expect(result).toEqual({ error: 'headcount must be a positive integer' })
    })

    it('rejects negative headcount', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, headcount: -1 })
      expect(result).toEqual({ error: 'headcount must be a positive integer' })
    })

    it('rejects float headcount', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, headcount: 1.5 })
      expect(result).toEqual({ error: 'headcount must be a positive integer' })
    })

    it('accepts valid headcount', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, headcount: 5 })
      expect(result).not.toHaveProperty('error')
      if (!('error' in result)) {
        expect(result.headcount).toBe(5)
      }
    })
  })

  // === Optional fields ===
  describe('optional fields', () => {
    it('rejects non-string optional field in submit mode', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, station: 123 })
      expect(result).toEqual({ error: 'station must be a string' })
    })

    it('accepts optional station', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, station: '渋谷駅' })
      expect(result).not.toHaveProperty('error')
      if (!('error' in result)) {
        expect(result.station).toBe('渋谷駅')
      }
    })

    it('accepts optional requirements', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, requirements: '実務経験3年以上' })
      expect(result).not.toHaveProperty('error')
      if (!('error' in result)) {
        expect(result.requirements).toBe('実務経験3年以上')
      }
    })

    it('accepts optional education', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, education: '大卒以上' })
      expect(result).not.toHaveProperty('error')
    })

    it('accepts optional trialPeriod', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, trialPeriod: '3ヶ月' })
      expect(result).not.toHaveProperty('error')
    })

    it('accepts optional businessContents', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, businessContents: 'Web開発事業' })
      expect(result).not.toHaveProperty('error')
    })

    it('accepts optional jobInformation', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, jobInformation: '働きやすい環境' })
      expect(result).not.toHaveProperty('error')
    })

    it('accepts valid imageUrls (up to 6)', () => {
      const result = validateCreateJobPostingInput({
        ...validFullBody,
        imageUrls: ['https://example.com/img1.jpg', 'https://example.com/img2.jpg'],
      })
      expect(result).not.toHaveProperty('error')
      if (!('error' in result)) {
        expect(result.imageUrls).toHaveLength(2)
      }
    })

    it('rejects imageUrls over 6', () => {
      const result = validateCreateJobPostingInput({
        ...validFullBody,
        imageUrls: Array.from({ length: 7 }, (_, i) => `https://example.com/img${i}.jpg`),
      })
      expect(result).toEqual({ error: 'imageUrls must have 6 or fewer elements' })
    })

    it('rejects non-array imageUrls', () => {
      const result = validateCreateJobPostingInput({ ...validFullBody, imageUrls: 'url' })
      expect(result).toEqual({ error: 'imageUrls must be an array of strings' })
    })
  })

  // === Trimming ===
  it('trims string fields', () => {
    const result = validateCreateJobPostingInput({
      ...validFullBody,
      title: '  タイトル  ',
      state: '  東京都  ',
    })
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.title).toBe('タイトル')
      expect(result.state).toBe('東京都')
    }
  })
})

describe('validateUpdateJobPostingInput', () => {
  it('accepts partial update with single field', () => {
    const result = validateUpdateJobPostingInput({ title: '新しいタイトル' })
    expect(result).not.toHaveProperty('error')
    expect(result).toMatchObject({ title: '新しいタイトル' })
  })

  it('accepts multiple fields', () => {
    const result = validateUpdateJobPostingInput({
      title: '新タイトル',
      description: '新説明',
    })
    expect(result).not.toHaveProperty('error')
  })

  it('rejects empty body', () => {
    const result = validateUpdateJobPostingInput({})
    expect(result).toEqual({ error: 'At least one field is required for update' })
  })

  it('rejects null body', () => {
    const result = validateUpdateJobPostingInput(null)
    expect(result).toHaveProperty('error')
  })

  it('validates title length in update', () => {
    const result = validateUpdateJobPostingInput({ title: 'あ'.repeat(201) })
    expect(result).toEqual({ error: 'title must be 200 characters or less' })
  })

  it('validates jobType in update', () => {
    const result = validateUpdateJobPostingInput({ jobType: 'invalid' })
    expect(result).toEqual({ error: 'jobType must be one of: full_time, contract, dispatch, part_time, freelance' })
  })

  it('accepts valid jobType in update', () => {
    const result = validateUpdateJobPostingInput({ jobType: 'part_time' })
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.jobType).toBe('part_time')
    }
  })

  it('validates headcount in update', () => {
    const result = validateUpdateJobPostingInput({ headcount: 0 })
    expect(result).toEqual({ error: 'headcount must be a positive integer' })
  })

  it('accepts headcount as null in update', () => {
    const result = validateUpdateJobPostingInput({ headcount: null })
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.headcount).toBeNull()
    }
  })

  it('validates imageUrls in update', () => {
    const result = validateUpdateJobPostingInput({
      imageUrls: Array.from({ length: 7 }, (_, i) => `url${i}`),
    })
    expect(result).toEqual({ error: 'imageUrls must have 6 or fewer elements' })
  })

  it('accepts station as null in update', () => {
    const result = validateUpdateJobPostingInput({ station: null })
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.station).toBeNull()
    }
  })

  it('ignores disallowed fields', () => {
    const result = validateUpdateJobPostingInput({
      title: '新タイトル',
      companyId: 'cmp_HACK000000000000000001',
      referenceNumber: 'JP-HACK',
      status: 'published',
      rejectionReason: 'ハック',
    })
    expect(result).not.toHaveProperty('error')
    if (!('error' in result)) {
      expect(result.title).toBe('新タイトル')
      expect((result as Record<string, unknown>).companyId).toBeUndefined()
      expect((result as Record<string, unknown>).referenceNumber).toBeUndefined()
      expect((result as Record<string, unknown>).status).toBeUndefined()
      expect((result as Record<string, unknown>).rejectionReason).toBeUndefined()
    }
  })
})

describe('validateSubmitJobPosting', () => {
  it('passes when all required fields are present', () => {
    const row = {
      title: 'タイトル',
      description: '説明',
      state: '東京都',
      city: '渋谷区',
      salary: '月給30万円',
      job_type: 'full_time',
      benefits: '福利厚生',
      insurance: '社保完備',
      prevent_smoke: '禁煙',
      working_hours: '9:00-18:00',
      holiday: '土日祝',
      contract_period: '期間なし',
    }
    const result = validateSubmitJobPosting(row)
    expect(result).toBeNull()
  })

  it('returns error when title is empty', () => {
    const row = {
      title: '',
      description: '説明',
      state: '東京都',
      city: '渋谷区',
      salary: '月給30万円',
      job_type: 'full_time',
      benefits: '福利厚生',
      insurance: '社保完備',
      prevent_smoke: '禁煙',
      working_hours: '9:00-18:00',
      holiday: '土日祝',
      contract_period: '期間なし',
    }
    const result = validateSubmitJobPosting(row)
    expect(result).toBe('title is required for submission')
  })

  it('returns error when description is empty', () => {
    const row = {
      title: 'タイトル',
      description: '',
      state: '東京都',
      city: '渋谷区',
      salary: '月給30万円',
      job_type: 'full_time',
      benefits: '福利厚生',
      insurance: '社保完備',
      prevent_smoke: '禁煙',
      working_hours: '9:00-18:00',
      holiday: '土日祝',
      contract_period: '期間なし',
    }
    const result = validateSubmitJobPosting(row)
    expect(result).toBe('description is required for submission')
  })

  it('returns error for invalid jobType', () => {
    const row = {
      title: 'タイトル',
      description: '説明',
      state: '東京都',
      city: '渋谷区',
      salary: '月給30万円',
      job_type: 'invalid',
      benefits: '福利厚生',
      insurance: '社保完備',
      prevent_smoke: '禁煙',
      working_hours: '9:00-18:00',
      holiday: '土日祝',
      contract_period: '期間なし',
    }
    const result = validateSubmitJobPosting(row)
    expect(result).toBe('jobType must be one of: full_time, contract, dispatch, part_time, freelance')
  })
})

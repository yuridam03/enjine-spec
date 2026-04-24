// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Mock global fetch before importing client
const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

import { lookupCorporateNumber, type NTACorporateInfo } from '@/lib/nta/client'

describe('lookupCorporateNumber', () => {
  const ORIGINAL_ENV = process.env

  beforeEach(() => {
    vi.resetAllMocks()
    process.env = { ...ORIGINAL_ENV, NTA_APP_ID: 'test-app-id' }
  })

  afterEach(() => {
    process.env = ORIGINAL_ENV
  })

  const mockCorporation: NTACorporateInfo = {
    corporateNumber: '3000012010001',
    name: '株式会社テスト建設',
    furigana: 'カブシキガイシャテストケンセツ',
    kind: '301',
    prefectureName: '東京都',
    cityName: '千代田区',
    streetNumber: '霞が関1丁目2番3号',
    postCode: '1000013',
    assignmentDate: '2015-10-05',
    updateDate: '2020-01-01',
    process: '01',
    correct: '0',
    latest: '1',
  }

  it('returns corporation data for a valid corporate number', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        corporation: [mockCorporation],
        count: '1',
      }),
    })

    const result = await lookupCorporateNumber('3000012010001')

    expect(result.found).toBe(true)
    expect(result.corporation).toBeDefined()
    expect(result.corporation!.name).toBe('株式会社テスト建設')
    expect(result.corporation!.corporateNumber).toBe('3000012010001')
    expect(result.corporation!.prefectureName).toBe('東京都')

    expect(mockFetch).toHaveBeenCalledOnce()
    const calledUrl = new URL(mockFetch.mock.calls[0][0])
    expect(calledUrl.searchParams.get('id')).toBe('test-app-id')
    expect(calledUrl.searchParams.get('number')).toBe('3000012010001')
    expect(calledUrl.searchParams.get('type')).toBe('12')
  })

  it('returns found=false when corporation not found (count=0)', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ corporation: null, count: '0' }),
    })

    const result = await lookupCorporateNumber('3000012010001')
    expect(result.found).toBe(false)
    expect(result.corporation).toBeNull()
  })

  it('returns error on HTTP error response', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
    })

    const result = await lookupCorporateNumber('3000012010001')
    expect(result.found).toBe(false)
    expect(result.corporation).toBeNull()
    expect(result.error).toContain('500')
  })

  it('throws when NTA_APP_ID is not configured', async () => {
    delete process.env.NTA_APP_ID
    await expect(lookupCorporateNumber('3000012010001')).rejects.toThrow('NTA_APP_ID')
  })

  it('handles single corporation object (non-array response)', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        corporation: mockCorporation,
        count: '1',
      }),
    })

    const result = await lookupCorporateNumber('3000012010001')
    expect(result.found).toBe(true)
    expect(result.corporation!.name).toBe('株式会社テスト建設')
  })

  it('returns error on fetch exception (timeout/network)', async () => {
    mockFetch.mockRejectedValueOnce(new Error('fetch failed'))

    const result = await lookupCorporateNumber('3000012010001')
    expect(result.found).toBe(false)
    expect(result.error).toContain('fetch failed')
  })
})

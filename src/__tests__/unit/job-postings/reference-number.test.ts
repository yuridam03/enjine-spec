/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// --- Supabase mock ---
const mockSelectResult: { data: unknown; error: unknown } = { data: [], error: null }

const mockMaybeSingle = vi.fn(() => Promise.resolve(mockSelectResult))
const mockLimit = vi.fn(() => ({ maybeSingle: mockMaybeSingle }))
const mockOrder = vi.fn(() => ({ limit: mockLimit }))
const mockLike = vi.fn(() => ({ order: mockOrder }))
const mockSelect = vi.fn(() => ({ like: mockLike }))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => ({
      select: mockSelect,
    }),
  }),
}))

const { generateReferenceNumber } = await import('@/lib/job-postings/reference-number')

describe('generateReferenceNumber', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('generates JP-YYYYMMDD-00001 format for first job of the day', async () => {
    // No existing reference numbers for today
    mockMaybeSingle.mockResolvedValueOnce({ data: null, error: null })

    const result = await generateReferenceNumber()

    // Verify format: JP-YYYYMMDD-XXXXX
    expect(result).toMatch(/^JP-\d{8}-\d{5}$/)
    // First of the day should be 00001
    expect(result).toMatch(/-00001$/)
  })

  it('increments from the latest reference number of the day', async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: { reference_number: 'JP-20260314-00003' },
      error: null,
    })

    const result = await generateReferenceNumber()

    expect(result).toMatch(/^JP-\d{8}-00004$/)
  })

  it('uses JST date (Asia/Tokyo)', async () => {
    mockMaybeSingle.mockResolvedValueOnce({ data: null, error: null })

    const result = await generateReferenceNumber()

    // Get today's JST date
    const jstDate = new Date().toLocaleDateString('ja-JP', {
      timeZone: 'Asia/Tokyo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).replace(/\//g, '')

    expect(result).toBe(`JP-${jstDate}-00001`)
  })

  it('queries with correct LIKE prefix for today', async () => {
    mockMaybeSingle.mockResolvedValueOnce({ data: null, error: null })

    await generateReferenceNumber()

    // Verify the query used LIKE with today's date prefix
    expect(mockSelect).toHaveBeenCalledWith('reference_number')
    expect(mockLike).toHaveBeenCalledWith(
      'reference_number',
      expect.stringMatching(/^JP-\d{8}-%$/)
    )
    expect(mockOrder).toHaveBeenCalledWith('reference_number', { ascending: false })
    expect(mockLimit).toHaveBeenCalledWith(1)
  })

  it('pads sequence number to 5 digits', async () => {
    mockMaybeSingle.mockResolvedValueOnce({
      data: { reference_number: 'JP-20260314-00099' },
      error: null,
    })

    const result = await generateReferenceNumber()
    expect(result).toMatch(/-00100$/)
  })
})

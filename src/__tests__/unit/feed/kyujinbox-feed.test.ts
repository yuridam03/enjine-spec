// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest'

// --- Mocks ---

// Queue-based Supabase mock
let resolveQueue: Array<{ data: unknown; error: unknown }> = []
let resolveIndex = 0

function queueResponse(resp: { data: unknown; error: unknown }) {
  resolveQueue.push(resp)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockSupabaseChain: any = {}
const chainMethods = [
  'from', 'select', 'eq', 'neq', 'ilike', 'or', 'order',
  'update', 'insert', 'gt', 'lt', 'gte', 'lte', 'limit', 'in',
]
chainMethods.forEach((method) => {
  mockSupabaseChain[method] = vi.fn(() => mockSupabaseChain)
})

mockSupabaseChain.single = vi.fn(() => {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val)
})

mockSupabaseChain.maybeSingle = vi.fn(() => {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val)
})

mockSupabaseChain.then = function (
  resolve: (v: unknown) => unknown,
  reject?: (e: unknown) => unknown
) {
  const val = resolveQueue[resolveIndex++] ?? { data: null, error: null }
  return Promise.resolve(val).then(resolve, reject)
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => mockSupabaseChain,
}))

// --- Imports (after mocks) ---

import {
  escapeXml,
  stripHtml,
  stripControlChars,
  mapJobType,
  generateKyujinBoxFeed,
} from '@/lib/feed/kyujinbox'

// --- Test data ---

const mockPublishedJobRow = {
  id: 'jpst_TEST000000000000000001',
  company_id: 'comp_TEST000000000000000001',
  reference_number: 'JP-000001',
  title: 'テスト求人タイトル',
  description: '仕事内容の説明テキスト',
  state: '東京都',
  city: '渋谷区',
  station: '渋谷駅',
  salary: '月給300,000円',
  job_type: 'full_time',
  benefits: '社会保険完備、交通費支給',
  insurance: '雇用保険、労災保険、健康保険、厚生年金',
  working_hours: '9:00〜18:00',
  requirements: '要普通免許',
  image_urls: ['https://storage.example.com/img1.jpg', 'https://storage.example.com/img2.jpg'],
  status: 'published',
  published_at: '2026-03-01T00:00:00Z',
  created_at: '2026-02-15T00:00:00Z',
  updated_at: '2026-03-01T00:00:00Z',
  companies: {
    id: 'comp_TEST000000000000000001',
    name: 'テスト建設株式会社',
    status: 'active',
  },
}

// --- Tests ---

describe('kyujinbox feed utilities', () => {
  describe('escapeXml', () => {
    it('should escape &, <, >, ", \'', () => {
      expect(escapeXml('A & B')).toBe('A &amp; B')
      expect(escapeXml('<tag>')).toBe('&lt;tag&gt;')
      expect(escapeXml('"quoted"')).toBe('&quot;quoted&quot;')
      expect(escapeXml("it's")).toBe('it&apos;s')
    })

    it('should handle text with multiple special characters', () => {
      expect(escapeXml('A & B < C > D "E" F\'G')).toBe(
        'A &amp; B &lt; C &gt; D &quot;E&quot; F&apos;G'
      )
    })

    it('should return empty string for empty input', () => {
      expect(escapeXml('')).toBe('')
    })
  })

  describe('stripHtml', () => {
    it('should remove HTML tags', () => {
      expect(stripHtml('<p>Hello</p>')).toBe('Hello')
      expect(stripHtml('<b>Bold</b> and <i>italic</i>')).toBe('Bold and italic')
    })

    it('should handle nested tags', () => {
      expect(stripHtml('<div><p>Nested</p></div>')).toBe('Nested')
    })

    it('should handle self-closing tags', () => {
      expect(stripHtml('Line1<br/>Line2')).toBe('Line1Line2')
    })

    it('should preserve non-HTML angle brackets', () => {
      expect(stripHtml('A < B > C')).toBe('A < B > C')
      expect(stripHtml('値は<100')).toBe('値は<100')
      expect(stripHtml('<求人>')).toBe('<求人>')
    })

    it('should return plain text unchanged', () => {
      expect(stripHtml('No HTML here')).toBe('No HTML here')
    })
  })

  describe('stripControlChars', () => {
    it('should remove XML-invalid control characters', () => {
      expect(stripControlChars('Hello\x00World')).toBe('HelloWorld')
      expect(stripControlChars('Test\x08Data')).toBe('TestData')
      expect(stripControlChars('A\x0BB\x0CC\x0ED')).toBe('ABCD')
    })

    it('should preserve allowed whitespace (tab, newline, carriage return)', () => {
      expect(stripControlChars('Hello\tWorld')).toBe('Hello\tWorld')
      expect(stripControlChars('Line1\nLine2')).toBe('Line1\nLine2')
      expect(stripControlChars('Line1\rLine2')).toBe('Line1\rLine2')
    })
  })

  describe('mapJobType', () => {
    it('should map full_time to 正社員', () => {
      expect(mapJobType('full_time')).toBe('正社員')
    })

    it('should map contract to 契約社員', () => {
      expect(mapJobType('contract')).toBe('契約社員')
    })

    it('should map dispatch to 派遣社員', () => {
      expect(mapJobType('dispatch')).toBe('派遣社員')
    })

    it('should map part_time to パート・アルバイト', () => {
      expect(mapJobType('part_time')).toBe('パート・アルバイト')
    })

    it('should map freelance to 業務委託', () => {
      expect(mapJobType('freelance')).toBe('業務委託')
    })

    it('should return undefined for unknown job type', () => {
      expect(mapJobType('unknown_type')).toBeUndefined()
    })

    it('should return undefined for null', () => {
      expect(mapJobType(null)).toBeUndefined()
    })
  })
})

describe('generateKyujinBoxFeed', () => {
  beforeEach(() => {
    resolveQueue = []
    resolveIndex = 0
    vi.clearAllMocks()
  })

  it('should generate valid XML with published job postings', async () => {
    queueResponse({ data: [mockPublishedJobRow], error: null })

    const xml = await generateKyujinBoxFeed()

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>')
    expect(xml).toContain('<jobs>')
    expect(xml).toContain('</jobs>')
    expect(xml).toContain('<publisher>エンジン</publisher>')
    expect(xml).toContain('<publisherUrl>https://enjine.app</publisherUrl>')
    expect(xml).toContain('<lastBuildDate>')
    expect(xml).toContain('+09:00</lastBuildDate>')

    // Job-level required elements
    expect(xml).toContain('<url>https://enjine.app/jobs/jpst_TEST000000000000000001</url>')
    expect(xml).toContain('<title>テスト求人タイトル</title>')
    expect(xml).toContain('<company>テスト建設株式会社</company>')
    expect(xml).toContain('<description>仕事内容の説明テキスト</description>')
    expect(xml).toContain('<postDate>2026-03-01</postDate>')
    expect(xml).toContain('<referenceNumber>JP-000001</referenceNumber>')

    // Recommended elements
    expect(xml).toContain('<jobType>正社員</jobType>')
    expect(xml).toContain('<salary>月給300,000円</salary>')
    expect(xml).toContain('<state>東京都</state>')
    expect(xml).toContain('<city>渋谷区</city>')
    expect(xml).toContain('<station>渋谷駅</station>')
    expect(xml).toContain('<experience>要普通免許</experience>')
    expect(xml).toContain('<workingHours>9:00〜18:00</workingHours>')
    expect(xml).toContain('<benefits>社会保険完備、交通費支給</benefits>')
    expect(xml).toContain('<insurance>雇用保険、労災保険、健康保険、厚生年金</insurance>')

    // Image URLs
    expect(xml).toContain('<imageUrls>')
    expect(xml).toContain('<imageUrl>https://storage.example.com/img1.jpg</imageUrl>')
    expect(xml).toContain('<imageUrl>https://storage.example.com/img2.jpg</imageUrl>')
    expect(xml).toContain('</imageUrls>')
  })

  it('should only output published job postings', async () => {
    queueResponse({ data: [mockPublishedJobRow], error: null })

    const xml = await generateKyujinBoxFeed()

    // Published job should be present
    expect(xml).toContain('jpst_TEST000000000000000001')
    // The query should have filtered by status = published
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('status', 'published')
  })

  it('should filter by active company status', async () => {
    queueResponse({ data: [mockPublishedJobRow], error: null })

    await generateKyujinBoxFeed()

    // Should filter companies.status = active via the select join
    expect(mockSupabaseChain.eq).toHaveBeenCalledWith('companies.status', 'active')
  })

  it('should generate empty feed with no published jobs', async () => {
    queueResponse({ data: [], error: null })

    const xml = await generateKyujinBoxFeed()

    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>')
    expect(xml).toContain('<jobs>')
    expect(xml).toContain('</jobs>')
    expect(xml).toContain('<publisher>エンジン</publisher>')
    expect(xml).not.toContain('<job>')
  })

  it('should escape XML special characters in text fields', async () => {
    const rowWithSpecialChars = {
      ...mockPublishedJobRow,
      title: 'A & B の求人',
      description: '"仕事内容" it\'s great',
      companies: {
        ...mockPublishedJobRow.companies,
        name: 'テスト&建設"株式会社"',
      },
    }
    queueResponse({ data: [rowWithSpecialChars], error: null })

    const xml = await generateKyujinBoxFeed()

    expect(xml).toContain('<title>A &amp; B の求人</title>')
    expect(xml).toContain('<description>&quot;仕事内容&quot; it&apos;s great</description>')
    expect(xml).toContain('<company>テスト&amp;建設&quot;株式会社&quot;</company>')
  })

  it('should strip HTML tags from description', async () => {
    const rowWithHtml = {
      ...mockPublishedJobRow,
      description: '<p>仕事内容の<b>説明</b>テキスト</p>',
    }
    queueResponse({ data: [rowWithHtml], error: null })

    const xml = await generateKyujinBoxFeed()

    expect(xml).toContain('<description>仕事内容の説明テキスト</description>')
    expect(xml).not.toContain('<p>')
    expect(xml).not.toContain('<b>')
  })

  it('should strip XML-invalid control characters', async () => {
    const rowWithControlChars = {
      ...mockPublishedJobRow,
      description: '仕事内容\x00の説明\x08テキスト',
    }
    queueResponse({ data: [rowWithControlChars], error: null })

    const xml = await generateKyujinBoxFeed()

    expect(xml).toContain('<description>仕事内容の説明テキスト</description>')
  })

  it('should map jobType values to Japanese', async () => {
    const testCases = [
      { job_type: 'full_time', expected: '正社員' },
      { job_type: 'contract', expected: '契約社員' },
      { job_type: 'dispatch', expected: '派遣社員' },
      { job_type: 'part_time', expected: 'パート・アルバイト' },
      { job_type: 'freelance', expected: '業務委託' },
    ]

    for (const tc of testCases) {
      resolveQueue = []
      resolveIndex = 0
      vi.clearAllMocks()

      const row = { ...mockPublishedJobRow, job_type: tc.job_type }
      queueResponse({ data: [row], error: null })

      const xml = await generateKyujinBoxFeed()
      expect(xml).toContain(`<jobType>${tc.expected}</jobType>`)
    }
  })

  it('should omit jobType element for unknown job type', async () => {
    const row = { ...mockPublishedJobRow, job_type: 'unknown_type' }
    queueResponse({ data: [row], error: null })

    const xml = await generateKyujinBoxFeed()

    expect(xml).not.toContain('<jobType>')
  })

  it('should contain UTF-8 encoding declaration', async () => {
    queueResponse({ data: [], error: null })

    const xml = await generateKyujinBoxFeed()

    expect(xml).toContain('encoding="UTF-8"')
  })

  it('should omit station when null', async () => {
    const row = { ...mockPublishedJobRow, station: null }
    queueResponse({ data: [row], error: null })

    const xml = await generateKyujinBoxFeed()

    expect(xml).not.toContain('<station>')
  })

  it('should omit experience when requirements is null', async () => {
    const row = { ...mockPublishedJobRow, requirements: null }
    queueResponse({ data: [row], error: null })

    const xml = await generateKyujinBoxFeed()

    expect(xml).not.toContain('<experience>')
  })

  it('should omit imageUrls when image_urls is empty array', async () => {
    const row = { ...mockPublishedJobRow, image_urls: [] }
    queueResponse({ data: [row], error: null })

    const xml = await generateKyujinBoxFeed()

    expect(xml).not.toContain('<imageUrls>')
  })

  it('should fallback to created_at when published_at is null', async () => {
    const row = { ...mockPublishedJobRow, published_at: null }
    queueResponse({ data: [row], error: null })

    const xml = await generateKyujinBoxFeed()

    // Should use created_at (2026-02-15) as fallback
    expect(xml).toContain('<postDate>2026-02-15</postDate>')
  })

  it('should exclude jobs where company data is missing (null companies)', async () => {
    const rowNoCompany = { ...mockPublishedJobRow, companies: null }
    queueResponse({ data: [rowNoCompany], error: null })

    const xml = await generateKyujinBoxFeed()

    expect(xml).not.toContain('<job>')
    expect(xml).not.toContain('jpst_TEST000000000000000001')
  })

  it('should throw error when DB query fails', async () => {
    queueResponse({ data: null, error: { message: 'DB connection error' } })

    await expect(generateKyujinBoxFeed()).rejects.toThrow('Failed to fetch job postings')
  })
})

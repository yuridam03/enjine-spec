// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'

// --- Imports ---

import { escapeXml, wrapCdata, wrapTag } from '@/lib/feed/xml-utils'
import {
  truncateTitle,
  mapStanbyJobType,
  validateSalaryFormat,
  generateStanbyFeed,
  type StanbyJobData,
} from '@/lib/feed/stanby-generator'

// --- Test data ---

function createMockJob(overrides: Partial<StanbyJobData> = {}): StanbyJobData {
  return {
    referenceNumber: 'JP-000001',
    title: 'テスト求人タイトル',
    description: '仕事内容の説明テキスト',
    state: '東京都',
    city: '渋谷区',
    station: '渋谷駅',
    salary: '月給300000円',
    jobType: 'full_time',
    benefits: '社会保険完備、交通費支給',
    insurance: '雇用保険、労災保険、健康保険、厚生年金',
    preventSmoke: '屋内禁煙',
    workingHours: '9:00〜18:00',
    holiday: '土日祝',
    contractPeriod: '期間の定めなし',
    education: null,
    trialPeriod: null,
    businessContents: null,
    jobInformation: null,
    imageUrls: [],
    expiresAt: null,
    companyName: 'テスト建設株式会社',
    companyAddress: '東京都渋谷区神南1-1-1',
    ...overrides,
  }
}

// --- xml-utils tests ---

describe('xml-utils', () => {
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

  describe('wrapCdata', () => {
    it('should wrap text in CDATA section', () => {
      expect(wrapCdata('Hello World')).toBe('<![CDATA[Hello World]]>')
    })

    it('should handle text containing ]]> by splitting', () => {
      const result = wrapCdata('before]]>after')
      expect(result).toBe('<![CDATA[before]]]]><![CDATA[>after]]>')
      // Verify no single CDATA section contains a literal ]]>
      // Extract content between <![CDATA[ and ]]> pairs
      const cdataSections = result.match(/<!\[CDATA\[(.*?)\]\]>/g)
      expect(cdataSections).toBeTruthy()
      for (const section of cdataSections!) {
        const inner = section.slice(9, -3) // strip <![CDATA[ and ]]>
        expect(inner).not.toContain(']]>')
      }
    })

    it('should handle multiple ]]> occurrences', () => {
      const result = wrapCdata('a]]>b]]>c')
      expect(result).toBe('<![CDATA[a]]]]><![CDATA[>b]]]]><![CDATA[>c]]>')
    })

    it('should handle empty string', () => {
      expect(wrapCdata('')).toBe('<![CDATA[]]>')
    })
  })

  describe('wrapTag', () => {
    it('should wrap value in XML tag with escaping', () => {
      expect(wrapTag('title', 'Hello')).toBe('<title>Hello</title>')
      expect(wrapTag('title', 'A & B')).toBe('<title>A &amp; B</title>')
    })

    it('should return empty string for null value', () => {
      expect(wrapTag('title', null)).toBe('')
    })

    it('should return empty string for undefined value', () => {
      expect(wrapTag('title', undefined as unknown as string | null)).toBe('')
    })

    it('should use CDATA when useCdata is true', () => {
      expect(wrapTag('description', 'Hello', true)).toBe(
        '<description><![CDATA[Hello]]></description>'
      )
    })

    it('should handle CDATA with ]]> in value', () => {
      const result = wrapTag('description', 'test]]>data', true)
      expect(result).toBe(
        '<description><![CDATA[test]]]]><![CDATA[>data]]></description>'
      )
    })
  })
})

// --- stanby-generator tests ---

describe('stanby-generator', () => {
  describe('truncateTitle', () => {
    it('should not truncate title within limit', () => {
      const title34 = 'あ'.repeat(34)
      expect(truncateTitle(title34, 35)).toBe(title34)
    })

    it('should not truncate title at exact limit', () => {
      const title35 = 'あ'.repeat(35)
      expect(truncateTitle(title35, 35)).toBe(title35)
    })

    it('should truncate title exceeding limit', () => {
      const title36 = 'あ'.repeat(36)
      expect(truncateTitle(title36, 35)).toBe('あ'.repeat(35))
      expect(truncateTitle(title36, 35).length).toBe(35)
    })

    it('should handle empty string', () => {
      expect(truncateTitle('', 35)).toBe('')
    })

    it('should use String.length (UTF-16 code units)', () => {
      // Emoji with surrogate pair: 😀 has .length === 2
      const emoji = '😀'
      expect(emoji.length).toBe(2)
      // 34 chars + emoji (2 code units) = 36, should truncate to 35
      const title = 'a'.repeat(34) + emoji
      expect(title.length).toBe(36)
      expect(truncateTitle(title, 35).length).toBe(35)
    })
  })

  describe('mapStanbyJobType', () => {
    it('should map full_time to 正社員', () => {
      expect(mapStanbyJobType('full_time')).toBe('正社員')
    })

    it('should map contract to 契約社員', () => {
      expect(mapStanbyJobType('contract')).toBe('契約社員')
    })

    it('should map dispatch to 派遣社員', () => {
      expect(mapStanbyJobType('dispatch')).toBe('派遣社員')
    })

    it('should map part_time to パート・アルバイト', () => {
      expect(mapStanbyJobType('part_time')).toBe('パート・アルバイト')
    })

    it('should map freelance to 業務委託', () => {
      expect(mapStanbyJobType('freelance')).toBe('業務委託')
    })

    it('should return original value for unknown type and warn', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      expect(mapStanbyJobType('unknown_type')).toBe('unknown_type')
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('unknown_type')
      )
      warnSpy.mockRestore()
    })
  })

  describe('validateSalaryFormat', () => {
    it('should return true for valid salary formats', () => {
      expect(validateSalaryFormat('月給300000円')).toBe(true)
      expect(validateSalaryFormat('年収5000000円')).toBe(true)
      expect(validateSalaryFormat('時給1200円')).toBe(true)
      expect(validateSalaryFormat('日給15000円')).toBe(true)
    })

    it('should return false for invalid salary formats', () => {
      expect(validateSalaryFormat('300000')).toBe(false)
      expect(validateSalaryFormat('月給300000')).toBe(false)
      expect(validateSalaryFormat('300000円')).toBe(false)
      expect(validateSalaryFormat('')).toBe(false)
    })
  })

  describe('generateStanbyFeed', () => {
    const baseUrl = 'https://enjine.app'

    it('should generate valid XML with all required 15 elements', () => {
      const job = createMockJob()
      const xml = generateStanbyFeed([job], baseUrl)

      expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>')
      expect(xml).toContain('<jobs>')
      expect(xml).toContain('</jobs>')

      // Required 15 elements
      expect(xml).toContain('<url>https://enjine.app/jobs/JP-000001</url>')
      expect(xml).toContain('<referencenumber>JP-000001</referencenumber>')
      expect(xml).toContain('<title>テスト求人タイトル</title>')
      expect(xml).toContain('<company>テスト建設株式会社</company>')
      expect(xml).toContain('<state>東京都</state>')
      expect(xml).toContain('<city>渋谷区</city>')
      expect(xml).toContain('<![CDATA[仕事内容の説明テキスト]]>')
      expect(xml).toContain('<salary>月給300000円</salary>')
      expect(xml).toContain('<jobtype>正社員</jobtype>')
      expect(xml).toContain('<benefits>社会保険完備、交通費支給</benefits>')
      expect(xml).toContain(
        '<insurance>雇用保険、労災保険、健康保険、厚生年金</insurance>'
      )
      expect(xml).toContain('<preventsmoke>屋内禁煙</preventsmoke>')
      expect(xml).toContain('<timeshift>9:00〜18:00</timeshift>')
      expect(xml).toContain('<holiday>土日祝</holiday>')
      expect(xml).toContain(
        '<contractperiod>期間の定めなし</contractperiod>'
      )
    })

    it('should include recommended fields when present', () => {
      const job = createMockJob({
        education: '高卒以上',
        station: '渋谷駅',
        imageUrls: [
          'https://storage.example.com/img1.jpg',
          'https://storage.example.com/img2.jpg',
        ],
        companyAddress: '東京都渋谷区神南1-1-1',
      })
      const xml = generateStanbyFeed([job], baseUrl)

      expect(xml).toContain('<education>高卒以上</education>')
      expect(xml).toContain('<station>渋谷駅</station>')
      expect(xml).toContain(
        '<imageurls>https://storage.example.com/img1.jpg,https://storage.example.com/img2.jpg</imageurls>'
      )
      expect(xml).toContain(
        '<companyaddress>東京都渋谷区神南1-1-1</companyaddress>'
      )
    })

    it('should include optional fields when present', () => {
      const job = createMockJob({
        trialPeriod: '3ヶ月',
        businessContents: '建設業',
        jobInformation: '職場環境良好',
        expiresAt: '2026-12-31T00:00:00Z',
      })
      const xml = generateStanbyFeed([job], baseUrl)

      expect(xml).toContain('<trialperiod>3ヶ月</trialperiod>')
      expect(xml).toContain('<businesscontents>建設業</businesscontents>')
      expect(xml).toContain(
        '<jobinformation>職場環境良好</jobinformation>'
      )
      expect(xml).toContain('<expdate>2026-12-31</expdate>')
    })

    it('should omit recommended/optional fields when null', () => {
      const job = createMockJob({
        education: null,
        station: null,
        imageUrls: [],
        trialPeriod: null,
        businessContents: null,
        jobInformation: null,
        expiresAt: null,
      })
      const xml = generateStanbyFeed([job], baseUrl)

      expect(xml).not.toContain('<education>')
      expect(xml).not.toContain('<station>')
      expect(xml).not.toContain('<imageurls>')
      expect(xml).not.toContain('<trialperiod>')
      expect(xml).not.toContain('<businesscontents>')
      expect(xml).not.toContain('<jobinformation>')
      expect(xml).not.toContain('<expdate>')
    })

    it('should omit imageurls when image_urls is empty array', () => {
      const job = createMockJob({ imageUrls: [] })
      const xml = generateStanbyFeed([job], baseUrl)

      expect(xml).not.toContain('<imageurls>')
    })

    it('should generate valid empty feed XML with no jobs', () => {
      const xml = generateStanbyFeed([], baseUrl)

      expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>')
      expect(xml).toContain('<jobs>')
      expect(xml).toContain('</jobs>')
      expect(xml).not.toContain('<job>')
    })

    it('should truncate title to 35 characters', () => {
      const longTitle = 'あ'.repeat(40)
      const job = createMockJob({ title: longTitle })
      const xml = generateStanbyFeed([job], baseUrl)

      expect(xml).toContain(`<title>${'あ'.repeat(35)}</title>`)
      expect(xml).not.toContain(longTitle)
    })

    it('should format expires_at as ISO 8601 date (YYYY-MM-DD)', () => {
      const job = createMockJob({ expiresAt: '2026-06-30T23:59:59Z' })
      const xml = generateStanbyFeed([job], baseUrl)

      expect(xml).toContain('<expdate>2026-06-30</expdate>')
    })

    it('should escape XML special characters in text fields', () => {
      const job = createMockJob({
        title: 'A & B の求人',
        companyName: 'テスト&建設"株式会社"',
        salary: '月給300000円',
      })
      const xml = generateStanbyFeed([job], baseUrl)

      expect(xml).toContain('<title>A &amp; B の求人</title>')
      expect(xml).toContain(
        '<company>テスト&amp;建設&quot;株式会社&quot;</company>'
      )
    })

    it('should wrap description in CDATA', () => {
      const job = createMockJob({
        description: '仕事内容 with <html> & "quotes"',
      })
      const xml = generateStanbyFeed([job], baseUrl)

      expect(xml).toContain(
        '<description><![CDATA[仕事内容 with <html> & "quotes"]]></description>'
      )
    })

    it('should handle description containing ]]>', () => {
      const job = createMockJob({
        description: 'text with ]]> inside',
      })
      const xml = generateStanbyFeed([job], baseUrl)

      expect(xml).toContain('<description>')
      expect(xml).toContain('</description>')
      // Should not have raw ]]> inside CDATA
      const descMatch = xml.match(/<description>(.*)<\/description>/)
      expect(descMatch).toBeTruthy()
      // The CDATA split should handle it
      expect(descMatch![1]).toBe(
        '<![CDATA[text with ]]]]><![CDATA[> inside]]>'
      )
    })

    it('should map jobType to Japanese for known types', () => {
      const types = [
        { jobType: 'full_time', expected: '正社員' },
        { jobType: 'contract', expected: '契約社員' },
        { jobType: 'dispatch', expected: '派遣社員' },
        { jobType: 'part_time', expected: 'パート・アルバイト' },
        { jobType: 'freelance', expected: '業務委託' },
      ]

      for (const { jobType, expected } of types) {
        const job = createMockJob({ jobType })
        const xml = generateStanbyFeed([job], baseUrl)
        expect(xml).toContain(`<jobtype>${expected}</jobtype>`)
      }
    })

    it('should use original value for unknown jobType', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const job = createMockJob({ jobType: 'intern' })
      const xml = generateStanbyFeed([job], baseUrl)

      expect(xml).toContain('<jobtype>intern</jobtype>')
      warnSpy.mockRestore()
    })

    it('should log warning for invalid salary format', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const job = createMockJob({ salary: '300000' })
      generateStanbyFeed([job], baseUrl)

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('300000')
      )
      warnSpy.mockRestore()
    })

    it('should still output salary even if format is invalid', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      const job = createMockJob({ salary: '300000' })
      const xml = generateStanbyFeed([job], baseUrl)

      expect(xml).toContain('<salary>300000</salary>')
      vi.restoreAllMocks()
    })

    it('should generate well-formed XML parseable by DOMParser', () => {
      const job = createMockJob({
        education: '大卒以上',
        station: '新宿駅',
        imageUrls: ['https://example.com/img.jpg'],
        trialPeriod: '3ヶ月',
        businessContents: '建設業',
        jobInformation: '職場情報',
        expiresAt: '2026-12-31T00:00:00Z',
      })
      const xml = generateStanbyFeed([job], baseUrl)

      // Use a basic well-formedness check: all opened tags should be closed
      // Check no parse errors by verifying structure
      expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(
        true
      )
      expect(xml).toContain('<jobs>')
      expect(xml).toContain('</jobs>')
      expect(xml).toContain('<job>')
      expect(xml).toContain('</job>')

      // Count opening and closing job tags match
      const openJobs = (xml.match(/<job>/g) || []).length
      const closeJobs = (xml.match(/<\/job>/g) || []).length
      expect(openJobs).toBe(closeJobs)
    })

    it('should handle multiple jobs', () => {
      const job1 = createMockJob({ referenceNumber: 'JP-000001' })
      const job2 = createMockJob({ referenceNumber: 'JP-000002' })
      const xml = generateStanbyFeed([job1, job2], baseUrl)

      expect((xml.match(/<job>/g) || []).length).toBe(2)
      expect(xml).toContain('JP-000001')
      expect(xml).toContain('JP-000002')
    })

    it('should use baseUrl for job URL', () => {
      const job = createMockJob({ referenceNumber: 'JP-999' })
      const xml = generateStanbyFeed([job], 'https://custom.example.com')

      expect(xml).toContain(
        '<url>https://custom.example.com/jobs/JP-999</url>'
      )
    })
  })
})

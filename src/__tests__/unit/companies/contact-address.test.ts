// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  formatCompanyContactInfo,
  normalizeContactPhone,
  normalizePrefecture,
  parseLegacyAddressFallback,
  parseLegacyContactInfo,
} from '@/lib/companies/contact-address'

describe('contact-address normalization', () => {
  it('keeps Japanese long vowel marks intact while normalizing phone dashes', () => {
    expect(formatCompanyContactInfo({ contactEmail: 'TEST@EXAMPLE.COM' })).toBe(
      'メール: test@example.com'
    )
    expect(normalizeContactPhone('０９０ー１２３４ー５６７８')).toBe('090-1234-5678')
  })

  it('accepts prefecture aliases without suffixes', () => {
    expect(normalizePrefecture('東京')).toBe('東京都')
    expect(normalizePrefecture('大阪')).toBe('大阪府')
    expect(normalizePrefecture('京都')).toBe('京都府')
    expect(normalizePrefecture('長崎')).toBe('長崎県')
  })

  it('splits city, street, and building conservatively from legacy address text', () => {
    expect(parseLegacyAddressFallback('東京都渋谷区千駄ヶ谷3-1-1 パークマンション301')).toEqual({
      postalCode: null,
      prefecture: '東京都',
      city: '渋谷区',
      streetAddress: '千駄ヶ谷3-1-1',
      building: 'パークマンション301',
    })

    expect(parseLegacyAddressFallback('長崎 大村市雄ケ原町1298-29')).toEqual({
      postalCode: null,
      prefecture: '長崎県',
      city: '大村市',
      streetAddress: '雄ケ原町1298-29',
      building: null,
    })
  })

  it('parses legacy contact info labels including corrupted email label variants', () => {
    expect(
      parseLegacyContactInfo(
        '電話: 090-1234-5678 / メ-ル: TEST@EXAMPLE.COM / 担当: 田中 太郎'
      )
    ).toEqual({
      contactPhone: '090-1234-5678',
      contactEmail: 'test@example.com',
      contactPerson: '田中 太郎',
      contactNotes: null,
    })
  })
})

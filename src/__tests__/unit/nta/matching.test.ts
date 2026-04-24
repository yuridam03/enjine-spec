// @vitest-environment node
import { describe, it, expect } from 'vitest'
import {
  normalizeCorporateName,
  normalizeAddress,
  matchCorporateInfo,
} from '@/lib/nta/matching'

describe('normalizeCorporateName', () => {
  it('normalizes full-width parenthetical corporation types', () => {
    expect(normalizeCorporateName('（株）テスト建設')).toBe('株式会社テスト建設')
  })

  it('normalizes half-width parenthetical corporation types', () => {
    expect(normalizeCorporateName('(株)テスト建設')).toBe('株式会社テスト建設')
  })

  it('normalizes limited company abbreviation', () => {
    expect(normalizeCorporateName('（有）テスト工務店')).toBe('有限会社テスト工務店')
  })

  it('normalizes full-width alphanumeric to half-width', () => {
    expect(normalizeCorporateName('ＡＢＣ株式会社１２３')).toBe('ABC株式会社123')
  })

  it('removes extra whitespace', () => {
    expect(normalizeCorporateName('株式会社　テスト　建設')).toBe('株式会社テスト建設')
  })

  it('handles already-normalized name', () => {
    expect(normalizeCorporateName('株式会社テスト建設')).toBe('株式会社テスト建設')
  })

  it('normalizes (合) to 合同会社', () => {
    expect(normalizeCorporateName('（合）テスト')).toBe('合同会社テスト')
  })
})

describe('normalizeAddress', () => {
  it('converts 丁目/番/号 to hyphens', () => {
    expect(normalizeAddress('千代田区1丁目2番3号')).toBe('千代田区1-2-3')
  })

  it('converts full-width digits to half-width', () => {
    expect(normalizeAddress('千代田区１丁目２番３号')).toBe('千代田区1-2-3')
  })

  it('normalizes 番地 to hyphen', () => {
    expect(normalizeAddress('港区赤坂1番地2')).toBe('港区赤坂1-2')
  })

  it('removes extra whitespace', () => {
    expect(normalizeAddress('東京都　千代田区　霞が関')).toBe('東京都千代田区霞が関')
  })

  it('handles already-normalized address with hyphens', () => {
    expect(normalizeAddress('千代田区1-2-3')).toBe('千代田区1-2-3')
  })

  it('converts full-width hyphen to half-width', () => {
    expect(normalizeAddress('千代田区１ー２ー３')).toBe('千代田区1-2-3')
  })
})

describe('matchCorporateInfo', () => {
  it('returns match when both name and address match exactly', () => {
    const result = matchCorporateInfo(
      '株式会社テスト建設',
      { prefecture: '東京都', city: '千代田区', street: '霞が関1丁目2番3号' },
      '株式会社テスト建設',
      '東京都千代田区霞が関1-2-3',
    )
    expect(result.overall).toBe('match')
    expect(result.nameMatch).toBe(true)
    expect(result.addressMatch).toBe(true)
  })

  it('returns match with corporation type abbreviation variation', () => {
    const result = matchCorporateInfo(
      '株式会社テスト建設',
      { prefecture: '東京都', city: '千代田区', street: '霞が関1丁目' },
      '(株)テスト建設',
      '東京都千代田区霞が関1丁目',
    )
    expect(result.overall).toBe('match')
    expect(result.nameMatch).toBe(true)
  })

  it('returns match with address notation variation', () => {
    const result = matchCorporateInfo(
      '株式会社テスト建設',
      { prefecture: '東京都', city: '千代田区', street: '霞が関１丁目２番３号' },
      '株式会社テスト建設',
      '東京都千代田区霞が関1-2-3',
    )
    expect(result.overall).toBe('match')
    expect(result.addressMatch).toBe(true)
  })

  it('returns partial when only name matches', () => {
    const result = matchCorporateInfo(
      '株式会社テスト建設',
      { prefecture: '大阪府', city: '大阪市北区', street: '梅田1-1' },
      '株式会社テスト建設',
      '東京都千代田区霞が関1-2-3',
    )
    expect(result.overall).toBe('partial')
    expect(result.nameMatch).toBe(true)
    expect(result.addressMatch).toBe(false)
  })

  it('returns partial when only address matches', () => {
    const result = matchCorporateInfo(
      '株式会社全然違う会社',
      { prefecture: '東京都', city: '千代田区', street: '霞が関1丁目2番3号' },
      '株式会社テスト建設',
      '東京都千代田区霞が関1-2-3',
    )
    expect(result.overall).toBe('partial')
    expect(result.nameMatch).toBe(false)
    expect(result.addressMatch).toBe(true)
  })

  it('returns mismatch when neither matches', () => {
    const result = matchCorporateInfo(
      '株式会社全然違う会社',
      { prefecture: '大阪府', city: '大阪市北区', street: '梅田1-1' },
      '株式会社テスト建設',
      '東京都千代田区霞が関1-2-3',
    )
    expect(result.overall).toBe('mismatch')
    expect(result.nameMatch).toBe(false)
    expect(result.addressMatch).toBe(false)
  })

  it('returns match via substring inclusion (name contains)', () => {
    const result = matchCorporateInfo(
      '株式会社テスト建設',
      { prefecture: '東京都', city: '千代田区', street: '霞が関1丁目' },
      'テスト建設',
      '東京都千代田区霞が関1丁目',
    )
    expect(result.overall).toBe('match')
    expect(result.nameMatch).toBe(true)
  })

  it('includes similarity score in details', () => {
    const result = matchCorporateInfo(
      '株式会社テスト建設',
      { prefecture: '東京都', city: '千代田区', street: '1丁目' },
      '株式会社テスト建設',
      '東京都千代田区1丁目',
    )
    expect(result.details.nameSimilarity).toBeGreaterThanOrEqual(0.8)
  })
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  analyzeCompanyStructuredCoverage,
  deriveLegacyCompanyAuditRow,
  normalizeContactEmail,
  normalizeContactPhone,
  normalizePrefecture,
  normalizePostalCode,
  parseLegacyAddressParts,
} from './company_structured_audit_helpers.mjs'

test('normalization helpers normalize common legacy formatting', () => {
  assert.equal(normalizePostalCode(' 1234567 '), '123-4567')
  assert.equal(normalizeContactPhone('０９０-1234-5678'), '090-1234-5678')
  assert.equal(normalizeContactEmail(' TEST@EXAMPLE.COM '), 'test@example.com')
  assert.equal(normalizePrefecture('大阪'), '大阪府')
})

test('parseLegacyAddressParts splits city and building conservatively', () => {
  assert.deepEqual(
    parseLegacyAddressParts('東京都渋谷区千駄ヶ谷3-1-1 パークマンション301'),
    {
      postal_code: null,
      prefecture: '東京都',
      city: '渋谷区',
      street_address: '千駄ヶ谷3-1-1',
      building: 'パークマンション301',
    }
  )
})

test('deriveLegacyCompanyAuditRow keeps source contact person separate from fallback display', () => {
  const row = deriveLegacyCompanyAuditRow({
    id: 'legacy-company-1',
    properties: {
      name: 'テスト建設',
      prefectures: '東京都',
      address: '千代田1-1-1',
      representativeLastName: '',
      representativeFirstName: '',
    },
  })

  assert.equal(row.sourceRaw.contact_person, null)
  assert.equal(row.sourceNormalized.contact_person, null)
  assert.equal(row.fallback.contact_info, '担当: テスト建設 担当')
})

test('analyzeCompanyStructuredCoverage classifies high-confidence rows and emits candidates for missing structured fields', () => {
  const legacyCompanies = [
    {
      id: 'legacy-company-1',
      properties: {
        name: 'テスト建設',
        postalCode: '1234567',
        prefectures: '東京都',
        address: '千代田1-1-1',
        phoneNumber: '090-1234-5678',
        email: 'TEST@example.com',
        representativeLastName: '田中',
        representativeFirstName: '太郎',
      },
    },
    {
      id: 'legacy-company-2',
      properties: {
        name: '不足建設',
        postalCode: '7654321',
        prefectures: '大阪府',
        address: '北区1-2-3',
        phoneNumber: '０９０ー１２３４ー５６７８',
        email: 'broken-mail',
        representativeLastName: '山田',
        representativeFirstName: '花子',
      },
    },
  ]

  const currentCompanies = [
    {
      id: deriveLegacyCompanyAuditRow(legacyCompanies[0]).currentId,
      name: 'テスト建設',
      address: '東京都 千代田1-1-1',
      contact_info: '電話: 090-1234-5678 / メール: test@example.com / 担当: 田中 太郎',
      postal_code: '123-4567',
      prefecture: '東京都',
      city: null,
      street_address: '千代田1-1-1',
      building: null,
      contact_phone: '090-1234-5678',
      contact_email: 'test@example.com',
      contact_person: '田中 太郎',
      contact_notes: null,
    },
    {
      id: deriveLegacyCompanyAuditRow(legacyCompanies[1]).currentId,
      name: '不足建設',
      address: '大阪府 北区1-2-3',
      contact_info: '電話: 090-1234-5678 / 担当: 山田 花子',
      postal_code: null,
      prefecture: null,
      city: null,
      street_address: null,
      building: null,
      contact_phone: null,
      contact_email: null,
      contact_person: null,
      contact_notes: null,
    },
  ]

  const report = analyzeCompanyStructuredCoverage({
    legacyCompanies,
    currentCompanies,
    sampleLimit: 10,
  })

  assert.equal(report.summary.totalLegacyCompanies, 2)
  assert.equal(report.summary.currentMatchedRows, 2)
  assert.equal(report.summary.confidence.high, 1)
  assert.equal(report.summary.confidence.low, 1)
  assert.equal(report.summary.rowCoverage.address_fully_structured, 1)
  assert.equal(report.summary.rowCoverage.contact_fully_structured, 1)

  const candidateIds = report.ruleCandidates.map((candidate) => candidate.id)
  assert.ok(candidateIds.includes('backfill_prefecture_from_source'))
  assert.ok(candidateIds.includes('backfill_street_address_from_source'))
  assert.ok(candidateIds.includes('backfill_contact_phone_from_source'))
  assert.ok(candidateIds.includes('review_email_source_values'))

  assert.equal(report.lowConfidenceRows.length, 1)
  assert.deepEqual(report.lowConfidenceRows[0].reasonCodes, ['missing_structured_fields'])
})

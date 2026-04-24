import test from 'node:test'
import assert from 'node:assert/strict'
import {
  analyzeCompanySourceMissingTriage,
  classifySourceMissingRow,
} from './company_source_missing_triage_helpers.mjs'
import { deriveLegacyCompanyAuditRow, deriveCurrentCompanyAuditRow } from './company_structured_audit_helpers.mjs'

test('classifySourceMissingRow marks missing current rows when source is blank', () => {
  const sourceRow = deriveLegacyCompanyAuditRow({
    id: 'legacy-1',
    properties: {
      name: '空会社',
    },
  })

  const triage = classifySourceMissingRow(sourceRow, null)
  assert.equal(triage.category, 'source_blank_missing_current_row')
  assert.equal(triage.currentPresent, false)
  assert.equal(triage.sourceBlank, true)
})

test('classifySourceMissingRow distinguishes placeholder-only current rows', () => {
  const sourceRow = deriveLegacyCompanyAuditRow({
    id: 'legacy-2',
    properties: {
      name: '株式会社ウイング',
    },
  })

  const currentRow = deriveCurrentCompanyAuditRow({
    id: sourceRow.currentId,
    name: '株式会社ウイング',
    address: '住所未設定',
    contact_info: '担当: 株式会社ウイング 担当',
    postal_code: null,
    prefecture: null,
    city: null,
    street_address: '住所未設定',
    building: null,
    contact_phone: null,
    contact_email: null,
    contact_person: '株式会社ウイング 担当',
    contact_notes: null,
  })

  const triage = classifySourceMissingRow(sourceRow, currentRow)
  assert.equal(triage.category, 'source_blank_current_placeholder_only')
  assert.equal(triage.currentPresent, true)
  assert.deepEqual(triage.structuredSignals, [])
})

test('classifySourceMissingRow marks meaningful current data as review_required', () => {
  const sourceRow = deriveLegacyCompanyAuditRow({
    id: 'legacy-3',
    properties: {
      name: '補完候補会社',
    },
  })

  const currentRow = deriveCurrentCompanyAuditRow({
    id: sourceRow.currentId,
    name: '補完候補会社',
    address: '東京都渋谷区千駄ヶ谷1-1-1',
    contact_info: '電話: 03-1234-5678',
    postal_code: null,
    prefecture: '東京都',
    city: '渋谷区',
    street_address: '千駄ヶ谷1-1-1',
    building: null,
    contact_phone: '03-1234-5678',
    contact_email: null,
    contact_person: null,
    contact_notes: null,
  })

  const triage = classifySourceMissingRow(sourceRow, currentRow)
  assert.equal(triage.category, 'source_blank_current_review_required')
  assert.ok(triage.structuredSignals.includes('prefecture'))
  assert.ok(triage.structuredSignals.includes('contact_phone'))
})

test('analyzeCompanySourceMissingTriage aggregates category counts', () => {
  const legacyCompanies = [
    { id: 'legacy-a', properties: { name: 'A社' } },
    { id: 'legacy-b', properties: { name: 'B社' } },
  ]

  const sourceB = deriveLegacyCompanyAuditRow(legacyCompanies[1])
  const currentCompanies = [
    {
      id: sourceB.currentId,
      name: 'B社',
      address: '住所未設定',
      contact_info: '担当: B社 担当',
      postal_code: null,
      prefecture: null,
      city: null,
      street_address: '住所未設定',
      building: null,
      contact_phone: null,
      contact_email: null,
      contact_person: 'B社 担当',
      contact_notes: null,
    },
  ]

  const report = analyzeCompanySourceMissingTriage({
    legacyCompanies,
    currentCompanies,
    sampleLimit: 10,
  })

  assert.equal(report.summary.counts.total_source_missing, 2)
  assert.equal(report.summary.counts.missing_current_row, 1)
  assert.equal(report.summary.counts.placeholder_only_current, 1)
  assert.equal(report.summary.categoryCounts.source_blank_missing_current_row, 1)
  assert.equal(report.summary.categoryCounts.source_blank_current_placeholder_only, 1)
})

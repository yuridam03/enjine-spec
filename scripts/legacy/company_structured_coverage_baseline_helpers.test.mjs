import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCompanyStructuredCoverageBaseline } from './company_structured_coverage_baseline_helpers.mjs'

test('buildCompanyStructuredCoverageBaseline derives effective population from source-missing summary', () => {
  const baseline = buildCompanyStructuredCoverageBaseline({
    auditSummary: {
      totalLegacyCompanies: 10,
      currentMatchedRows: 8,
      confidence: { high: 4, medium: 2, low: 1, source_missing: 3 },
      rowCoverage: {
        address_fully_structured: 5,
        contact_fully_structured: 4,
        partial_structured: 2,
        fallback_only: 1,
        source_missing: 3,
      },
    },
    sourceMissingSummary: {
      counts: { total_source_missing: 3 },
      categoryCounts: {
        source_blank_missing_current_row: 2,
        source_unusable_missing_current_row: 1,
      },
    },
  })

  assert.equal(baseline.rawSourceTotal, 10)
  assert.equal(baseline.excludedFromEffectiveCoverage.total, 3)
  assert.equal(baseline.effectiveCoveragePopulation, 7)
  assert.deepEqual(baseline.excludedFromEffectiveCoverage.byCategory, {
    source_blank_missing_current_row: 2,
    source_unusable_missing_current_row: 1,
  })
  assert.equal(baseline.effectiveRates.high_confidence, 0.5714)
  assert.equal(baseline.effectiveRates.medium_or_better, 0.8571)
})

test('buildCompanyStructuredCoverageBaseline falls back to audit source_missing count when triage is absent', () => {
  const baseline = buildCompanyStructuredCoverageBaseline({
    auditSummary: {
      totalLegacyCompanies: 5,
      currentMatchedRows: 4,
      confidence: { high: 2, medium: 1, low: 1, source_missing: 1 },
      rowCoverage: {
        address_fully_structured: 3,
        contact_fully_structured: 2,
        partial_structured: 1,
        fallback_only: 0,
        source_missing: 1,
      },
    },
  })

  assert.equal(baseline.excludedFromEffectiveCoverage.total, 1)
  assert.deepEqual(baseline.excludedFromEffectiveCoverage.byCategory, {
    source_missing_or_unusable: 1,
  })
  assert.equal(baseline.effectiveCoveragePopulation, 4)
})

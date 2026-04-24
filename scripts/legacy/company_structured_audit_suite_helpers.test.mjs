import test from 'node:test'
import assert from 'node:assert/strict'
import { buildCompanyStructuredAuditSuiteSummary } from './company_structured_audit_suite_helpers.mjs'

test('buildCompanyStructuredAuditSuiteSummary embeds baseline and importer guardrails', () => {
  const summary = buildCompanyStructuredAuditSuiteSummary({
    auditSummary: {
      totalLegacyCompanies: 10,
      currentMatchedRows: 8,
      confidence: { high: 6, medium: 1, low: 1, source_missing: 2 },
      rowCoverage: {
        address_fully_structured: 7,
        contact_fully_structured: 6,
        partial_structured: 1,
        fallback_only: 0,
        source_missing: 2,
      },
    },
    sourceMissingSummary: {
      counts: { total_source_missing: 2 },
      categoryCounts: { source_blank_missing_current_row: 2 },
    },
    dispositionSummary: {
      missingCurrentRowCount: 2,
      skippedMissingNameCount: 2,
    },
    importerSummary: {
      skipped: { companyReasons: { missing_name: 2 } },
      coverageGuards: { generatedContactPersonSuppressed: 1 },
    },
  })

  assert.equal(summary.coverageBaseline.effectiveCoveragePopulation, 8)
  assert.deepEqual(summary.importer.skippedCompanyReasons, { missing_name: 2 })
  assert.deepEqual(summary.importer.coverageGuards, {
    generatedContactPersonSuppressed: 1,
  })
  assert.equal(summary.recommendedRunSequence.length, 4)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeMissingCurrentRowDisposition } from './company_missing_current_row_disposition_helpers.mjs'

test('analyzeMissingCurrentRowDisposition recommends exclude when missing rows are all missing_name skips', () => {
  const report = analyzeMissingCurrentRowDisposition({
    triageSummary: {
      counts: {
        missing_current_row: 1985,
        placeholder_only_current: 2,
        review_required_current: 0,
        source_blank: 1987,
      },
    },
    skippedCompanyReasons: {
      missing_name: 1985,
    },
    placeholderOnlySample: [{ legacyId: 'a' }, { legacyId: 'b' }],
  })

  assert.equal(report.summary.missingCurrentRowCount, 1985)
  assert.equal(report.summary.skippedMissingNameCount, 1985)
  assert.equal(report.recommendation.decision, 'exclude_from_coverage_and_keep_import_skip')
  assert.equal(report.optionComparison.find((item) => item.option === 'exclude').recommended, true)
})

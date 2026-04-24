import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSkipDeterminismSummary,
  buildStructuredFieldsReimportSummary,
} from './full_firestore_reimport_rehearsal_helpers.mjs'

test('buildSkipDeterminismSummary compares dry/apply and baseline reason maps', () => {
  const baselineReport = {
    applyRun: {
      core: {
        summary: {
          skipped: {
            companyReasons: { missing_name: 10 },
            projectReasons: { company_not_imported: 3 },
          },
        },
      },
    },
  }
  const currentReport = {
    dryRun: {
      core: {
        skipped: {
          companyReasons: { missing_name: 10 },
          projectReasons: { company_not_imported: 3 },
        },
      },
    },
    applyRun: {
      core: {
        summary: {
          skipped: {
            companyReasons: { missing_name: 10 },
            projectReasons: { company_not_imported: 4 },
          },
        },
      },
    },
  }

  const summary = buildSkipDeterminismSummary({ currentReport, baselineReport })
  assert.equal(summary.companyReasons.dryVsApply.matches, true)
  assert.equal(summary.companyReasons.baselineVsApply.matches, true)
  assert.equal(summary.projectReasons.dryVsApply.matches, false)
  assert.deepEqual(summary.projectReasons.dryVsApply.diff, {
    company_not_imported: { left: 3, right: 4, delta: 1 },
  })
})

test('buildStructuredFieldsReimportSummary reports blockers when coverage regresses', () => {
  const summary = buildStructuredFieldsReimportSummary({
    currentReport: {
      status: 'ok',
      dryRun: { core: { skipped: { companyReasons: { missing_name: 2 }, projectReasons: {} } } },
      applyRun: {
        core: {
          summary: {
            skipped: { companyReasons: { missing_name: 2 }, projectReasons: {} },
          },
        },
      },
    },
    beforeAuditSummary: {
      summary: {
        coverageBaseline: {
          effectiveCoveragePopulation: 10,
          effectiveConfidence: { high: 10, medium: 0, low: 0 },
        },
        audit: { currentMatchedRows: 10 },
      },
    },
    afterAuditSummary: {
      summary: {
        coverageBaseline: {
          effectiveCoveragePopulation: 10,
          effectiveConfidence: { high: 9, medium: 1, low: 0 },
        },
        audit: { currentMatchedRows: 10 },
      },
    },
  })

  assert.equal(summary.status, 'review_required')
  assert.equal(summary.goNoGo.ok, false)
  assert.ok(
    summary.goNoGo.blockers.includes(
      'effective coverage is not fully high-confidence after import'
    )
  )
})

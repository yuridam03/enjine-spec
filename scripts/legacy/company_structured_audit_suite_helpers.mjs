import { buildCompanyStructuredCoverageBaseline } from './company_structured_coverage_baseline_helpers.mjs'

export function buildCompanyStructuredAuditSuiteSummary({
  auditSummary,
  sourceMissingSummary,
  dispositionSummary = null,
  importerSummary = null,
}) {
  return {
    coverageBaseline: buildCompanyStructuredCoverageBaseline({
      auditSummary,
      sourceMissingSummary,
    }),
    audit: auditSummary,
    sourceMissing: sourceMissingSummary,
    disposition: dispositionSummary,
    importer: importerSummary
      ? {
          skippedCompanyReasons: importerSummary?.skipped?.companyReasons ?? {},
          coverageGuards: importerSummary?.coverageGuards ?? {},
        }
      : null,
    recommendedRunSequence: [
      'audit_company_structured_fields',
      'triage_company_source_missing',
      'analyze_company_missing_current_row_disposition',
      'apply remediation only after re-audit',
    ],
  }
}

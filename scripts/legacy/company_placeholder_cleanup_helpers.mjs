export const PLACEHOLDER_COMPANY_IDS = [
  'cmp_e67cfc2b765f59463c35aa',
  'cmp_13a62db97c4d8a17ce69eb',
]

export const PLACEHOLDER_REFERENCE_CHECKS = [
  ['projects', 'company_id'],
  ['job_postings', 'company_id'],
  ['applications', 'applicant_company_id'],
  ['badge_applications', 'company_id'],
  ['anti_social_checks', 'company_id'],
  ['company_badges', 'company_id'],
  ['invoices', 'company_id'],
  ['invoices', 'client_company_id'],
  ['purchase_orders', 'ordering_company_id'],
  ['purchase_orders', 'receiving_company_id'],
  ['reviews', 'reviewer_company_id'],
  ['reviews', 'target_company_id'],
  ['chat_rooms', 'company_ids'],
]

export function summarizeReferenceCounts(referenceCountsByCompany) {
  const blockers = []

  for (const [companyId, counts] of Object.entries(referenceCountsByCompany)) {
    const blockingRefs = Object.entries(counts).filter(
      ([key, count]) => key !== 'users.company_id' && typeof count === 'number' && count > 0
    )
    if (blockingRefs.length > 0) {
      blockers.push({
        companyId,
        blockingRefs: blockingRefs.map(([key, count]) => ({ key, count })),
      })
    }
  }

  return {
    cleanupAllowed: blockers.length === 0,
    blockers,
  }
}

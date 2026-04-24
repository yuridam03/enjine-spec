import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeReferenceCounts } from './company_placeholder_cleanup_helpers.mjs'

test('summarizeReferenceCounts allows cleanup when there are no blocking refs', () => {
  const result = summarizeReferenceCounts({
    cmp_a: {
      'projects.company_id': 0,
      'users.company_id': 1,
    },
    cmp_b: {
      'projects.company_id': 0,
      'users.company_id': 1,
    },
  })

  assert.equal(result.cleanupAllowed, true)
  assert.deepEqual(result.blockers, [])
})

test('summarizeReferenceCounts reports blocking refs', () => {
  const result = summarizeReferenceCounts({
    cmp_a: {
      'projects.company_id': 1,
      'users.company_id': 1,
    },
  })

  assert.equal(result.cleanupAllowed, false)
  assert.deepEqual(result.blockers, [
    {
      companyId: 'cmp_a',
      blockingRefs: [{ key: 'projects.company_id', count: 1 }],
    },
  ])
})

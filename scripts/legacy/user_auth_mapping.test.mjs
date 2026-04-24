import test from 'node:test'
import assert from 'node:assert/strict'
import { buildLegacyUserRootSummary, classifyLegacyUserRoot } from './user_auth_mapping.mjs'

test('classifyLegacyUserRoot marks message-only legacy rows as non-profile', () => {
  const payload = {
    userId: 'U1234567890abcdef1234567890abcdef',
    isMine: { '2': 1 },
    isSystem: { '2': 1 },
    lineMessages: '...',
    createdAt: 123,
    updatedAt: 456,
  }

  assert.equal(classifyLegacyUserRoot(payload), 'system_message_only')
})

test('classifyLegacyUserRoot marks profile-shaped rows as candidates', () => {
  const payload = {
    userId: 'U1234567890abcdef1234567890abcdef',
    displayName: '山田太郎',
    avatarUrl: 'https://example.com/avatar.png',
    email: 'user@example.com',
  }

  assert.equal(classifyLegacyUserRoot(payload), 'profile_candidate')
})

test('buildLegacyUserRootSummary reports zero-import state for message-only rows', () => {
  const rows = [
    {
      id: 'legacy-user-1',
      properties: {
        userId: 'U1234567890abcdef1234567890abcdef',
        isMine: { '2': 1 },
        isSystem: { '2': 1 },
        lineMessages: '...',
        createdAt: 123,
        updatedAt: 456,
      },
    },
  ]

  const summary = buildLegacyUserRootSummary(rows)
  assert.equal(summary.classifications.system_message_only, 1)
  assert.equal(summary.profileCandidates.length, 0)
  assert.equal(summary.providerHints.line, 1)
})


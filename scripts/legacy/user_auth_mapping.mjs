import { asString, cleanText } from './core_migration_mapping.mjs'

const MESSAGE_ONLY_KEYS = new Set([
  'createdAt',
  'isMine',
  'isSystem',
  'lineMessages',
  'updatedAt',
  'userId',
])

const PROFILE_HINT_KEYS = new Set([
  'displayName',
  'name',
  'email',
  'phoneNumber',
  'phone',
  'avatarUrl',
  'imageUrl',
  'photoUrl',
  'lineUserId',
  'role',
  'jobCategory',
  'qualifications',
  'companyId',
  'status',
])

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function hasProfileHints(payload) {
  return Object.keys(payload).some((key) => PROFILE_HINT_KEYS.has(key))
}

function providerFromUserId(userId) {
  if (!userId) return null
  return /^U[0-9a-f]{32}$/i.test(userId) ? 'line' : null
}

export function classifyLegacyUserRoot(payload) {
  if (!isObject(payload) || Object.keys(payload).length === 0) {
    return 'empty'
  }

  const keys = Object.keys(payload)
  const userId = asString(payload.userId)
  const hasLineMessages = 'lineMessages' in payload
  const isSystem = payload.isSystem?.['2'] === 1

  if (hasProfileHints(payload) && !hasLineMessages) {
    return 'profile_candidate'
  }

  if (hasLineMessages && keys.every((key) => MESSAGE_ONLY_KEYS.has(key))) {
    return isSystem ? 'system_message_only' : 'message_only'
  }

  if (userId && providerFromUserId(userId) && hasProfileHints(payload)) {
    return 'profile_candidate'
  }

  return 'review_required'
}

export function buildLegacyUserRootSummary(rows) {
  const summary = {
    totalRows: rows.length,
    classifications: {},
    providerHints: {},
    profileCandidates: [],
    samples: {},
  }

  for (const row of rows) {
    const payload = isObject(row?.properties) ? row.properties : {}
    const classification = classifyLegacyUserRoot(payload)
    summary.classifications[classification] = (summary.classifications[classification] || 0) + 1

    const provider = providerFromUserId(asString(payload.userId))
    if (provider) {
      summary.providerHints[provider] = (summary.providerHints[provider] || 0) + 1
    }

    if (!summary.samples[classification]) {
      summary.samples[classification] = {
        id: row?.id ?? null,
        userId: asString(payload.userId),
        keys: Object.keys(payload).sort(),
      }
    }

    if (classification === 'profile_candidate') {
      summary.profileCandidates.push({
        legacyId: row?.id ?? null,
        provider: provider ?? 'unknown',
        providerUserId: asString(payload.lineUserId) || asString(payload.userId),
        displayName: cleanText(payload.displayName) || cleanText(payload.name) || 'legacy user',
        email: asString(payload.email),
        avatarUrl: asString(payload.avatarUrl) || asString(payload.imageUrl) || asString(payload.photoUrl),
        metadata: {
          migrated_from: 'legacy-users-root',
          legacy_id: row?.id ?? null,
        },
      })
    }
  }

  return summary
}


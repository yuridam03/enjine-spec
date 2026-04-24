import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── Mock setup ────────────────────────────────────────────────────────

type MockResult = { data: unknown; error: unknown }
const queryResults: MockResult[] = []
let queryIndex = 0

function pushResult(data: unknown, error: unknown = null) {
  queryResults.push({ data, error })
}

function chainable(): Record<string, unknown> {
  const obj: Record<string, unknown> = {}
  const methods = [
    'select', 'eq', 'in', 'insert', 'update', 'neq',
    'gt', 'gte', 'lt', 'lte', 'order', 'limit', 'range',
    'is', 'not',
  ]
  for (const m of methods) {
    obj[m] = () => obj
  }
  obj.single = () => {
    const r = queryResults[queryIndex++]
    return Promise.resolve(r ?? { data: null, error: null })
  }
  obj.then = (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => {
    const r = queryResults[queryIndex++]
    return Promise.resolve(r ?? { data: null, error: null }).then(resolve, reject)
  }
  return obj
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => chainable(),
  }),
}))

const mockCreateNotificationsForCompany = vi.fn()
vi.mock('@/lib/notifications/service', () => ({
  createNotificationsForCompany: (...args: unknown[]) => mockCreateNotificationsForCompany(...args),
}))

const mockSendLineNotificationsForCompany = vi.fn()
vi.mock('@/lib/notifications/line-messaging', () => ({
  sendLineNotificationsForCompany: (...args: unknown[]) => mockSendLineNotificationsForCompany(...args),
}))

import { POST } from './route'
import { NextRequest } from 'next/server'

function makeRequest(secret?: string): NextRequest {
  return new NextRequest('http://localhost/api/cron/badge-expiration', {
    method: 'POST',
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  queryResults.length = 0
  queryIndex = 0
  process.env.CRON_SECRET = 'test-cron-secret'
})

// ── Auth ──────────────────────────────────────────────────────────────

describe('POST /api/cron/badge-expiration — auth', () => {
  it('returns 401 without auth header', async () => {
    const res = await POST(makeRequest())
    expect(res.status).toBe(401)
  })

  it('returns 401 with wrong secret', async () => {
    const res = await POST(makeRequest('wrong-secret'))
    expect(res.status).toBe(401)
  })
})

// ── Phase 1: Expire badges ───────────────────────────────────────────

describe('POST /api/cron/badge-expiration — phase 1: expire badges', () => {
  it('marks verified badges with past expires_at as expired', async () => {
    const pastDate = new Date(Date.now() - 86400000).toISOString()

    // Query 1: select expired badges
    pushResult([
      {
        id: 'cbdg_001',
        company_id: 'cmp_001',
        badge_type: 'insurance',
        status: 'verified',
        expires_at: pastDate,
        metadata: {},
      },
    ])
    // Query 2: update badge → expired (.single())
    pushResult({})

    // Phase 2: 30-day notification query
    pushResult([])
    // Phase 3: grace period ended query
    pushResult([])

    const res = await POST(makeRequest('test-cron-secret'))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.expired).toBe(1)
  })

  it('skips badges without expires_at (handled by query filter)', async () => {
    // Query 1: no expired badges found
    pushResult([])
    // Phase 2: no expiring badges
    pushResult([])
    // Phase 3: no grace period ended
    pushResult([])

    const res = await POST(makeRequest('test-cron-secret'))
    const body = await res.json()

    expect(body.expired).toBe(0)
    expect(body.notified).toBe(0)
    expect(body.removed).toBe(0)
  })
})

// ── Phase 2: 30-day expiry notification ──────────────────────────────

describe('POST /api/cron/badge-expiration — phase 2: notification', () => {
  it('sends notifications for badges expiring within 30 days', async () => {
    const futureDate = new Date(Date.now() + 86400000 * 15).toISOString() // 15 days

    // Phase 1: no expired badges
    pushResult([])
    // Phase 2: query badges expiring within 30 days
    pushResult([
      {
        id: 'cbdg_002',
        company_id: 'cmp_002',
        badge_type: 'corporate',
        status: 'verified',
        expires_at: futureDate,
        metadata: {},
      },
    ])
    // Phase 2: check already-notified today (notifications query)
    pushResult([])
    // Phase 2: update metadata with notification date (.single())
    pushResult({})

    // Phase 3: no grace period ended
    pushResult([])

    const res = await POST(makeRequest('test-cron-secret'))
    const body = await res.json()

    expect(body.notified).toBe(1)
    expect(mockCreateNotificationsForCompany).toHaveBeenCalledTimes(1)
    expect(mockSendLineNotificationsForCompany).toHaveBeenCalledTimes(1)
  })

  it('skips notification if already notified today (idempotency)', async () => {
    const futureDate = new Date(Date.now() + 86400000 * 15).toISOString()

    // Phase 1: no expired
    pushResult([])
    // Phase 2: expiring badges
    pushResult([
      {
        id: 'cbdg_003',
        company_id: 'cmp_003',
        badge_type: 'ccus',
        status: 'verified',
        expires_at: futureDate,
        metadata: { expiry_notification_sent: true, expiry_notification_date: new Date().toISOString().split('T')[0] },
      },
    ])
    // Phase 3: no grace period ended
    pushResult([])

    const res = await POST(makeRequest('test-cron-secret'))
    const body = await res.json()

    expect(body.notified).toBe(0)
    expect(mockCreateNotificationsForCompany).not.toHaveBeenCalled()
  })
})

// ── Phase 3: Grace period ended ──────────────────────────────────────

describe('POST /api/cron/badge-expiration — phase 3: grace period removal', () => {
  it('removes badges expired more than 30 days ago', async () => {
    const oldDate = new Date(Date.now() - 86400000 * 45).toISOString() // 45 days ago

    // Phase 1: no expired (already expired status)
    pushResult([])
    // Phase 2: no expiring
    pushResult([])
    // Phase 3: query grace period ended
    pushResult([
      {
        id: 'cbdg_004',
        company_id: 'cmp_004',
        badge_type: 'greensite',
        status: 'expired',
        expires_at: oldDate,
        metadata: {},
      },
    ])
    // Phase 3: update badge → none (.single())
    pushResult({})

    const res = await POST(makeRequest('test-cron-secret'))
    const body = await res.json()

    expect(body.removed).toBe(1)
  })
})

// ── Full run ─────────────────────────────────────────────────────────

describe('POST /api/cron/badge-expiration — full run', () => {
  it('processes all three phases in one run', async () => {
    const pastDate = new Date(Date.now() - 86400000).toISOString()
    const futureDate = new Date(Date.now() + 86400000 * 20).toISOString()
    const oldDate = new Date(Date.now() - 86400000 * 40).toISOString()

    // Phase 1: one badge to expire
    pushResult([
      {
        id: 'cbdg_010',
        company_id: 'cmp_010',
        badge_type: 'insurance',
        status: 'verified',
        expires_at: pastDate,
        metadata: {},
      },
    ])
    pushResult({}) // update

    // Phase 2: one badge to notify
    pushResult([
      {
        id: 'cbdg_011',
        company_id: 'cmp_011',
        badge_type: 'corporate',
        status: 'verified',
        expires_at: futureDate,
        metadata: {},
      },
    ])
    pushResult({}) // metadata update (.single())

    // Phase 3: one badge to remove
    pushResult([
      {
        id: 'cbdg_012',
        company_id: 'cmp_012',
        badge_type: 'greensite',
        status: 'expired',
        expires_at: oldDate,
        metadata: {},
      },
    ])
    pushResult({}) // update

    const res = await POST(makeRequest('test-cron-secret'))
    const body = await res.json()

    expect(res.status).toBe(200)
    expect(body.processed).toBeGreaterThanOrEqual(3)
    expect(body.expired).toBe(1)
    expect(body.notified).toBe(1)
    expect(body.removed).toBe(1)
  })
})

// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// ── Mocks ────────────────────────────────────────────────────────────────

const mockUser = {
  user_id: 'usr_testuser123456789012',
  company_id: 'cmp_testcompany12345678',
  phone_verified: true,
  role: 'admin',
}

vi.mock('@/lib/auth/session', () => ({
  getCurrentUser: vi.fn(),
}))

// Chainable supabase mock
const queryResults: { data: unknown; error: unknown }[] = []
let queryIndex = 0

function createChainableMock() {
  const chain: Record<string, unknown> = {}
  const methods = ['from', 'select', 'insert', 'update', 'upsert', 'eq', 'in', 'order', 'single', 'neq']
  for (const m of methods) {
    chain[m] = vi.fn(() => chain)
  }
  chain.then = vi.fn((resolve: (val: unknown) => void) => {
    const result = queryResults[queryIndex++] ?? { data: null, error: null }
    return Promise.resolve(resolve(result))
  })
  return chain
}

let supabaseChain: ReturnType<typeof createChainableMock>

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    supabaseChain = createChainableMock()
    return supabaseChain
  },
}))

vi.mock('@/lib/id', () => ({
  generatePrefixedId: vi.fn((prefix: string) => `${prefix}_mock123456789012345678`),
  ID_PREFIXES: {
    badgeApplication: 'bapp',
    companyBadge: 'cbdg',
  },
}))

vi.mock('@/lib/nta/client', () => ({
  lookupCorporateNumber: vi.fn(),
}))

vi.mock('@/lib/nta/matching', () => ({
  matchCorporateInfo: vi.fn(),
}))

vi.mock('@/lib/nta/validation', () => ({
  validateCorporateNumber: vi.fn(),
}))

vi.mock('@/lib/badges/service', () => ({
  createBadgeApplication: vi.fn(),
  getCompanyBadgeSummary: vi.fn(() => ({ verifiedCount: 1, hasAnyVerified: true })),
}))

vi.mock('@/lib/badges/billing-hooks', () => ({
  onBadgeApproved: vi.fn(() => Promise.resolve()),
}))

// ── Tests ────────────────────────────────────────────────────────────────

describe('POST /api/badge-applications/corporate', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    queryResults.length = 0
    queryIndex = 0
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function callRoute(body: Record<string, unknown>) {
    const { getCurrentUser } = await import('@/lib/auth/session')
    const { validateCorporateNumber } = await import('@/lib/nta/validation')
    const { lookupCorporateNumber } = await import('@/lib/nta/client')
    const { matchCorporateInfo } = await import('@/lib/nta/matching')

    vi.mocked(getCurrentUser).mockResolvedValue(mockUser as never)
    vi.mocked(validateCorporateNumber).mockReturnValue({ valid: true })

    const { NextRequest } = await import('next/server')
    const { POST } = await import('@/app/api/badge-applications/corporate/route')
    const req = new NextRequest('http://localhost:3000/api/badge-applications/corporate', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    })
    return POST(req)
  }

  it('returns 401 when not authenticated', async () => {
    const { getCurrentUser } = await import('@/lib/auth/session')
    vi.mocked(getCurrentUser).mockResolvedValue(null)

    const { NextRequest } = await import('next/server')
    const { POST } = await import('@/app/api/badge-applications/corporate/route')
    const req = new NextRequest('http://localhost:3000/api/badge-applications/corporate', {
      method: 'POST',
      body: JSON.stringify({ corporateNumber: '3000012010001' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(401)
  })

  it('returns 403 when phone not verified', async () => {
    const { getCurrentUser } = await import('@/lib/auth/session')
    vi.mocked(getCurrentUser).mockResolvedValue({
      ...mockUser,
      phone_verified: false,
    } as never)

    const { NextRequest } = await import('next/server')
    const { POST } = await import('@/app/api/badge-applications/corporate/route')
    const req = new NextRequest('http://localhost:3000/api/badge-applications/corporate', {
      method: 'POST',
      body: JSON.stringify({ corporateNumber: '3000012010001' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(403)
  })

  it('returns 403 when user is not admin', async () => {
    const { getCurrentUser } = await import('@/lib/auth/session')
    vi.mocked(getCurrentUser).mockResolvedValue({
      ...mockUser,
      role: 'member',
    } as never)

    const { NextRequest } = await import('next/server')
    const { POST } = await import('@/app/api/badge-applications/corporate/route')
    const req = new NextRequest('http://localhost:3000/api/badge-applications/corporate', {
      method: 'POST',
      body: JSON.stringify({ corporateNumber: '3000012010001' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(403)
  })

  it('returns 400 when corporate number validation fails', async () => {
    const { getCurrentUser } = await import('@/lib/auth/session')
    const { validateCorporateNumber } = await import('@/lib/nta/validation')
    vi.mocked(getCurrentUser).mockResolvedValue(mockUser as never)
    vi.mocked(validateCorporateNumber).mockReturnValue({
      valid: false,
      error: '法人番号は13桁の数字で入力してください',
    })

    // Company active check
    queryResults.push({ data: { status: 'active' }, error: null })

    const { NextRequest } = await import('next/server')
    const { POST } = await import('@/app/api/badge-applications/corporate/route')
    const req = new NextRequest('http://localhost:3000/api/badge-applications/corporate', {
      method: 'POST',
      body: JSON.stringify({ corporateNumber: 'invalid' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(400)
  })

  it('returns 400 when NTA API finds no corporation', async () => {
    const { getCurrentUser } = await import('@/lib/auth/session')
    const { validateCorporateNumber } = await import('@/lib/nta/validation')
    const { lookupCorporateNumber } = await import('@/lib/nta/client')

    vi.mocked(getCurrentUser).mockResolvedValue(mockUser as never)
    vi.mocked(validateCorporateNumber).mockReturnValue({ valid: true })
    vi.mocked(lookupCorporateNumber).mockResolvedValue({
      found: false,
      corporation: null,
    })

    // company active check
    queryResults.push({ data: { status: 'active' }, error: null })
    // duplicate application check
    queryResults.push({ data: null, error: null })
    // existing verified badge check
    queryResults.push({ data: null, error: null })
    // other company duplicate check
    queryResults.push({ data: null, error: null })

    const { NextRequest } = await import('next/server')
    const { POST } = await import('@/app/api/badge-applications/corporate/route')
    const req = new NextRequest('http://localhost:3000/api/badge-applications/corporate', {
      method: 'POST',
      body: JSON.stringify({ corporateNumber: '3000012010001' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toContain('見つかりません')
  })

  it('returns 409 when active application already exists', async () => {
    const { getCurrentUser } = await import('@/lib/auth/session')
    const { validateCorporateNumber } = await import('@/lib/nta/validation')

    vi.mocked(getCurrentUser).mockResolvedValue(mockUser as never)
    vi.mocked(validateCorporateNumber).mockReturnValue({ valid: true })

    // company active check
    queryResults.push({ data: { status: 'active' }, error: null })
    // duplicate application check — found
    queryResults.push({ data: { id: 'bapp_existing' }, error: null })

    const { NextRequest } = await import('next/server')
    const { POST } = await import('@/app/api/badge-applications/corporate/route')
    const req = new NextRequest('http://localhost:3000/api/badge-applications/corporate', {
      method: 'POST',
      body: JSON.stringify({ corporateNumber: '3000012010001' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(409)
  })

  it('returns 409 when badge already verified', async () => {
    const { getCurrentUser } = await import('@/lib/auth/session')
    const { validateCorporateNumber } = await import('@/lib/nta/validation')

    vi.mocked(getCurrentUser).mockResolvedValue(mockUser as never)
    vi.mocked(validateCorporateNumber).mockReturnValue({ valid: true })

    // company active check
    queryResults.push({ data: { status: 'active' }, error: null })
    // duplicate application check — none
    queryResults.push({ data: null, error: null })
    // existing verified badge check — found
    queryResults.push({ data: { status: 'verified' }, error: null })

    const { NextRequest } = await import('next/server')
    const { POST } = await import('@/app/api/badge-applications/corporate/route')
    const req = new NextRequest('http://localhost:3000/api/badge-applications/corporate', {
      method: 'POST',
      body: JSON.stringify({ corporateNumber: '3000012010001' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(409)
    const json = await res.json()
    expect(json.error).toContain('既に')
  })

  it('returns 409 when another company has same corporate number verified', async () => {
    const { getCurrentUser } = await import('@/lib/auth/session')
    const { validateCorporateNumber } = await import('@/lib/nta/validation')

    vi.mocked(getCurrentUser).mockResolvedValue(mockUser as never)
    vi.mocked(validateCorporateNumber).mockReturnValue({ valid: true })

    // company active check
    queryResults.push({ data: { status: 'active' }, error: null })
    // duplicate application check — none
    queryResults.push({ data: null, error: null })
    // existing verified badge check — none
    queryResults.push({ data: null, error: null })
    // other company duplicate check — found with matching metadata (array result)
    queryResults.push({ data: [{ company_id: 'cmp_othercompany12345678', metadata: { corporateNumber: '3000012010001' } }], error: null })

    const { NextRequest } = await import('next/server')
    const { POST } = await import('@/app/api/badge-applications/corporate/route')
    const req = new NextRequest('http://localhost:3000/api/badge-applications/corporate', {
      method: 'POST',
      body: JSON.stringify({ corporateNumber: '3000012010001' }),
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await POST(req)
    expect(res.status).toBe(409)
    const json = await res.json()
    expect(json.error).toContain('他の企業')
  })
})

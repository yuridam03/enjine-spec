// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

const calls: { method: string; args: unknown[] }[] = []

let countResolve = { count: 2, error: null }
let rangeResolve: { data: unknown; error: unknown } = { data: [], error: null }
let singleResolve: { data: unknown; error: unknown } = { data: null, error: null }

function createChainProxy(resolveValue: Record<string, unknown>) {
  const handler: ProxyHandler<object> = {
    get(_target, prop) {
      if (prop === 'then') {
        return (resolve: (value: unknown) => void) => resolve(resolveValue)
      }
      return (...args: unknown[]) => {
        calls.push({ method: String(prop), args })
        return new Proxy({}, handler)
      }
    },
  }
  return new Proxy({}, handler)
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: () => {
      const handler: ProxyHandler<object> = {
        get(_target, prop) {
          if (prop === 'then') return undefined
          return (...args: unknown[]) => {
            calls.push({ method: String(prop), args })
            if (String(prop) === 'select' && args[1] && (args[1] as Record<string, unknown>).head) {
              return createChainProxy(countResolve)
            }
            if (String(prop) === 'range') {
              return createChainProxy(rangeResolve)
            }
            if (String(prop) === 'single') {
              return Promise.resolve(singleResolve)
            }
            return new Proxy({}, handler)
          }
        },
      }
      return new Proxy({}, handler)
    },
  }),
}))

import {
  fetchPublicJobPosting,
  getPublicJobPostingList,
  PUBLIC_JOB_POSTING_DETAIL_SELECT,
  PUBLIC_JOB_POSTING_LIST_SELECT,
} from '@/lib/public/job-posting'

beforeEach(() => {
  calls.length = 0
  countResolve = { count: 2, error: null }
  rangeResolve = { data: [], error: null }
  singleResolve = { data: null, error: null }
})

describe('getPublicJobPostingList', () => {
  it('filters to published postings from active companies', async () => {
    rangeResolve = {
      data: [
        {
          id: 'jpst_TEST000000000000000001',
          reference_number: 'JP-1',
          title: '求人',
          state: '東京都',
          city: '渋谷区',
          station: null,
          salary: '月給30万円',
          job_type: 'full_time',
          published_at: '2026-03-31T00:00:00.000Z',
          updated_at: '2026-03-31T00:00:00.000Z',
          company: { id: 'cmp_TEST000000000000000001', name: '建設円陣', logo_url: null },
        },
      ],
      error: null,
    }

    const result = await getPublicJobPostingList({ page: 1, limit: 20 })

    expect(result.items).toHaveLength(1)
    expect(calls.some((call) => call.method === 'eq' && call.args[0] === 'status' && call.args[1] === 'published')).toBe(true)
    expect(calls.some((call) => call.method === 'eq' && call.args[0] === 'companies.status' && call.args[1] === 'active')).toBe(true)
    expect(calls.some((call) => call.method === 'select' && call.args[0] === PUBLIC_JOB_POSTING_LIST_SELECT)).toBe(true)
  })

  it('clamps pagination to the available range', async () => {
    countResolve = { count: 5, error: null }
    await getPublicJobPostingList({ page: 9, limit: 20 })

    expect(calls.some((call) => call.method === 'range' && call.args[0] === 0 && call.args[1] === 19)).toBe(true)
  })
})

describe('fetchPublicJobPosting', () => {
  const validId = 'jpst_TEST000000000000000001'

  it('returns null for invalid IDs', async () => {
    const result = await fetchPublicJobPosting('invalid-id')
    expect(result).toBeNull()
    expect(calls).toHaveLength(0)
  })

  it('returns a published posting for a valid id', async () => {
    singleResolve = {
      data: {
        id: validId,
        reference_number: 'JP-1',
        title: '公開求人',
        description: '仕事内容',
        state: '東京都',
        city: '渋谷区',
        station: null,
        salary: '月給30万円',
        job_type: 'full_time',
        benefits: '社会保険完備',
        insurance: '雇用保険',
        prevent_smoke: '屋内禁煙',
        working_hours: '9:00-18:00',
        holiday: '土日祝',
        contract_period: '期間の定めなし',
        requirements: null,
        headcount: 2,
        education: null,
        trial_period: null,
        business_contents: null,
        job_information: null,
        image_urls: null,
        published_at: '2026-03-31T00:00:00.000Z',
        updated_at: '2026-03-31T00:00:00.000Z',
        company: {
          id: 'cmp_TEST000000000000000001',
          name: '建設円陣',
          address: '東京都渋谷区',
          strengths: null,
          specialties: null,
          logo_url: null,
          average_rating: 4.2,
          identity_verification_status: 'verified',
          anti_social_check_status: 'verified',
          anti_social_check_expires_at: '2099-01-01T00:00:00.000Z',
          referral_badge: null,
        },
      },
      error: null,
    }

    const result = await fetchPublicJobPosting(validId)

    expect(result?.id).toBe(validId)
    expect(result?.image_urls).toEqual([])
    expect(calls.some((call) => call.method === 'select' && call.args[0] === PUBLIC_JOB_POSTING_DETAIL_SELECT)).toBe(true)
    expect(calls.some((call) => call.method === 'eq' && call.args[0] === 'id' && call.args[1] === validId)).toBe(true)
    expect(calls.some((call) => call.method === 'eq' && call.args[0] === 'status' && call.args[1] === 'published')).toBe(true)
    expect(calls.some((call) => call.method === 'eq' && call.args[0] === 'companies.status' && call.args[1] === 'active')).toBe(true)
  })
})

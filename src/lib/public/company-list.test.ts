import { describe, it, expect, vi, beforeEach } from 'vitest'

const calls: { method: string; args: unknown[] }[] = []

let countResolve = { count: 5, error: null }
let dataResolve: { data: unknown; error: unknown } = { data: [{ id: 'cmp_test' }], error: null }

function createChainProxy(resolveValue: Record<string, unknown>) {
  const handler: ProxyHandler<object> = {
    get(_target, prop) {
      if (prop === 'then') {
        return (resolve: (v: unknown) => void) => resolve(resolveValue)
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
              return createChainProxy(dataResolve)
            }
            return new Proxy({}, handler)
          }
        },
      }
      return new Proxy({}, handler)
    },
  }),
}))

beforeEach(() => {
  calls.length = 0
  countResolve = { count: 5, error: null }
  dataResolve = { data: [{ id: 'cmp_test' }], error: null }
})

import { getPublicCompanyList } from './company-list'

describe('getPublicCompanyList', () => {
  it('filters by status active', async () => {
    await getPublicCompanyList({ page: 1, limit: 20 })
    expect(calls.some((c) => c.method === 'eq' && c.args[0] === 'status' && c.args[1] === 'active')).toBe(true)
  })

  it('applies area filter with ILIKE', async () => {
    await getPublicCompanyList({ page: 1, limit: 20, area: '東京都' })
    expect(calls.some((c) => c.method === 'ilike' && c.args[0] === 'address' && c.args[1] === '%東京都%')).toBe(true)
  })

  it('applies pagination with range', async () => {
    countResolve = { count: 100, error: null }
    await getPublicCompanyList({ page: 2, limit: 20 })
    expect(calls.some((c) => c.method === 'range' && c.args[0] === 20 && c.args[1] === 39)).toBe(true)
  })

  it('clamps page to totalPages when page exceeds total', async () => {
    countResolve = { count: 5, error: null }
    await getPublicCompanyList({ page: 99, limit: 20 })
    expect(calls.some((c) => c.method === 'range' && c.args[0] === 0 && c.args[1] === 19)).toBe(true)
  })

  it('applies sort by average_rating DESC then updated_at DESC', async () => {
    await getPublicCompanyList({ page: 1, limit: 20 })
    const orderCalls = calls.filter((c) => c.method === 'order')
    expect(orderCalls.some((c) => c.args[0] === 'average_rating')).toBe(true)
    expect(orderCalls.some((c) => c.args[0] === 'updated_at')).toBe(true)
  })

  it('returns empty items and zero count when totalCount is 0', async () => {
    countResolve = { count: 0, error: null }
    const result = await getPublicCompanyList({ page: 1, limit: 20 })
    expect(result.items).toEqual([])
    expect(result.totalCount).toBe(0)
  })
})

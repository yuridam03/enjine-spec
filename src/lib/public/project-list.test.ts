import { describe, it, expect, vi, beforeEach } from 'vitest'

const calls: { method: string; args: unknown[] }[] = []

let countResolve = { count: 10, error: null }
let dataResolve: { data: unknown; error: unknown } = {
  data: [{ id: 'prj_test', required_job_categories: ['大工'] }],
  error: null,
}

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
  countResolve = { count: 10, error: null }
  dataResolve = {
    data: [{ id: 'prj_test', required_job_categories: ['大工'] }],
    error: null,
  }
})

import { getPublicProjectList } from './project-list'

describe('getPublicProjectList', () => {
  it('filters by status published', async () => {
    await getPublicProjectList({ page: 1, limit: 20 })
    expect(calls.some((c) => c.method === 'eq' && c.args[0] === 'status' && c.args[1] === 'published')).toBe(true)
  })

  it('filters by company active status', async () => {
    await getPublicProjectList({ page: 1, limit: 20 })
    expect(calls.some((c) => c.method === 'eq' && c.args[0] === 'companies.status' && c.args[1] === 'active')).toBe(true)
  })

  it('applies area filter with ILIKE on location', async () => {
    await getPublicProjectList({ page: 1, limit: 20, area: '大阪府' })
    expect(calls.some((c) => c.method === 'ilike' && c.args[0] === 'location' && c.args[1] === '%大阪府%')).toBe(true)
  })

  it('applies category filter with contains', async () => {
    await getPublicProjectList({ page: 1, limit: 20, category: '電気工事' })
    expect(calls.some((c) => c.method === 'contains' && c.args[0] === 'required_job_categories')).toBe(true)
  })

  it('sorts by created_at DESC', async () => {
    await getPublicProjectList({ page: 1, limit: 20 })
    expect(calls.some((c) => c.method === 'order' && c.args[0] === 'created_at')).toBe(true)
  })

  it('applies pagination with range', async () => {
    countResolve = { count: 100, error: null }
    await getPublicProjectList({ page: 3, limit: 10 })
    expect(calls.some((c) => c.method === 'range' && c.args[0] === 20 && c.args[1] === 29)).toBe(true)
  })

  it('clamps page to totalPages when page exceeds total', async () => {
    countResolve = { count: 5, error: null }
    await getPublicProjectList({ page: 99, limit: 20 })
    expect(calls.some((c) => c.method === 'range' && c.args[0] === 0 && c.args[1] === 19)).toBe(true)
  })

  it('returns empty items and zero count on no results', async () => {
    countResolve = { count: 0, error: null }
    const result = await getPublicProjectList({ page: 1, limit: 20 })
    expect(result.items).toEqual([])
    expect(result.totalCount).toBe(0)
  })

  it('normalizes null required_job_categories to empty array', async () => {
    dataResolve = {
      data: [{ id: 'prj_test', required_job_categories: null }],
      error: null,
    }
    const result = await getPublicProjectList({ page: 1, limit: 20 })
    expect(result.items[0].required_job_categories).toEqual([])
  })

  it('uses inner join for count query', async () => {
    await getPublicProjectList({ page: 1, limit: 20 })
    const selectCalls = calls.filter((c) => c.method === 'select')
    const countSelect = selectCalls.find((c) => c.args[1] && (c.args[1] as Record<string, unknown>).head)
    expect(countSelect).toBeDefined()
    expect(String(countSelect!.args[0])).toContain('companies!inner')
  })
})

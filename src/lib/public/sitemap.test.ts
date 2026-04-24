import { describe, it, expect, vi, beforeEach } from 'vitest'

const calls: { method: string; args: unknown[] }[] = []

let dataResolve: { data: unknown; error: unknown } = { data: [], error: null }

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      calls.push({ method: 'from', args: [table] })
      const handler: ProxyHandler<object> = {
        get(_target, prop) {
          if (prop === 'then') {
            return (resolve: (v: unknown) => void) => resolve(dataResolve)
          }
          return (...args: unknown[]) => {
            calls.push({ method: String(prop), args })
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
  dataResolve = { data: [], error: null }
})

import {
  getActiveCompaniesForSitemap,
  getPublishedProjectsForSitemap,
} from './sitemap'

describe('getActiveCompaniesForSitemap', () => {
  it('queries companies table with status active', async () => {
    dataResolve = {
      data: [{ id: 'cmp_abc123', updated_at: '2026-03-14T00:00:00Z' }],
      error: null,
    }
    const result = await getActiveCompaniesForSitemap()
    expect(calls.some((c) => c.method === 'from' && c.args[0] === 'companies')).toBe(true)
    expect(calls.some((c) => c.method === 'select' && (c.args[0] as string).includes('id'))).toBe(true)
    expect(calls.some((c) => c.method === 'eq' && c.args[0] === 'status' && c.args[1] === 'active')).toBe(true)
    expect(result).toEqual([{ id: 'cmp_abc123', updated_at: '2026-03-14T00:00:00Z' }])
  })

  it('returns empty array on error', async () => {
    dataResolve = { data: null, error: { message: 'test error' } }
    const result = await getActiveCompaniesForSitemap()
    expect(result).toEqual([])
  })

  it('applies limit of 50000', async () => {
    dataResolve = { data: [], error: null }
    await getActiveCompaniesForSitemap()
    expect(calls.some((c) => c.method === 'limit' && c.args[0] === 50000)).toBe(true)
  })
})

describe('getPublishedProjectsForSitemap', () => {
  it('queries projects table with status published and active company', async () => {
    dataResolve = {
      data: [{ id: 'prj_xyz789', updated_at: '2026-03-14T00:00:00Z' }],
      error: null,
    }
    const result = await getPublishedProjectsForSitemap()
    expect(calls.some((c) => c.method === 'from' && c.args[0] === 'projects')).toBe(true)
    expect(calls.some((c) => c.method === 'eq' && c.args[0] === 'status' && c.args[1] === 'published')).toBe(true)
    expect(calls.some((c) => c.method === 'eq' && c.args[0] === 'companies.status' && c.args[1] === 'active')).toBe(true)
    expect(result).toEqual([{ id: 'prj_xyz789', updated_at: '2026-03-14T00:00:00Z' }])
  })

  it('returns empty array on error', async () => {
    dataResolve = { data: null, error: { message: 'test error' } }
    const result = await getPublishedProjectsForSitemap()
    expect(result).toEqual([])
  })

  it('applies limit of 50000', async () => {
    dataResolve = { data: [], error: null }
    await getPublishedProjectsForSitemap()
    expect(calls.some((c) => c.method === 'limit' && c.args[0] === 50000)).toBe(true)
  })
})

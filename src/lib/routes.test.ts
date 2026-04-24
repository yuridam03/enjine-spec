import { describe, it, expect } from 'vitest'
import { isPublicSeoRoute } from './routes'

describe('isPublicSeoRoute', () => {
  describe('company routes', () => {
    it('matches valid company ID pattern', () => {
      expect(isPublicSeoRoute('/companies/cmp_7Ks9mRtXvL2nQpW4jH6bYa')).toBe(true)
    })

    it('matches with trailing slash', () => {
      expect(isPublicSeoRoute('/companies/cmp_7Ks9mRtXvL2nQpW4jH6bYa/')).toBe(true)
    })

    it('matches seed-style IDs', () => {
      expect(isPublicSeoRoute('/companies/cmp_SEED000000000000000001')).toBe(true)
    })

    it('rejects company listing path', () => {
      expect(isPublicSeoRoute('/companies')).toBe(false)
      expect(isPublicSeoRoute('/companies/')).toBe(false)
    })

    it('rejects invalid ID format', () => {
      expect(isPublicSeoRoute('/companies/invalid')).toBe(false)
    })

    it('rejects wrong prefix', () => {
      expect(isPublicSeoRoute('/companies/prj_7Ks9mRtXvL2nQpW4jH6bYa')).toBe(false)
    })

    it('rejects too short random part', () => {
      expect(isPublicSeoRoute('/companies/cmp_short')).toBe(false)
    })

    it('rejects sub-paths (prevents future management route exposure)', () => {
      expect(isPublicSeoRoute('/companies/cmp_7Ks9mRtXvL2nQpW4jH6bYa/settings')).toBe(false)
    })

    it('rejects management-style paths', () => {
      expect(isPublicSeoRoute('/companies/settings')).toBe(false)
      expect(isPublicSeoRoute('/companies/new')).toBe(false)
    })
  })

  describe('project routes', () => {
    it('matches valid project ID pattern', () => {
      expect(isPublicSeoRoute('/projects/prj_7Ks9mRtXvL2nQpW4jH6bYa')).toBe(true)
    })

    it('matches with trailing slash', () => {
      expect(isPublicSeoRoute('/projects/prj_7Ks9mRtXvL2nQpW4jH6bYa/')).toBe(true)
    })

    it('rejects project listing/search/new (must remain protected)', () => {
      expect(isPublicSeoRoute('/projects')).toBe(false)
      expect(isPublicSeoRoute('/projects/')).toBe(false)
      expect(isPublicSeoRoute('/projects/new')).toBe(false)
      expect(isPublicSeoRoute('/projects/search')).toBe(false)
    })

    it('rejects invalid ID format', () => {
      expect(isPublicSeoRoute('/projects/invalid_id')).toBe(false)
    })

    it('rejects wrong prefix', () => {
      expect(isPublicSeoRoute('/projects/cmp_7Ks9mRtXvL2nQpW4jH6bYa')).toBe(false)
    })

    it('rejects sub-paths', () => {
      expect(isPublicSeoRoute('/projects/prj_7Ks9mRtXvL2nQpW4jH6bYa/edit')).toBe(false)
    })
  })

  describe('other routes', () => {
    it('rejects unrelated paths', () => {
      expect(isPublicSeoRoute('/')).toBe(false)
      expect(isPublicSeoRoute('/auth/login')).toBe(false)
      expect(isPublicSeoRoute('/dashboard')).toBe(false)
      expect(isPublicSeoRoute('/admin')).toBe(false)
    })

    it('rejects UUID-style IDs (pre-migration format)', () => {
      expect(isPublicSeoRoute('/companies/550e8400-e29b-41d4-a716-446655440000')).toBe(false)
      expect(isPublicSeoRoute('/projects/550e8400-e29b-41d4-a716-446655440000')).toBe(false)
    })
  })
})

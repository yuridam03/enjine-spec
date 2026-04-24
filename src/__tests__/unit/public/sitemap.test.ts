// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mockCompanies = [
  { id: 'cmp_abc123def456', updated_at: '2026-03-10T00:00:00Z' },
  { id: 'cmp_xyz789ghi012', updated_at: '2026-03-12T00:00:00Z' },
]

const mockProjects = [
  { id: 'prj_aaa111bbb222', updated_at: '2026-03-11T00:00:00Z' },
  { id: 'prj_ccc333ddd444', updated_at: '2026-03-13T00:00:00Z' },
]

vi.mock('@/lib/public/sitemap', () => ({
  getActiveCompaniesForSitemap: vi.fn(),
  getPublishedProjectsForSitemap: vi.fn(),
}))

import { getActiveCompaniesForSitemap, getPublishedProjectsForSitemap } from '@/lib/public/sitemap'
const mockedGetCompanies = vi.mocked(getActiveCompaniesForSitemap)
const mockedGetProjects = vi.mocked(getPublishedProjectsForSitemap)

const BASE_URL = 'https://enjine.example.com'

beforeEach(() => {
  process.env.NEXT_PUBLIC_BASE_URL = BASE_URL
  mockedGetCompanies.mockResolvedValue(mockCompanies)
  mockedGetProjects.mockResolvedValue(mockProjects)
})

afterEach(() => {
  vi.restoreAllMocks()
})

import sitemap from '@/app/sitemap'

describe('sitemap', () => {
  it('includes static pages (/, /companies, /projects)', async () => {
    const entries = await sitemap()
    const urls = entries.map((e) => e.url)
    expect(urls).toContain(`${BASE_URL}/`)
    expect(urls).toContain(`${BASE_URL}/companies`)
    expect(urls).toContain(`${BASE_URL}/projects`)
  })

  it('includes dynamic company pages with correct format', async () => {
    const entries = await sitemap()
    const companyEntries = entries.filter((e) => e.url.includes('/companies/cmp_'))
    expect(companyEntries).toHaveLength(2)
    expect(companyEntries[0].url).toBe(`${BASE_URL}/companies/cmp_abc123def456`)
    expect(companyEntries[1].url).toBe(`${BASE_URL}/companies/cmp_xyz789ghi012`)
  })

  it('includes dynamic project pages with correct format', async () => {
    const entries = await sitemap()
    const projectEntries = entries.filter((e) => e.url.includes('/projects/prj_'))
    expect(projectEntries).toHaveLength(2)
    expect(projectEntries[0].url).toBe(`${BASE_URL}/projects/prj_aaa111bbb222`)
    expect(projectEntries[1].url).toBe(`${BASE_URL}/projects/prj_ccc333ddd444`)
  })

  it('sets correct lastModified for dynamic entries', async () => {
    const entries = await sitemap()
    const companyEntry = entries.find((e) => e.url.includes('cmp_abc123def456'))
    expect(companyEntry?.lastModified).toEqual(new Date('2026-03-10T00:00:00Z'))
  })

  it('sets correct changeFrequency for each type', async () => {
    const entries = await sitemap()
    const home = entries.find((e) => e.url === `${BASE_URL}/`)
    const companiesList = entries.find((e) => e.url === `${BASE_URL}/companies`)
    const companyDetail = entries.find((e) => e.url.includes('/companies/cmp_'))
    const projectDetail = entries.find((e) => e.url.includes('/projects/prj_'))

    expect(home?.changeFrequency).toBe('daily')
    expect(companiesList?.changeFrequency).toBe('daily')
    expect(companyDetail?.changeFrequency).toBe('weekly')
    expect(projectDetail?.changeFrequency).toBe('daily')
  })

  it('sets correct priority for each type', async () => {
    const entries = await sitemap()
    const home = entries.find((e) => e.url === `${BASE_URL}/`)
    const companiesList = entries.find((e) => e.url === `${BASE_URL}/companies`)
    const companyDetail = entries.find((e) => e.url.includes('/companies/cmp_'))
    const projectDetail = entries.find((e) => e.url.includes('/projects/prj_'))

    expect(home?.priority).toBe(1.0)
    expect(companiesList?.priority).toBe(0.8)
    expect(companyDetail?.priority).toBe(0.6)
    expect(projectDetail?.priority).toBe(0.6)
  })

  it('returns only static pages when no dynamic data exists', async () => {
    mockedGetCompanies.mockResolvedValue([])
    mockedGetProjects.mockResolvedValue([])
    const entries = await sitemap()
    expect(entries).toHaveLength(3) // /, /companies, /projects
  })

  it('uses fallback URL when NEXT_PUBLIC_BASE_URL is not set', async () => {
    delete process.env.NEXT_PUBLIC_BASE_URL
    const entries = await sitemap()
    const urls = entries.map((e) => e.url)
    expect(urls).toContain('https://enjine.app/')
    expect(urls).toContain('https://enjine.app/companies')
  })

  it('strips trailing slash from baseUrl to prevent double slashes', async () => {
    process.env.NEXT_PUBLIC_BASE_URL = 'https://enjine.app/'
    const entries = await sitemap()
    const urls = entries.map((e) => e.url)
    expect(urls.some((u) => u.includes('//')  && !u.startsWith('https://'))).toBe(false)
    expect(urls).toContain('https://enjine.app/')
    expect(urls).toContain('https://enjine.app/companies')
  })
})

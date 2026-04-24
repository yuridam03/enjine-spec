// @vitest-environment node
import { describe, it, expect } from 'vitest'
import type { PublicProjectData, PublicProjectCompany } from '@/lib/public/project'

// Import will exist after implementation
import { buildProjectMetadata, buildProjectJsonLd } from '@/lib/seo/project'

const BASE_URL = 'https://enjine.example.com'
const SUSPICIOUS_HEX = 'deadbeef'.repeat(8)

const fullCompany: PublicProjectCompany = {
  id: 'cmp_7Ks9mRtXvL2nQpW4jH6bYa',
  name: 'テスト建設株式会社',
  address: '東京都渋谷区',
  strengths: '丁寧な施工',
  specialties: '木造住宅',
  logo_url: 'https://example.com/logo.png',
  average_rating: 4.5,
  identity_verification_status: 'verified',
  anti_social_check_status: 'cleared',
  anti_social_check_expires_at: '2027-03-14T00:00:00Z',
  referral_badge: 'gold',
}

const fullProject: PublicProjectData = {
  id: 'prj_7Ks9mRtXvL2nQpW4jH6bYa',
  title: '木造住宅新築工事',
  description: '東京都内の木造住宅新築工事です。経験豊富な大工を募集しています。',
  required_job_categories: ['大工', '左官'],
  required_headcount: 3,
  location: '東京都世田谷区',
  start_date: '2026-04-01',
  end_date: '2026-06-30',
  compensation: '日当 25,000円',
  required_qualifications: ['一級建築士'],
  required_experience_years: 5,
  status: 'published',
  created_at: '2026-03-01T00:00:00Z',
  company: fullCompany,
}

const minimalProject: PublicProjectData = {
  id: 'prj_8Lt0nSuYwM3oPqX5kI7cZb',
  title: 'テスト案件',
  description: '',
  required_job_categories: [],
  required_headcount: 1,
  location: '',
  start_date: '1970-01-01',
  end_date: '1970-01-01',
  compensation: '応相談',
  required_qualifications: [],
  required_experience_years: null,
  status: 'published',
  created_at: '2026-03-01T00:00:00Z',
  company: {
    id: 'cmp_8Lt0nSuYwM3oPqX5kI7cZb',
    name: 'ミニマル建設',
    address: '大阪府大阪市',
    strengths: null,
    specialties: null,
    logo_url: null,
    average_rating: 0,
    identity_verification_status: 'none',
    anti_social_check_status: 'none',
    anti_social_check_expires_at: null,
    referral_badge: null,
  },
}

// ==============================
// buildProjectMetadata
// ==============================
describe('buildProjectMetadata', () => {
  it('generates full metadata with all fields', () => {
    const meta = buildProjectMetadata(fullProject, BASE_URL)
    expect(meta.title).toBe('木造住宅新築工事 | 建設円陣')
    expect(meta.description).toContain('東京都内の木造住宅新築工事です')
    expect(meta.openGraph?.title).toBe('木造住宅新築工事 | 建設円陣')
    expect(meta.openGraph?.url).toBe(`${BASE_URL}/projects/${fullProject.id}`)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((meta.openGraph as any)?.type).toBe('article')
    expect(meta.openGraph?.siteName).toBe('建設円陣')
    expect(meta.alternates?.canonical).toBe(`${BASE_URL}/projects/${fullProject.id}`)
  })

  it('truncates description to 120 chars', () => {
    const longDesc = 'あ'.repeat(200)
    const project = { ...fullProject, description: longDesc }
    const meta = buildProjectMetadata(project, BASE_URL)
    const desc = meta.description as string
    expect(desc.length).toBeLessThanOrEqual(130) // 120 + suffix
  })

  it('uses fallback description when description is empty', () => {
    const meta = buildProjectMetadata(minimalProject, BASE_URL)
    expect(meta.description).toBe('建設円陣の案件情報')
  })

  it('does not include og:image (no dynamic OG image)', () => {
    const meta = buildProjectMetadata(fullProject, BASE_URL)
    expect(meta.openGraph?.images).toBeUndefined()
  })

  it('sets twitter card to summary', () => {
    const meta = buildProjectMetadata(fullProject, BASE_URL)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((meta.twitter as any)?.card).toBe('summary')
  })
})

// ==============================
// buildProjectJsonLd
// ==============================
describe('buildProjectJsonLd', () => {
  it('generates full JobPosting JSON-LD with all fields', () => {
    const jsonLd = buildProjectJsonLd(fullProject, BASE_URL)
    expect(jsonLd['@context']).toBe('https://schema.org')
    expect(jsonLd['@type']).toBe('JobPosting')
    expect(jsonLd.title).toBe('木造住宅新築工事')
    expect(jsonLd.description).toBe('東京都内の木造住宅新築工事です。経験豊富な大工を募集しています。')
    expect(jsonLd.datePosted).toBe('2026-03-01T00:00:00Z')
    expect(jsonLd.employmentType).toBe('CONTRACTOR')
  })

  it('includes validThrough from end_date', () => {
    const jsonLd = buildProjectJsonLd(fullProject, BASE_URL)
    expect(jsonLd.validThrough).toBe('2026-06-30')
  })

  it('omits validThrough when end_date is 1970-01-01', () => {
    const jsonLd = buildProjectJsonLd(minimalProject, BASE_URL)
    expect(jsonLd.validThrough).toBeUndefined()
  })

  it('omits validThrough when end_date is empty', () => {
    const project = { ...fullProject, end_date: '' }
    const jsonLd = buildProjectJsonLd(project, BASE_URL)
    expect(jsonLd.validThrough).toBeUndefined()
  })

  it('includes jobLocation from location', () => {
    const jsonLd = buildProjectJsonLd(fullProject, BASE_URL)
    expect(jsonLd.jobLocation).toEqual({
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressRegion: '東京都世田谷区',
      },
    })
  })

  it('omits jobLocation when location is empty', () => {
    const jsonLd = buildProjectJsonLd(minimalProject, BASE_URL)
    expect(jsonLd.jobLocation).toBeUndefined()
  })

  it('includes baseSalary when compensation is parseable', () => {
    const jsonLd = buildProjectJsonLd(fullProject, BASE_URL)
    expect(jsonLd.baseSalary).toEqual({
      '@type': 'MonetaryAmount',
      currency: 'JPY',
      value: {
        '@type': 'QuantitativeValue',
        value: 25000,
        unitText: 'DAY',
      },
    })
  })

  it('omits baseSalary when compensation is not parseable', () => {
    const jsonLd = buildProjectJsonLd(minimalProject, BASE_URL)
    expect(jsonLd.baseSalary).toBeUndefined()
  })

  it('uses fallback description when description is empty', () => {
    const jsonLd = buildProjectJsonLd(minimalProject, BASE_URL)
    expect(jsonLd.description).toBe('建設円陣の案件情報')
  })

  it('includes hiringOrganization from company', () => {
    const jsonLd = buildProjectJsonLd(fullProject, BASE_URL)
    expect(jsonLd.hiringOrganization).toEqual({
      '@type': 'Organization',
      name: 'テスト建設株式会社',
      address: '東京都渋谷区',
    })
  })

  it('handles special characters in title', () => {
    const project = { ...fullProject, title: 'テスト"案件<工事>' }
    const jsonLd = buildProjectJsonLd(project, BASE_URL)
    expect(jsonLd.title).toBe('テスト"案件<工事>')
  })

  it('includes url field', () => {
    const jsonLd = buildProjectJsonLd(fullProject, BASE_URL)
    expect(jsonLd.url).toBe(`${BASE_URL}/projects/${fullProject.id}`)
  })

  it('sanitizes suspicious metadata and JSON-LD fields before export', () => {
    const suspiciousProject: PublicProjectData = {
      ...fullProject,
      title: SUSPICIOUS_HEX,
      description: SUSPICIOUS_HEX,
      location: SUSPICIOUS_HEX,
      company: {
        ...fullCompany,
        name: SUSPICIOUS_HEX,
        address: SUSPICIOUS_HEX
      }
    }

    const metadata = buildProjectMetadata(suspiciousProject, BASE_URL)
    const jsonLd = buildProjectJsonLd(suspiciousProject, BASE_URL)

    expect(metadata.title).toBe('案件情報 | 建設円陣')
    expect(metadata.description).toBe('建設円陣の案件情報')
    expect(jsonLd.title).toBe('案件情報')
    expect(jsonLd.description).toBe('建設円陣の案件情報')
    expect(jsonLd.jobLocation).toBeUndefined()
    expect(jsonLd.hiringOrganization).toEqual({
      '@type': 'Organization',
      name: '企業情報'
    })
    expect(JSON.stringify(jsonLd)).not.toContain(SUSPICIOUS_HEX)
  })
})

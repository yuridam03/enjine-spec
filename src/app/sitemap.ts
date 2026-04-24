import type { MetadataRoute } from 'next'
import {
  getActiveCompaniesForSitemap,
  getPublishedProjectsForSitemap,
} from '@/lib/public/sitemap'

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const rawBaseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://enjine.app'
  const baseUrl = rawBaseUrl.replace(/\/$/, '')

  const [companies, projects] = await Promise.all([
    getActiveCompaniesForSitemap(),
    getPublishedProjectsForSitemap(),
  ])

  const staticPages: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: new Date(), changeFrequency: 'daily', priority: 1.0 },
    { url: `${baseUrl}/companies`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
    { url: `${baseUrl}/projects`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
  ]

  const companyPages: MetadataRoute.Sitemap = companies.map((c) => ({
    url: `${baseUrl}/companies/${c.id}`,
    lastModified: new Date(c.updated_at),
    changeFrequency: 'weekly' as const,
    priority: 0.6,
  }))

  const projectPages: MetadataRoute.Sitemap = projects.map((p) => ({
    url: `${baseUrl}/projects/${p.id}`,
    lastModified: new Date(p.updated_at),
    changeFrequency: 'daily' as const,
    priority: 0.6,
  }))

  return [...staticPages, ...companyPages, ...projectPages]
}

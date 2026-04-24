import { createAdminClient } from '@/lib/supabase/admin'

export interface SitemapEntry {
  id: string
  updated_at: string
}

/**
 * Fetch all active companies for sitemap generation (id + updated_at only).
 */
export async function getActiveCompaniesForSitemap(): Promise<SitemapEntry[]> {
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('companies')
    .select('id, updated_at')
    .eq('status', 'active')
    .limit(50000)

  if (error || !data) {
    console.error('[sitemap] Failed to fetch companies:', error)
    return []
  }

  return data as SitemapEntry[]
}

/**
 * Fetch all published projects (with active company) for sitemap generation.
 */
export async function getPublishedProjectsForSitemap(): Promise<SitemapEntry[]> {
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('projects')
    .select('id, updated_at, companies!inner(id)')
    .eq('status', 'published')
    .eq('listing_paused', false)
    .eq('companies.status', 'active')
    .limit(50000)

  if (error || !data) {
    console.error('[sitemap] Failed to fetch projects:', error)
    return []
  }

  return data as SitemapEntry[]
}

/**
 * Public route detection logic shared between middleware and tests.
 * Extracted for testability.
 */

/**
 * Check if a pathname matches a public SEO page route.
 * Only matches specific ID patterns to prevent exposing future management routes.
 *
 * - /companies/cmp_[22chars] — company detail page
 * - /projects/prj_[22chars] — project detail page
 */
export function isPublicSeoRoute(pathname: string): boolean {
  // Company detail: /companies/cmp_xxx (22 base62 chars)
  if (/^\/companies\/cmp_[A-Za-z0-9]{22}\/?$/.test(pathname)) return true
  // Project detail: /projects/prj_xxx (22 base62 chars)
  if (/^\/projects\/prj_[A-Za-z0-9]{22}\/?$/.test(pathname)) return true
  return false
}

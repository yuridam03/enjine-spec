import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, it, expect } from 'vitest'

/**
 * Admin brand design verification tests (Task 45-8-2)
 *
 * Verify that brand design tokens are correctly applied to admin
 * list pages (4) and detail pages (3).
 */

const srcRoot = resolve(__dirname, '../../../')

function readComponent(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf-8')
}

// ─── List Pages: Common Brand Patterns ──────────────────────────────

describe.each([
  { name: '企業管理', path: 'app/admin/companies/page.tsx' },
  { name: '案件管理', path: 'app/admin/projects/page.tsx' },
  { name: '求人管理', path: 'app/admin/job-postings/page.tsx' },
  { name: '反社チェック管理', path: 'app/admin/antisocial-checks/page.tsx' },
])('$name list page brand design', ({ path }) => {
  const src = () => readComponent(path)

  it('should apply font-serif to page heading', () => {
    expect(src()).toContain('font-serif text-2xl font-bold text-stone-900')
  })

  it('should use brand-primary for active tab', () => {
    const content = src()
    expect(content).toContain('border-brand-primary text-brand-primary')
  })

  it('should use brand-primary for search input focus ring', () => {
    const content = src()
    expect(content).toContain('focus:ring-brand-primary')
    expect(content).toContain('focus:border-brand-primary')
  })

  it('should use hover:underline on table links', () => {
    expect(src()).toContain('hover:underline')
  })
})

// Tab badge counts (projects and job-postings only)
describe.each([
  { name: '案件管理', path: 'app/admin/projects/page.tsx' },
  { name: '求人管理', path: 'app/admin/job-postings/page.tsx' },
])('$name tab badge brand design', ({ path }) => {
  const src = () => readComponent(path)

  it('should use brand-primary-light for active tab badge', () => {
    expect(src()).toContain('bg-brand-primary-light text-brand-primary')
  })
})

// ─── Detail Pages: Common Brand Patterns ────────────────────────────

describe.each([
  { name: '企業詳細', path: 'app/admin/companies/[id]/page.tsx' },
  { name: '案件詳細', path: 'app/admin/projects/[id]/page.tsx' },
  { name: '求人詳細', path: 'app/admin/job-postings/[id]/page.tsx' },
])('$name detail page brand design', ({ path }) => {
  const src = () => readComponent(path)

  it('should apply font-serif to page heading (h1)', () => {
    expect(src()).toContain('font-serif text-2xl font-bold text-stone-900')
  })

  it('should use hover:text-brand-primary on back link', () => {
    expect(src()).toContain('hover:text-brand-primary')
  })

  it('should use text-stone-600 as base color for back link', () => {
    const content = src()
    // Back link should use text-stone-600 (not text-stone-500)
    expect(content).toMatch(/text-stone-600\s+hover:text-brand-primary/)
  })

  it('should apply font-serif to all section headings (h2)', () => {
    const content = src()
    // All h2 section headings should include font-serif
    const h2Matches = content.match(/<h2\s+className="[^"]*">/g) || []
    expect(h2Matches.length).toBeGreaterThan(0)
    for (const h2 of h2Matches) {
      expect(h2).toContain('font-serif')
    }
  })
})

// Detail pages with reject modals
describe.each([
  { name: '企業詳細', path: 'app/admin/companies/[id]/page.tsx' },
  { name: '案件詳細', path: 'app/admin/projects/[id]/page.tsx' },
  { name: '求人詳細', path: 'app/admin/job-postings/[id]/page.tsx' },
])('$name modal brand design', ({ path }) => {
  const src = () => readComponent(path)

  it('should use bg-brand-primary/50 for modal overlay', () => {
    expect(src()).toContain('bg-brand-primary/50')
  })

  it('should use brand-primary for modal textarea focus ring', () => {
    const content = src()
    expect(content).toContain('focus:ring-brand-primary')
    expect(content).toContain('focus:border-brand-primary')
  })
})

// ─── Semantic colors preserved ──────────────────────────────────────

describe('Action buttons maintain semantic colors', () => {
  it('company detail: approve=green, reject=amber, suspend=red', () => {
    const src = readComponent('app/admin/companies/[id]/page.tsx')
    expect(src).toContain('bg-green-600')
    expect(src).toContain('bg-amber-600')
    expect(src).toContain('bg-red-600')
  })

  it('project detail: approve=green, reject=amber', () => {
    const src = readComponent('app/admin/projects/[id]/page.tsx')
    expect(src).toContain('bg-green-600')
    expect(src).toContain('bg-amber-600')
  })

  it('job-posting detail: approve=green, reject=amber', () => {
    const src = readComponent('app/admin/job-postings/[id]/page.tsx')
    expect(src).toContain('bg-green-600')
    expect(src).toContain('bg-amber-600')
  })

  it('antisocial-checks: approve=green, reject=red', () => {
    const src = readComponent('app/admin/antisocial-checks/page.tsx')
    expect(src).toContain('bg-green-600')
    expect(src).toContain('bg-red-600')
  })
})

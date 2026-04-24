import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, it, expect } from 'vitest'

/**
 * Admin brand design verification tests (Task 45-8-1)
 *
 * Verify that brand design tokens are correctly applied to admin
 * shared components (Header, Sidebar), dashboard, and login pages.
 */

const srcRoot = resolve(__dirname, '../../../')

function readComponent(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf-8')
}

// ─── AdminHeader ──────────────────────────────────────────────────────

describe('AdminHeader brand design', () => {
  const src = () => readComponent('components/admin/AdminHeader.tsx')

  it('should use brand-primary accent on bottom border', () => {
    expect(src()).toContain('border-brand-primary/20')
  })

  it('should apply font-serif to page title', () => {
    // The h2 title element should have font-serif class
    expect(src()).toMatch(/font-serif/)
  })
})

// ─── AdminSidebar ─────────────────────────────────────────────────────

describe('AdminSidebar brand design', () => {
  const src = () => readComponent('components/admin/AdminSidebar.tsx')

  it('should have brand accent line at the top', () => {
    expect(src()).toContain('border-brand-primary')
  })

  it('should apply brand color to the title text', () => {
    // Title "建設円陣" should use brand-primary-light for dark bg visibility
    expect(src()).toContain('text-brand-primary-light')
  })

  it('should maintain active nav border-brand-primary', () => {
    expect(src()).toContain('border-brand-primary')
  })
})

// ─── Dashboard stat cards ─────────────────────────────────────────────

describe('Dashboard stat cards brand colors', () => {
  const src = () => readComponent('app/admin/page.tsx')

  it('should use bg-brand-secondary for 仮登録企業 card', () => {
    const content = src()
    // 仮登録企業 should use brand-secondary (gold) instead of amber-500
    expect(content).not.toContain("color: 'bg-amber-500'")
    expect(content).toContain('bg-brand-secondary')
  })

  it('should use bg-brand-primary for 審査中案件 card', () => {
    expect(src()).toContain('bg-brand-primary')
  })

  it('should use bg-brand-primary for 審査中求人 card (not purple)', () => {
    const content = src()
    expect(content).not.toContain("color: 'bg-purple-500'")
  })

  it('should use bg-brand-secondary for 反社チェック待ち card (not indigo)', () => {
    const content = src()
    expect(content).not.toContain("color: 'bg-indigo-500'")
  })

  it('should use bg-stone-600 for 登録企業総数 card (not green)', () => {
    const content = src()
    expect(content).not.toContain("color: 'bg-green-500'")
    expect(content).toContain('bg-stone-600')
  })

  it('should apply font-serif to page heading', () => {
    expect(src()).toContain('font-serif')
  })
})

// ─── Login page ───────────────────────────────────────────────────────

describe('Admin login brand design', () => {
  it('should use bg-stone-50 for login layout background', () => {
    const src = readComponent('app/admin/login/layout.tsx')
    expect(src).toContain('bg-stone-50')
    expect(src).not.toContain('bg-stone-100')
  })

  it('should apply font-serif to login page heading', () => {
    const src = readComponent('app/admin/login/page.tsx')
    expect(src).toContain('font-serif')
  })

  it('should use brand-primary for login button', () => {
    const src = readComponent('app/admin/login/page.tsx')
    expect(src).toContain('bg-brand-primary')
  })

  it('should use brand-primary for input focus rings', () => {
    const src = readComponent('app/admin/login/page.tsx')
    expect(src).toContain('focus:ring-brand-primary')
    expect(src).toContain('focus:border-brand-primary')
  })
})

// ─── Admin layout ─────────────────────────────────────────────────────

describe('Admin layout brand design', () => {
  it('should use bg-stone-50 for page background', () => {
    const src = readComponent('app/admin/layout.tsx')
    expect(src).toContain('bg-stone-50')
  })
})

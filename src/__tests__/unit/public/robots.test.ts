// @vitest-environment node
import { describe, it, expect, afterEach } from 'vitest'

const BASE_URL = 'https://enjine.example.com'
const originalEnv = process.env.NEXT_PUBLIC_BASE_URL

afterEach(() => {
  if (originalEnv !== undefined) {
    process.env.NEXT_PUBLIC_BASE_URL = originalEnv
  } else {
    delete process.env.NEXT_PUBLIC_BASE_URL
  }
})

import robots from '@/app/robots'

describe('robots', () => {
  it('allows root path', () => {
    process.env.NEXT_PUBLIC_BASE_URL = BASE_URL
    const result = robots()
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules]
    expect(rules[0].allow).toBe('/')
  })

  it('applies to all user agents', () => {
    process.env.NEXT_PUBLIC_BASE_URL = BASE_URL
    const result = robots()
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules]
    expect(rules[0].userAgent).toBe('*')
  })

  it('disallows protected routes', () => {
    process.env.NEXT_PUBLIC_BASE_URL = BASE_URL
    const result = robots()
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules]
    const disallow = rules[0].disallow as string[]

    expect(disallow).toContain('/api/')
    expect(disallow).toContain('/company/')
    expect(disallow).toContain('/profile/')
    expect(disallow).toContain('/messages/')
    expect(disallow).toContain('/notifications/')
    expect(disallow).toContain('/settings/')
    expect(disallow).toContain('/dashboard/')
    expect(disallow).toContain('/admin/')
    expect(disallow).toContain('/auth/')
    expect(disallow).toContain('/search/')
  })

  it('includes sitemap URL', () => {
    process.env.NEXT_PUBLIC_BASE_URL = BASE_URL
    const result = robots()
    expect(result.sitemap).toBe(`${BASE_URL}/sitemap.xml`)
  })

  it('uses fallback URL when NEXT_PUBLIC_BASE_URL is not set', () => {
    delete process.env.NEXT_PUBLIC_BASE_URL
    const result = robots()
    expect(result.sitemap).toBe('https://enjine.app/sitemap.xml')
  })
})

/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest'

import { buildAdminOrIlikeFilter } from '@/lib/admin/search'

describe('buildAdminOrIlikeFilter', () => {
  it('wraps reserved characters in quoted PostgREST patterns', () => {
    expect(buildAdminOrIlikeFilter(['title', 'companies.name'], '渋谷,新宿(夜勤)')).toBe(
      'title.ilike.%22*渋谷,新宿(夜勤)*%22,companies.name.ilike.%22*渋谷,新宿(夜勤)*%22',
    )
  })

  it('escapes wildcard and quote characters inside the search term', () => {
    expect(buildAdminOrIlikeFilter(['title'], '100%_"quote"*')).toBe(
      'title.ilike.%22*100\\%\\_\\"quote\\"\\**%22',
    )
  })
})

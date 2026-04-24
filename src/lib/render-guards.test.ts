import { describe, expect, it } from 'vitest'
import {
  filterSafeDisplayValues,
  getSafeDisplayText,
  looksLikeSuspiciousText,
  shouldRenderAntiSocialBadge,
  serializeJsonLdForScript
} from './render-guards'

const SUSPICIOUS_HEX = 'deadbeef'.repeat(8)

describe('looksLikeSuspiciousText', () => {
  it('flags long hex payloads that should not be rendered to users', () => {
    expect(looksLikeSuspiciousText(SUSPICIOUS_HEX)).toBe(true)
  })

  it('does not flag ordinary UI copy', () => {
    expect(looksLikeSuspiciousText('東京都内の木造住宅工事')).toBe(false)
    expect(looksLikeSuspiciousText('abc123')).toBe(false)
  })
})

describe('getSafeDisplayText', () => {
  it('returns the provided fallback for suspicious payloads', () => {
    expect(getSafeDisplayText(SUSPICIOUS_HEX, '確認中')).toBe('確認中')
  })

  it('returns trimmed text for ordinary values', () => {
    expect(getSafeDisplayText('  通常テキスト  ', '確認中')).toBe('通常テキスト')
  })
})

describe('filterSafeDisplayValues', () => {
  it('drops suspicious entries from label arrays', () => {
    expect(filterSafeDisplayValues(['大工', SUSPICIOUS_HEX, '塗装'])).toEqual(['大工', '塗装'])
  })
})

describe('serializeJsonLdForScript', () => {
  it('escapes angle brackets to keep JSON-LD inside the script tag', () => {
    expect(
      serializeJsonLdForScript({
        name: '</script><p>露出</p>'
      })
    ).toContain('\\u003c/script\\u003e\\u003cp\\u003e露出\\u003c/p\\u003e')
  })
})

describe('shouldRenderAntiSocialBadge', () => {
  it('treats the legacy cleared status as a visible badge', () => {
    expect(shouldRenderAntiSocialBadge('cleared')).toBe(true)
  })

  it('shows the badge for verified companies while the expiry is still active', () => {
    expect(shouldRenderAntiSocialBadge('verified', '2099-01-01T00:00:00.000Z')).toBe(true)
  })

  it('hides the badge once a verified anti-social check is expired', () => {
    expect(shouldRenderAntiSocialBadge('verified', '2020-01-01T00:00:00.000Z')).toBe(false)
  })

  it('hides the badge for non-passed statuses', () => {
    expect(shouldRenderAntiSocialBadge('none')).toBe(false)
    expect(shouldRenderAntiSocialBadge('pending')).toBe(false)
    expect(shouldRenderAntiSocialBadge('failed')).toBe(false)
  })
})

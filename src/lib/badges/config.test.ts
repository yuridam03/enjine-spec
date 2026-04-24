import { describe, it, expect } from 'vitest'
import { BADGE_CONFIGS, BADGE_DISPLAY_ORDER } from './config'
import type { BadgeType } from '@/types/domain'

describe('BADGE_CONFIGS', () => {
  const ALL_BADGE_TYPES: BadgeType[] = [
    'identity', 'corporate', 'construction_license',
    'insurance', 'ccus', 'greensite', 'antisocial',
  ]

  it('should have config for all 7 badge types', () => {
    for (const type of ALL_BADGE_TYPES) {
      expect(BADGE_CONFIGS[type]).toBeDefined()
      expect(BADGE_CONFIGS[type].type).toBe(type)
    }
  })

  it('should have label for each badge type', () => {
    for (const type of ALL_BADGE_TYPES) {
      expect(BADGE_CONFIGS[type].label).toBeTruthy()
      expect(typeof BADGE_CONFIGS[type].label).toBe('string')
    }
  })

  it('should have valid hex colors for normal state', () => {
    const hexRegex = /^#[0-9a-fA-F]{6}$/
    for (const type of ALL_BADGE_TYPES) {
      const { colors } = BADGE_CONFIGS[type]
      expect(colors.bg).toMatch(hexRegex)
      expect(colors.border).toMatch(hexRegex)
      expect(colors.text).toMatch(hexRegex)
      expect(colors.icon).toMatch(hexRegex)
    }
  })

  it('should have valid hex colors for expired state', () => {
    const hexRegex = /^#[0-9a-fA-F]{6}$/
    for (const type of ALL_BADGE_TYPES) {
      const { expiredColors } = BADGE_CONFIGS[type]
      expect(expiredColors.bg).toMatch(hexRegex)
      expect(expiredColors.border).toMatch(hexRegex)
      expect(expiredColors.text).toMatch(hexRegex)
      expect(expiredColors.icon).toMatch(hexRegex)
    }
  })

  it('should have distinct normal colors per badge type', () => {
    const bgSet = new Set(ALL_BADGE_TYPES.map(t => BADGE_CONFIGS[t].colors.bg))
    expect(bgSet.size).toBe(7)
  })

  it('should have uniform expired colors (all grey)', () => {
    const firstExpired = BADGE_CONFIGS.identity.expiredColors
    for (const type of ALL_BADGE_TYPES) {
      expect(BADGE_CONFIGS[type].expiredColors).toEqual(firstExpired)
    }
  })
})

describe('BADGE_DISPLAY_ORDER', () => {
  it('should contain all 7 badge types', () => {
    expect(BADGE_DISPLAY_ORDER).toHaveLength(7)
  })

  it('should follow the specification order', () => {
    expect(BADGE_DISPLAY_ORDER).toEqual([
      'identity', 'corporate', 'construction_license',
      'insurance', 'ccus', 'greensite', 'antisocial',
    ])
  })

  it('should have no duplicates', () => {
    const unique = new Set(BADGE_DISPLAY_ORDER)
    expect(unique.size).toBe(BADGE_DISPLAY_ORDER.length)
  })
})

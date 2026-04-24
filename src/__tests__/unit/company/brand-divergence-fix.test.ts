import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

const COMPONENTS_DIR = join(__dirname, '..', '..', '..', 'components', 'company')
const APP_DIR = join(__dirname, '..', '..', '..', 'app', 'company')

function readComponent(filename: string): string {
  return readFileSync(join(COMPONENTS_DIR, filename), 'utf-8')
}

function readAppFile(relativePath: string): string {
  return readFileSync(join(APP_DIR, relativePath), 'utf-8')
}

describe('Task 45-5: Company dashboard brand divergence fixes', () => {
  // Divergence #1: layout.tsx bg-white → bg-stone-50
  describe('company/layout.tsx — off-white background', () => {
    let src: string
    beforeAll(() => {
      src = readAppFile('layout.tsx')
    })

    it('uses bg-stone-50 for page background (off-white unified)', () => {
      expect(src).toContain('bg-stone-50')
    })

    it('does not use bg-white as page background', () => {
      // bg-white should not appear as the root background
      // (child components like cards may still use bg-white)
      expect(src).not.toContain('bg-white')
    })
  })

  // Divergence #2: CompanyEditForm h2 font-serif
  describe('CompanyEditForm.tsx — h2 font-serif', () => {
    let src: string
    beforeAll(() => {
      src = readComponent('CompanyEditForm.tsx')
    })

    it('h2 heading has font-serif class', () => {
      // The h2 "基本情報" heading should include font-serif
      expect(src).toMatch(/class[Nn]ame="[^"]*font-serif[^"]*"/)
    })
  })

  // Divergence #3: InviteSection h3 font-serif
  describe('InviteSection.tsx — h3 font-serif', () => {
    let src: string
    beforeAll(() => {
      src = readComponent('InviteSection.tsx')
    })

    it('h3 heading has font-serif class', () => {
      expect(src).toMatch(/<h3[^>]*class[Nn]ame="[^"]*font-serif[^"]*"/)
    })
  })

  // Divergence #4: MemberList h3 font-serif
  describe('MemberList.tsx — h3 font-serif', () => {
    let src: string
    beforeAll(() => {
      src = readComponent('MemberList.tsx')
    })

    it('h3 heading has font-serif class', () => {
      expect(src).toMatch(/<h3[^>]*class[Nn]ame="[^"]*font-serif[^"]*"/)
    })
  })

  // Divergence #6: ReferralList spinner color
  describe('ReferralList.tsx — spinner brand color', () => {
    let src: string
    beforeAll(() => {
      src = readComponent('ReferralList.tsx')
    })

    it('spinner uses border-t-brand-primary, not blue-600', () => {
      expect(src).toContain('border-t-brand-primary')
    })

    it('does not use non-brand blue-600 for spinner', () => {
      expect(src).not.toContain('border-t-blue-600')
    })
  })

  // Divergence #7: ReferralSection h3 font-serif
  describe('ReferralSection.tsx — h3 font-serif', () => {
    let src: string
    beforeAll(() => {
      src = readComponent('ReferralSection.tsx')
    })

    it('h3 heading has font-serif class', () => {
      expect(src).toMatch(/<h3[^>]*class[Nn]ame="[^"]*font-serif[^"]*"/)
    })
  })
})

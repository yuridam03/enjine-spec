import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

const COMPONENTS_DIR = join(__dirname, '..', '..', 'components')

function readComponent(relativePath: string): string {
  return readFileSync(join(COMPONENTS_DIR, relativePath), 'utf-8')
}

describe('Task 45-6: Brand color unification — Project/Job/Search UI', () => {
  // ── Step 1: Status badges must use stone (warm gray), not slate (cool gray) ──
  describe('Step 1: Status badge slate→stone unification', () => {
    it('ProjectStatusBadge uses stone-100/700 for closed status, not slate', () => {
      const src = readComponent('projects/ProjectStatusBadge.tsx')
      expect(src).not.toContain('slate-')
      expect(src).toContain('bg-stone-100 text-stone-700')
    })

    it('JobPostingStatusBadge uses stone-100/700 for closed status, not slate', () => {
      const src = readComponent('job-postings/JobPostingStatusBadge.tsx')
      expect(src).not.toContain('slate-')
      expect(src).toContain('bg-stone-100 text-stone-700')
    })
  })

  // ── Step 2: Badges — verification/referral color unification ──
  describe('Step 2: Badge color unification', () => {
    describe('BadgeDisplay.tsx', () => {
      let src: string
      beforeAll(() => {
        src = readComponent('search/BadgeDisplay.tsx')
      })

      it('identity verification badge uses Concept C hex colors via config', () => {
        // Concept C: badges use inline hex styles from BADGE_CONFIGS, not Tailwind classes
        expect(src).toContain('BADGE_CONFIGS')
      })

      it('gold referral badge uses brand-secondary-light/text', () => {
        expect(src).toContain('bg-brand-secondary-light text-brand-secondary-text')
      })

      it('bronze referral badge uses amber-50/700', () => {
        expect(src).toContain('bg-amber-50 text-amber-700')
      })

      it('does not use bg-green-100 for badges', () => {
        expect(src).not.toContain('bg-green-100')
      })

      it('does not use bg-yellow-100 for badges', () => {
        expect(src).not.toContain('bg-yellow-100')
      })

      it('does not use bg-orange-100 for badges', () => {
        expect(src).not.toContain('bg-orange-100')
      })
    })

    describe('ProjectPageContent.tsx', () => {
      let src: string
      beforeAll(() => {
        src = readComponent('public/ProjectPageContent.tsx')
      })

      it('verification badges use emerald-50/700', () => {
        expect(src).toContain('bg-emerald-50')
        expect(src).toContain('text-emerald-700')
      })

      it('referral badge uses brand-secondary-light/text', () => {
        expect(src).toContain('bg-brand-secondary-light')
        expect(src).toContain('text-brand-secondary-text')
      })

      it('does not use bg-green-100 for verification badges', () => {
        expect(src).not.toContain('bg-green-100')
      })

      it('does not use bg-yellow-100 for referral badges', () => {
        expect(src).not.toContain('bg-yellow-100')
      })

      it('does not use text-green-800 (unified to 700)', () => {
        expect(src).not.toContain('text-green-800')
      })

      it('does not use text-yellow-800 (unified to brand-secondary-text)', () => {
        expect(src).not.toContain('text-yellow-800')
      })
    })
  })

  // ── Step 3: Star rating and warning color ──
  describe('Step 3: Star rating / warning color unification', () => {
    it('CompanySearchCard uses text-amber-500 for star rating, not text-yellow-600', () => {
      const src = readComponent('search/CompanySearchCard.tsx')
      expect(src).toContain('text-amber-500')
      expect(src).not.toContain('text-yellow-600')
    })

    it('UserDetailView uses text-amber-500 for star rating, not text-yellow-600', () => {
      const src = readComponent('search/UserDetailView.tsx')
      expect(src).toContain('text-amber-500')
      expect(src).not.toContain('text-yellow-600')
    })

    it('JobPostingImageUpload uses text-brand-secondary for limit warning, not text-yellow-600', () => {
      const src = readComponent('job-postings/JobPostingImageUpload.tsx')
      expect(src).toContain('text-brand-secondary')
      expect(src).not.toContain('text-yellow-600')
    })
  })

  // ── Step 4: Error / warning banner color unification ──
  describe('Step 4: Error/warning banner color unification', () => {
    describe('ProjectDetail.tsx', () => {
      let src: string
      beforeAll(() => {
        src = readComponent('projects/ProjectDetail.tsx')
      })

      it('uses amber for under_review banner, not yellow', () => {
        expect(src).toContain('border-amber-200')
        expect(src).toContain('bg-amber-50')
        expect(src).toContain('text-amber-700')
        expect(src).not.toContain('yellow-')
      })

      it('uses text-red-700 consistently for error text, not text-red-800', () => {
        expect(src).not.toContain('text-red-800')
      })
    })

    describe('ProjectForm.tsx', () => {
      let src: string
      beforeAll(() => {
        src = readComponent('projects/ProjectForm.tsx')
      })

      it('uses text-red-600 for required marks, not text-red-500', () => {
        expect(src).not.toMatch(/text-red-500(?!.*focus)/)
      })
    })

    describe('JobPostingDetail.tsx', () => {
      let src: string
      beforeAll(() => {
        src = readComponent('job-postings/JobPostingDetail.tsx')
      })

      it('uses amber for under_review banner, not yellow', () => {
        expect(src).toContain('border-amber-200')
        expect(src).toContain('bg-amber-50')
        expect(src).toContain('text-amber-700')
        expect(src).not.toContain('yellow-')
      })

      it('uses text-red-700 consistently for error text, not text-red-800', () => {
        expect(src).not.toContain('text-red-800')
      })
    })

    describe('JobPostingForm.tsx', () => {
      let src: string
      beforeAll(() => {
        src = readComponent('job-postings/JobPostingForm.tsx')
      })

      it('uses text-red-600 for required marks, not text-red-500', () => {
        expect(src).not.toMatch(/text-red-500(?!.*focus)/)
      })
    })
  })
})

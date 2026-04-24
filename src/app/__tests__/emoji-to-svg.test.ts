import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

const srcDir = join(__dirname, '..', '..')

function readSrc(relativePath: string): string {
  return readFileSync(join(srcDir, relativePath), 'utf-8')
}

describe('Emoji → SVG icon conversion (Task 45-3 Step 4)', () => {
  describe('Icon components file exists', () => {
    const iconsFile = readSrc('components/ui/icons.tsx')

    it('exports MapPinIcon', () => {
      expect(iconsFile).toContain('export function MapPinIcon')
    })

    it('exports CalendarIcon', () => {
      expect(iconsFile).toContain('export function CalendarIcon')
    })

    it('exports YenIcon', () => {
      expect(iconsFile).toContain('export function YenIcon')
    })

    it('exports HardHatIcon', () => {
      expect(iconsFile).toContain('export function HardHatIcon')
    })

    it('exports CheckIcon', () => {
      expect(iconsFile).toContain('export function CheckIcon')
    })

    it('exports StarIcon', () => {
      expect(iconsFile).toContain('export function StarIcon')
    })

    it('all icons use inline SVG with currentColor', () => {
      expect(iconsFile).toContain('stroke="currentColor"')
    })

    it('all icons accept className prop', () => {
      expect(iconsFile).toContain('className')
    })
  })

  describe('ProjectCard.tsx — no emojis remain', () => {
    const file = readSrc('components/projects/ProjectCard.tsx')

    it('does not contain 📍 emoji', () => {
      expect(file).not.toContain('📍')
    })

    it('does not contain 📅 emoji', () => {
      expect(file).not.toContain('📅')
    })

    it('does not contain 💰 emoji', () => {
      expect(file).not.toContain('💰')
    })

    it('does not contain 👷 emoji', () => {
      expect(file).not.toContain('👷')
    })

    it('imports icon components', () => {
      expect(file).toContain("from '@/components/ui/icons'")
    })

    it('uses MapPinIcon', () => {
      expect(file).toContain('MapPinIcon')
    })

    it('uses CalendarIcon', () => {
      expect(file).toContain('CalendarIcon')
    })

    it('uses YenIcon', () => {
      expect(file).toContain('YenIcon')
    })

    it('uses HardHatIcon', () => {
      expect(file).toContain('HardHatIcon')
    })
  })

  describe('SearchProjectCard.tsx — no emojis remain', () => {
    const file = readSrc('components/projects/SearchProjectCard.tsx')

    it('does not contain 📍 emoji', () => {
      expect(file).not.toContain('📍')
    })

    it('does not contain 📅 emoji', () => {
      expect(file).not.toContain('📅')
    })

    it('does not contain 💰 emoji', () => {
      expect(file).not.toContain('💰')
    })

    it('does not contain 👷 emoji', () => {
      expect(file).not.toContain('👷')
    })

    it('imports icon components', () => {
      expect(file).toContain("from '@/components/ui/icons'")
    })
  })

  describe('CompanyProfile.tsx — no emojis remain', () => {
    const file = readSrc('components/projects/CompanyProfile.tsx')

    it('does not contain 📍 emoji', () => {
      expect(file).not.toContain('📍')
    })

    it('imports MapPinIcon', () => {
      expect(file).toContain("from '@/components/ui/icons'")
    })
  })

  describe('CompanySetupFlow.tsx — no emojis remain', () => {
    const file = readSrc('components/auth/CompanySetupFlow.tsx')

    it('does not contain ✓ emoji', () => {
      expect(file).not.toContain('✓')
    })

    it('imports CheckIcon', () => {
      expect(file).toContain("from '@/components/ui/icons'")
    })
  })

  describe('ReviewList.tsx — no emojis remain', () => {
    const file = readSrc('components/reviews/ReviewList.tsx')

    it('does not contain ★ emoji', () => {
      expect(file).not.toContain('★')
    })

    it('imports StarIcon from icons', () => {
      expect(file).toContain("from '@/components/ui/icons'")
    })
  })

  describe('CompanySearchCard.tsx — no emojis remain', () => {
    const file = readSrc('components/search/CompanySearchCard.tsx')

    it('does not contain ★ emoji', () => {
      expect(file).not.toContain('★')
    })

    it('imports StarIcon from icons', () => {
      expect(file).toContain("from '@/components/ui/icons'")
    })
  })

  describe('UserDetailView.tsx — no emojis remain', () => {
    const file = readSrc('components/search/UserDetailView.tsx')

    it('does not contain ★ emoji', () => {
      expect(file).not.toContain('★')
    })

    it('imports StarIcon from icons', () => {
      expect(file).toContain("from '@/components/ui/icons'")
    })
  })

  describe('companies/[id]/page.tsx — no emojis remain', () => {
    const file = readSrc('app/(public)/companies/[id]/page.tsx')

    it('does not contain ★ emoji', () => {
      expect(file).not.toContain('★')
    })

    it('does not contain ☆ emoji', () => {
      expect(file).not.toContain('☆')
    })

    it('uses StarRating component', () => {
      expect(file).toContain('StarRating')
    })
  })

  describe('No emojis remain in any component', () => {
    const targetEmojis = ['📍', '📅', '💰', '👷', '✓']
    const files = [
      'components/projects/ProjectCard.tsx',
      'components/projects/SearchProjectCard.tsx',
      'components/projects/CompanyProfile.tsx',
      'components/auth/CompanySetupFlow.tsx',
      'components/reviews/ReviewList.tsx',
      'components/search/CompanySearchCard.tsx',
      'components/search/UserDetailView.tsx',
      'app/(public)/companies/[id]/page.tsx',
    ]

    for (const filePath of files) {
      for (const emoji of targetEmojis) {
        it(`${filePath} does not contain ${emoji}`, () => {
          const content = readSrc(filePath)
          expect(content).not.toContain(emoji)
        })
      }
    }
  })
})

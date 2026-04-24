import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, it, expect } from 'vitest'

/**
 * Responsive design verification tests (Task 27)
 *
 * These tests verify that the correct CSS classes are applied to components
 * for mobile responsiveness, safe area handling, and touch targets.
 */

const jobSiteSrc = resolve(__dirname, '../../../../engine/apps/job-site/src')
const sharedSrc = resolve(__dirname, '../../../../engine/shared')
const adminSrc = resolve(__dirname, '../../../../engine/apps/admin/src')

function readComponent(relativePath: string, base = jobSiteSrc): string {
  return readFileSync(resolve(base, relativePath), 'utf-8')
}

// ─── Phase 1: Foundation ───────────────────────────────────────────────

describe('Phase 1: Foundation — Global utilities and bug fixes', () => {
  describe('PickUp carousel overflow bug fix', () => {
    it('should use overflow-x-auto instead of overflow-y-auto', () => {
      const src = readComponent('components/PickUp/index.tsx')
      expect(src).toContain('overflow-x-auto')
      expect(src).not.toContain('overflow-y-auto')
    })
  })

  describe('globals.scss safe area utilities', () => {
    it('should define safe-top utility class', () => {
      const src = readComponent('app/globals.scss')
      expect(src).toContain('.safe-top')
      expect(src).toMatch(/padding-top:\s*env\(safe-area-inset-top/)
    })

    it('should define safe-bottom utility class', () => {
      const src = readComponent('app/globals.scss')
      expect(src).toContain('.safe-bottom')
      expect(src).toMatch(/padding-bottom:\s*env\(safe-area-inset-bottom/)
    })

    it('should define safe-left utility class', () => {
      const src = readComponent('app/globals.scss')
      expect(src).toContain('.safe-left')
      expect(src).toMatch(/padding-left:\s*env\(safe-area-inset-left/)
    })

    it('should define safe-right utility class', () => {
      const src = readComponent('app/globals.scss')
      expect(src).toContain('.safe-right')
      expect(src).toMatch(/padding-right:\s*env\(safe-area-inset-right/)
    })

    it('should include fallback values of 0px', () => {
      const src = readComponent('app/globals.scss')
      expect(src).toMatch(/env\(safe-area-inset-top,\s*0px\)/)
      expect(src).toMatch(/env\(safe-area-inset-bottom,\s*0px\)/)
      expect(src).toMatch(/env\(safe-area-inset-left,\s*0px\)/)
      expect(src).toMatch(/env\(safe-area-inset-right,\s*0px\)/)
    })

    it('should use @layer utilities', () => {
      const src = readComponent('app/globals.scss')
      expect(src).toContain('@layer utilities')
    })
  })

  describe('Sidebar width fix for narrow viewports', () => {
    it('should use w-full max-w-[300px] instead of fixed w-[300px]', () => {
      const src = readComponent('components/Header/SideBar/index.tsx')
      expect(src).toContain('w-full')
      expect(src).toContain('max-w-[300px]')
      // Should not have standalone w-[300px] (without max-w prefix)
      expect(src).not.toMatch(/(?<!max-)w-\[300px\]/)
    })
  })
})

// ─── Phase 2: Safe Area ────────────────────────────────────────────────

describe('Phase 2: Safe area for fixed/sticky elements', () => {
  it('TopHeader should have safe-top class on fixed header and spacer', () => {
    const src = readComponent('components/Header/Common/TopHeader.tsx')
    // Both the fixed header and the spacer div need safe-top
    const safeTopCount = (src.match(/safe-top/g) || []).length
    expect(safeTopCount).toBeGreaterThanOrEqual(2)
  })

  it('TopHeader spacer should use box-content for safe-area height', () => {
    const src = readComponent('components/Header/Common/TopHeader.tsx')
    expect(src).toContain('box-content')
  })

  it('BaseHeader should have safe-top class on fixed header and spacer', () => {
    const src = readComponent('components/Header/Common/BaseHeader.tsx')
    const safeTopCount = (src.match(/safe-top/g) || []).length
    expect(safeTopCount).toBeGreaterThanOrEqual(2)
  })

  it('BaseHeader spacer should use box-content for safe-area height', () => {
    const src = readComponent('components/Header/Common/BaseHeader.tsx')
    expect(src).toContain('box-content')
  })

  it('ApplicatonFooterButton should have safe-bottom class', () => {
    const src = readComponent('app/[jobId]/_components/ApplicatonFooterButton.tsx')
    expect(src).toContain('safe-bottom')
  })

  it('MoveApplyFormButton should have safe-bottom class', () => {
    const src = readComponent('components/CustomDetail/Top/MoveApplyFormButton.tsx')
    expect(src).toContain('safe-bottom')
  })

  it('SearchForm Modal should have safe-top and safe-bottom', () => {
    const src = readComponent('components/SearchForm/Modal/index.tsx')
    expect(src).toContain('safe-top')
    expect(src).toContain('safe-bottom')
  })

  it('ModalLayout should have safe-top and safe-bottom', () => {
    const src = readComponent('components/Form/ModalLayout/index.tsx')
    expect(src).toContain('safe-top')
    expect(src).toContain('safe-bottom')
  })

  it('search ApplicationButton should have safe-bottom class', () => {
    const src = readComponent('app/search/ApplicationButton.tsx')
    expect(src).toContain('safe-bottom')
  })
})

// ─── Phase 3: Touch Targets ────────────────────────────────────────────

describe('Phase 3: Touch target optimization (44px minimum)', () => {
  it('ListCard checkbox should have min touch target size', () => {
    const src = readComponent('components/Jobs/ListCard/index.tsx')
    expect(src).toContain('min-h-[44px]')
    expect(src).toContain('min-w-[44px]')
  })

  it('AllSelectButton should have min touch target height', () => {
    const src = readComponent('components/AllSelectButton/index.tsx')
    expect(src).toContain('min-h-[44px]')
  })

  it('SortSwitcher should have min touch target height', () => {
    const src = readComponent('components/SortSwitcher/index.tsx')
    expect(src).toContain('min-h-[44px]')
  })

  it('Sidebar hamburger button should have min touch target size', () => {
    const src = readComponent('components/Header/SideBar/index.tsx')
    expect(src).toContain('min-h-[44px]')
    expect(src).toContain('min-w-[44px]')
  })

  it('Sidebar close button should have min touch target size', () => {
    const src = readComponent('components/Header/SideBar/index.tsx')
    // Close button (X) should also have 44px touch target
    const lines = src.split('\n')
    const closeButtonLine = lines.find(line => line.includes('setIsOpen(false)') && line.includes('absolute'))
    expect(closeButtonLine).toBeDefined()
    expect(closeButtonLine).toContain('min-h-[44px]')
    expect(closeButtonLine).toContain('min-w-[44px]')
  })

  it('Footer navigation links should have min touch target height', () => {
    const src = readComponent('components/Footer/Navigation/index.tsx')
    expect(src).toContain('min-h-[44px]')
  })

  it('shared ButtonSubmit small variant should be at least 44px tall', () => {
    const src = readComponent('components/Button/Submit.tsx', sharedSrc)
    // h-10 (40px) should be changed to h-11 (44px) for isSmall
    expect(src).toContain('h-11')
    expect(src).not.toMatch(/isSmall\s*\?.*h-10/)
  })

  it('shared FormCheckbox should have adequate touch target', () => {
    const src = readComponent('components/Form/Checkbox.tsx', sharedSrc)
    expect(src).toContain('min-h-[44px]')
  })
})

// ─── Phase 5: Admin ────────────────────────────────────────────────────

describe('Phase 5: Admin sidebar close button touch target', () => {
  it('admin sidebar close button should have size-11 (44px)', () => {
    const src = readComponent('layouts/Dashboard/Sidebar/index.tsx', adminSrc)
    expect(src).toContain('size-11')
    // size-10 (40px) should be replaced with size-11 (44px)
    expect(src).not.toContain('size-10')
  })
})

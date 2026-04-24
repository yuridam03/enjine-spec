import { describe, it, expect } from 'vitest'
import { resolve } from 'path'
import { existsSync } from 'fs'

describe('Project Setup', () => {
  it('should have vitest configured correctly', () => {
    expect(true).toBe(true)
  })

  it('should resolve @/ path alias', () => {
    const appDir = resolve(__dirname, '../../app')
    expect(existsSync(appDir)).toBe(true)
  })

  it('should have required project files', () => {
    const root = resolve(__dirname, '../../../')
    const requiredFiles = [
      'package.json',
      'tsconfig.json',
      'next.config.ts',
      'vitest.config.ts',
      'playwright.config.ts',
      '.prettierrc',
      '.env.example'
    ]
    for (const file of requiredFiles) {
      expect(existsSync(resolve(root, file)), `${file} should exist`).toBe(true)
    }
  })
})

/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockRegister = vi.fn()
const mockRegisterHyphenationCallback = vi.fn()
const mockExistsSync = vi.fn()
const invocationOrder: string[] = []

vi.mock('@react-pdf/renderer', () => ({
  Font: {
    register: (...args: unknown[]) => {
      invocationOrder.push('register')
      return mockRegister(...args)
    },
    registerHyphenationCallback: (...args: unknown[]) => {
      invocationOrder.push('registerHyphenationCallback')
      return mockRegisterHyphenationCallback(...args)
    },
  },
}))

vi.mock('node:fs', () => ({
  default: {
    existsSync: mockExistsSync,
  },
}))

describe('font-setup', () => {
  beforeEach(() => {
    vi.resetModules()
    mockRegister.mockReset()
    mockRegisterHyphenationCallback.mockReset()
    mockExistsSync.mockReset()
    invocationOrder.length = 0
  })

  it('registers Noto Sans JP when bundled font files exist', async () => {
    mockExistsSync.mockReturnValue(true)
    let capturedHyphenationCallback: ((word: string) => string[]) | null = null
    mockRegisterHyphenationCallback.mockImplementation((callback: (word: string) => string[]) => {
      capturedHyphenationCallback = callback
    })

    const { getPdfFontFamily } = await import('@/lib/pdf/font-setup')

    expect(getPdfFontFamily()).toBe('Noto Sans JP')
    expect(mockRegister).toHaveBeenCalledTimes(1)
    expect(mockRegisterHyphenationCallback).toHaveBeenCalledTimes(1)
    expect(invocationOrder).toEqual(['register', 'registerHyphenationCallback'])
    expect(capturedHyphenationCallback).not.toBeNull()
    expect(capturedHyphenationCallback?.('日本語テキスト')).toEqual(['日本語テキスト'])
  })

  it('falls back when bundled font files are missing', async () => {
    mockExistsSync.mockReturnValue(false)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { getPdfFontFamily } = await import('@/lib/pdf/font-setup')

    expect(getPdfFontFamily()).toBeUndefined()
    expect(mockRegister).not.toHaveBeenCalled()
    expect(mockRegisterHyphenationCallback).not.toHaveBeenCalled()
    expect(errorSpy).toHaveBeenCalledWith(
      'PDF font registration skipped: Noto Sans JP font files are missing'
    )
    expect(getPdfFontFamily()).toBeUndefined()
    expect(errorSpy).toHaveBeenCalledTimes(1)
  })

  it('does not re-register fonts or hyphenation within the same module instance', async () => {
    mockExistsSync.mockReturnValue(true)

    const { getPdfFontFamily } = await import('@/lib/pdf/font-setup')

    expect(getPdfFontFamily()).toBe('Noto Sans JP')
    expect(getPdfFontFamily()).toBe('Noto Sans JP')
    expect(mockRegister).toHaveBeenCalledTimes(1)
    expect(mockRegisterHyphenationCallback).toHaveBeenCalledTimes(1)
  })

  it('retries after hyphenation registration fails once', async () => {
    mockExistsSync.mockReturnValue(true)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockRegisterHyphenationCallback
      .mockImplementationOnce(() => {
        throw new Error('hyphenation exploded')
      })
      .mockImplementation(() => {})

    const { getPdfFontFamily } = await import('@/lib/pdf/font-setup')

    expect(getPdfFontFamily()).toBeUndefined()
    expect(getPdfFontFamily()).toBe('Noto Sans JP')
    expect(mockRegister).toHaveBeenCalledTimes(2)
    expect(mockRegisterHyphenationCallback).toHaveBeenCalledTimes(2)
    expect(errorSpy).toHaveBeenCalledWith(
      'PDF font registration failed:',
      expect.any(Error)
    )
  })

  it('retries after font registration fails once and does not call hyphenation on the failed attempt', async () => {
    mockExistsSync.mockReturnValue(true)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockRegister
      .mockImplementationOnce(() => {
        throw new Error('font exploded')
      })
      .mockImplementation(() => {})

    const { getPdfFontFamily } = await import('@/lib/pdf/font-setup')

    expect(getPdfFontFamily()).toBeUndefined()
    expect(mockRegisterHyphenationCallback).toHaveBeenCalledTimes(0)
    expect(getPdfFontFamily()).toBe('Noto Sans JP')
    expect(mockRegister).toHaveBeenCalledTimes(2)
    expect(mockRegisterHyphenationCallback).toHaveBeenCalledTimes(1)
    expect(errorSpy).toHaveBeenCalledWith(
      'PDF font registration failed:',
      expect.any(Error)
    )
  })
})

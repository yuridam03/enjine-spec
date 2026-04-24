import fs from 'node:fs'
import path from 'node:path'

import { Font } from '@react-pdf/renderer'

const PDF_FONT_FAMILY = 'Noto Sans JP'
const fontDirectory = path.join(process.cwd(), 'public', 'fonts')
const fontSources = {
  regular: path.join(fontDirectory, 'NotoSansJP-Regular.otf'),
  bold: path.join(fontDirectory, 'NotoSansJP-Bold.otf'),
} as const

let registered = false
let fontEnabled = false
let hyphenationRegistered = false
let missingFontChecked = false

export function ensurePdfFontsRegistered(): boolean {
  if (registered) return fontEnabled
  if (missingFontChecked) return false

  try {
    if (!fs.existsSync(fontSources.regular) || !fs.existsSync(fontSources.bold)) {
      missingFontChecked = true
      console.error('PDF font registration skipped: Noto Sans JP font files are missing')
      fontEnabled = false
      return fontEnabled
    }

    Font.register({
      family: PDF_FONT_FAMILY,
      fonts: [
        { src: fontSources.regular, fontWeight: 'normal' },
        { src: fontSources.bold, fontWeight: 'bold' },
      ],
    })
    if (!hyphenationRegistered) {
      Font.registerHyphenationCallback((word: string) => [word])
      hyphenationRegistered = true
    }
    registered = true
    fontEnabled = true
  } catch (error) {
    console.error('PDF font registration failed:', error)
    registered = false
    fontEnabled = false
    hyphenationRegistered = false
  }

  return fontEnabled
}

export function getPdfFontFamily(): string | undefined {
  return ensurePdfFontsRegistered() ? PDF_FONT_FAMILY : undefined
}

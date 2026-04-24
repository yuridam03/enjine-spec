import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import PrivacyPolicyPage, { metadata } from './page'

describe('PrivacyPolicyPage', () => {
  it('renders the privacy policy title and contact section', async () => {
    const page = await PrivacyPolicyPage()

    render(page)

    expect(screen.getByRole('heading', { level: 1, name: 'プライバシーポリシー' })).toBeInTheDocument()
    expect(screen.getByText('個人情報の利用目的')).toBeInTheDocument()
    expect(screen.getByText(/株式会社エンジョイワークス プライバシーポリシー管理担当/)).toBeInTheDocument()
  })

  it('exports metadata for the privacy policy route', () => {
    expect(metadata.title).toBe('プライバシーポリシー | 建設円陣')
  })
})

import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CompanySearchCard } from './CompanySearchCard'
import type { CompanySearchResult } from '@/lib/search/helpers'

vi.mock('next/image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => <img {...props} alt={props.alt ?? ''} />,
}))

function makeCompany(overrides: Partial<CompanySearchResult> = {}): CompanySearchResult {
  return {
    id: 'cmp_1',
    name: '円陣建設',
    address: '東京都渋谷区',
    strengths: '木工事に強い',
    specialties: '住宅',
    logoUrl: null,
    photoUrls: [],
    receivingInterest: 'urgent',
    receivingInterestSetAt: '2026-03-01T00:00:00Z',
    identityVerificationStatus: 'verified',
    antiSocialCheckStatus: 'verified',
    antiSocialCheckExpiresAt: '2026-06-01T00:00:00Z',
    referralBadge: 'gold',
    averageRating: 4.2,
    verifiedBadgeCount: 2,
    createdAt: '2026-03-01T00:00:00Z',
    users: [],
    ...overrides,
  }
}

describe('CompanySearchCard', () => {
  it.each([
    ['urgent', '今すぐ欲しい'],
    ['soon', '少し先で欲しい'],
    ['if_timing', 'タイミング合えば'],
  ] as const)('renders the receiving-interest label for %s', (receivingInterest, expectedLabel) => {
    render(<CompanySearchCard company={makeCompany({ receivingInterest })} />)

    expect(screen.getByText(expectedLabel)).toBeInTheDocument()
  })
})

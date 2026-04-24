import type { AnchorHTMLAttributes } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { JobListCard } from '@/components/public/JobListCard'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

describe('JobListCard', () => {
  it('renders the job title as the primary heading', () => {
    render(
      <JobListCard
        jobPosting={{
          id: 'jpst_1',
          reference_number: 'JP-001',
          title: '施工管理スタッフ',
          state: '東京都',
          city: '港区',
          station: '新橋駅',
          salary: '月給30万円',
          job_type: 'full_time',
          published_at: '2026-04-08T00:00:00Z',
          updated_at: '2026-04-08T00:00:00Z',
          company: {
            id: 'cmp_1',
            name: '円陣建設',
            logo_url: null,
          },
        }}
      />,
    )

    expect(screen.getByRole('heading', { level: 3, name: '施工管理スタッフ' })).toBeInTheDocument()
    expect(screen.getByText('円陣建設')).toBeInTheDocument()
  })
})

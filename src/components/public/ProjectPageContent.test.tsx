import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ProjectPageContent } from './ProjectPageContent'

vi.mock('next/image', () => ({
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}))

const project = {
  id: 'prj_TEST000000000000000001',
  title: 'テスト案件',
  description: '案件説明',
  required_job_categories: ['足場'],
  required_headcount: 2,
  location: '東京都新宿区',
  start_date: '2026-04-10',
  end_date: '2026-04-20',
  compensation: '日給18,000円',
  attachments: [],
  required_qualifications: [],
  required_experience_years: 3,
  status: 'published',
  created_at: '2026-04-09T00:00:00Z',
  company: {
    id: 'cmp_TEST000000000000000001',
    name: '株式会社テスト',
    address: '東京都千代田区',
    strengths: null,
    specialties: null,
    logo_url: null,
    average_rating: 0,
    identity_verification_status: 'none',
    anti_social_check_status: 'none',
    anti_social_check_expires_at: null,
    referral_badge: null,
  },
}

describe('ProjectPageContent', () => {
  it('shows message-oriented CTA copy', () => {
    render(<ProjectPageContent project={project} />)

    expect(screen.getByText('この案件の詳細情報やメッセージ送信機能をご利用いただけます')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'この案件にメッセージを送る' })).toHaveAttribute(
      'href',
      `/auth/register?redirect=/projects/${project.id}`,
    )
  })
})

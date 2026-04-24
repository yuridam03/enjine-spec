import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SearchProjectCard } from './SearchProjectCard'

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode
    href: string
    [key: string]: unknown
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/components/ui/FallbackImage', () => ({
  FallbackImage: ({ alt }: { alt: string }) => <img alt={alt} src="https://example.com/logo.png" />,
}))

const project = {
  id: 'prj_search_card',
  companyId: 'cmp_search_card',
  companyName: '株式会社防災テスト',
  companyLogoUrl: 'https://example.com/logo.png',
  title: '自動火災報知設備の点検スタッフ募集',
  description: '現場での点検作業を担当していただきます。',
  requiredJobCategories: ['消防・防災工事_自火報', '消防・防災工事_点検保守'],
  requiredHeadcount: 3,
  location: '東京都港区',
  startDate: '2026-04-01',
  endDate: '2026-06-30',
  recruitmentDeadline: '2026-05-01',
  buildingType: 'SRC造',
  compensation: '月給 32万〜45万',
  status: 'published',
  createdAt: '2026-04-01T00:00:00Z',
}

describe('SearchProjectCard', () => {
  it('renders labeled rows then company footer with logo', () => {
    render(<SearchProjectCard project={project} />)

    expect(screen.getByText('募集期日')).toBeInTheDocument()
    expect(screen.getByText('2026/05/01')).toBeInTheDocument()

    expect(screen.getByText('投稿日')).toBeInTheDocument()

    expect(screen.getByText('タイトル（案件名）')).toBeInTheDocument()
    expect(screen.getByText('自動火災報知設備の点検スタッフ募集')).toBeInTheDocument()

    expect(screen.getByText('作業内容')).toBeInTheDocument()
    expect(screen.getByText('現場での点検作業を担当していただきます。')).toBeInTheDocument()

    expect(screen.getByText('現場住所')).toBeInTheDocument()
    expect(screen.getByText('東京都港区')).toBeInTheDocument()

    expect(screen.getByText('業種・工事種別')).toBeInTheDocument()

    expect(screen.getByText('報酬条件')).toBeInTheDocument()
    expect(screen.getByText('月給 32万〜45万')).toBeInTheDocument()

    expect(screen.getByText('建物種別')).toBeInTheDocument()
    expect(screen.getByText('SRC造')).toBeInTheDocument()

    expect(screen.getByText('作業開始日〜作業終了日')).toBeInTheDocument()
    expect(screen.getByText('2026/04/01 〜 2026/06/30')).toBeInTheDocument()

    expect(screen.getByText('株式会社防災テスト')).toBeInTheDocument()
    expect(screen.getByAltText('株式会社防災テスト ロゴ')).toBeInTheDocument()
  })
})

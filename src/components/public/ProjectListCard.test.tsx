import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ProjectListCard } from './ProjectListCard'

vi.mock('next/image', () => ({
  default: ({
    fill: _fill,
    sizes: _sizes,
    unoptimized: _unoptimized,
    ...props
  }: Record<string, unknown>) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img {...props} />
  )
}))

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
  )
}))

const SUSPICIOUS_HEX = 'deadbeef'.repeat(8)

const mockProject = {
  id: 'prj_aaaaaaaaaaaaaaaaaaaaaa',
  title: 'テスト案件',
  description: '案件の説明',
  location: '大阪府大阪市',
  start_date: '2026-04-01',
  end_date: '2026-06-30',
  compensation: '日当 25,000円',
  required_job_categories: [
    '消防・防災工事_自火報',
    '消防・防災工事_点検保守',
    '消防・防災工事_消火設備',
    '消防・防災工事_非常放送'
  ],
  required_headcount: 3,
  status: 'published',
  created_at: '2026-03-01T00:00:00Z',
  company: {
    id: 'cmp_aaaaaaaaaaaaaaaaaaaaaa',
    name: 'テスト建設',
    logo_url: null,
    average_rating: 4.0
  }
}

describe('ProjectListCard', () => {
  it('renders project title', () => {
    render(<ProjectListCard project={mockProject} />)
    expect(screen.getByText('テスト案件')).toBeInTheDocument()
  })

  it('renders location', () => {
    render(<ProjectListCard project={mockProject} />)
    expect(screen.getByText('大阪府大阪市')).toBeInTheDocument()
  })

  it('renders compensation', () => {
    render(<ProjectListCard project={mockProject} />)
    expect(screen.getByText('日当 25,000円')).toBeInTheDocument()
  })

  it('renders description snippet and detail call to action', () => {
    render(<ProjectListCard project={mockProject} />)
    expect(screen.getByText('案件の説明')).toBeInTheDocument()
    expect(screen.getByText('案件の詳細を見る')).toBeInTheDocument()
  })

  it('renders period in YYYY/MM/DD format', () => {
    render(<ProjectListCard project={mockProject} />)
    expect(screen.getByText('2026/04/01 〜 2026/06/30')).toBeInTheDocument()
  })

  it('renders compressed job category badges', () => {
    render(<ProjectListCard project={mockProject} />)
    expect(screen.getByText('消防・防災工事')).toBeInTheDocument()
    expect(screen.getByText('自火報')).toBeInTheDocument()
    expect(screen.getByText('点検保守')).toBeInTheDocument()
    expect(screen.getByText('+1')).toBeInTheDocument()
    expect(screen.queryByText('消火設備')).not.toBeInTheDocument()
  })

  it('renders company name', () => {
    render(<ProjectListCard project={mockProject} />)
    expect(screen.getByText('テスト建設')).toBeInTheDocument()
  })

  it('links to project detail page', () => {
    render(<ProjectListCard project={mockProject} />)
    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', '/projects/prj_aaaaaaaaaaaaaaaaaaaaaa')
  })

  it('replaces suspicious text with safe fallbacks', () => {
    render(
      <ProjectListCard
        project={{
          ...mockProject,
          title: SUSPICIOUS_HEX,
          description: SUSPICIOUS_HEX,
          location: SUSPICIOUS_HEX,
          compensation: SUSPICIOUS_HEX,
          required_job_categories: [SUSPICIOUS_HEX],
          company: {
            ...mockProject.company,
            name: SUSPICIOUS_HEX
          }
        }}
      />
    )

    expect(screen.getByText('案件情報')).toBeInTheDocument()
    expect(screen.getByText('詳細は案件ページでご確認ください')).toBeInTheDocument()
    expect(screen.getByText('所在地は確認中です')).toBeInTheDocument()
    expect(screen.getByText('報酬は確認中です')).toBeInTheDocument()
    expect(screen.getByText('企業情報')).toBeInTheDocument()
    expect(screen.queryByText(SUSPICIOUS_HEX)).not.toBeInTheDocument()
  })
})

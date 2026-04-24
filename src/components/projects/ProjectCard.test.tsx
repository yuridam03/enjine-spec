import type { AnchorHTMLAttributes } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ProjectCard } from './ProjectCard'
import type { ProjectResponse } from '@/lib/projects/helpers'

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    prefetch,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { prefetch?: boolean }) => (
    <a href={href} data-prefetch={String(prefetch)} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('./ProjectStatusBadge', () => ({
  ProjectStatusBadge: ({ status }: { status: string }) => <span data-testid="status">{status}</span>,
}))

const baseProject: ProjectResponse = {
  id: 'prj_1',
  companyId: 'cmp_1',
  createdByUserId: 'usr_1',
  title: '新宿ビル改修',
  description: '外壁補修および防水工事を行います。',
  requiredJobCategories: ['塗装'],
  requiredHeadcount: 3,
  location: '東京都新宿区',
  startDate: '2026-04-10',
  endDate: '2026-04-30',
  recruitmentDeadline: '2026-04-25',
  buildingType: 'SRC造',
  compensation: '応相談',
  attachments: [],
  requiredQualifications: [],
  requiredExperienceYears: null,
  status: 'published',
  rejectionReason: null,
  createdAt: '2026-04-09T00:00:00.000Z',
  updatedAt: new Date().toISOString(),
}

describe('ProjectCard', () => {
  it('disables prefetch for project detail links', () => {
    render(<ProjectCard project={baseProject} />)

    const link = screen.getByRole('link', { name: /新宿ビル改修/ })
    expect(link).toHaveAttribute('data-prefetch', 'false')
    expect(link).toHaveAttribute('href', '/projects/prj_1')
    expect(screen.getByText('外壁補修および防水工事を行います。')).toBeInTheDocument()
    expect(screen.getByText('東京都新宿区')).toBeInTheDocument()
    expect(screen.getByText('応相談')).toBeInTheDocument()
  })
})

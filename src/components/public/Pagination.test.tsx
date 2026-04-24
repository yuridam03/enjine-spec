import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Pagination } from './Pagination'

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string; [key: string]: unknown }) => (
    <a href={href} {...props}>{children}</a>
  ),
}))

describe('Pagination', () => {
  it('renders page numbers', () => {
    render(<Pagination currentPage={1} totalPages={5} basePath="/companies" searchParams={{}} />)
    expect(screen.getByText('1')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
  })

  it('does not render prev link on first page', () => {
    render(<Pagination currentPage={1} totalPages={5} basePath="/companies" searchParams={{}} />)
    expect(screen.queryByText('前へ')).not.toBeInTheDocument()
  })

  it('renders prev link on page 2+', () => {
    render(<Pagination currentPage={2} totalPages={5} basePath="/companies" searchParams={{}} />)
    const prev = screen.getByText('前へ')
    expect(prev.closest('a')).toHaveAttribute('href', '/companies?page=1')
  })

  it('does not render next link on last page', () => {
    render(<Pagination currentPage={5} totalPages={5} basePath="/companies" searchParams={{}} />)
    expect(screen.queryByText('次へ')).not.toBeInTheDocument()
  })

  it('renders next link when not on last page', () => {
    render(<Pagination currentPage={1} totalPages={5} basePath="/companies" searchParams={{}} />)
    const next = screen.getByText('次へ')
    expect(next.closest('a')).toHaveAttribute('href', '/companies?page=2')
  })

  it('preserves search params in links', () => {
    render(<Pagination currentPage={1} totalPages={3} basePath="/companies" searchParams={{ area: '東京都' }} />)
    const next = screen.getByText('次へ')
    expect(next.closest('a')).toHaveAttribute('href', '/companies?area=%E6%9D%B1%E4%BA%AC%E9%83%BD&page=2')
  })

  it('does not render when totalPages is 1', () => {
    const { container } = render(<Pagination currentPage={1} totalPages={1} basePath="/companies" searchParams={{}} />)
    expect(container.innerHTML).toBe('')
  })

  it('highlights current page', () => {
    render(<Pagination currentPage={3} totalPages={5} basePath="/companies" searchParams={{}} />)
    const current = screen.getByText('3')
    // Current page should be a span, not a link
    expect(current.tagName).toBe('SPAN')
  })
})

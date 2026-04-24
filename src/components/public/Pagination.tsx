import Link from 'next/link'

interface PaginationProps {
  currentPage: number
  totalPages: number
  basePath: string
  searchParams: Record<string, string | string[]>
}

function buildHref(basePath: string, searchParams: Record<string, string | string[]>, page: number): string {
  const params = new URLSearchParams()

  for (const [key, value] of Object.entries(searchParams)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        params.append(key, item)
      }
      continue
    }
    params.set(key, value)
  }

  params.set('page', String(page))
  return `${basePath}?${params.toString()}`
}

function getPageNumbers(currentPage: number, totalPages: number): (number | '...')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }

  const pages: (number | '...')[] = [1]

  if (currentPage > 3) {
    pages.push('...')
  }

  const start = Math.max(2, currentPage - 1)
  const end = Math.min(totalPages - 1, currentPage + 1)

  for (let i = start; i <= end; i++) {
    pages.push(i)
  }

  if (currentPage < totalPages - 2) {
    pages.push('...')
  }

  pages.push(totalPages)

  return pages
}

export function Pagination({ currentPage, totalPages, basePath, searchParams }: PaginationProps) {
  if (totalPages <= 1) return null

  const pages = getPageNumbers(currentPage, totalPages)

  return (
    <nav className="flex flex-wrap items-center justify-center gap-1 sm:gap-2" aria-label="ページネーション">
      {currentPage > 1 && (
        <Link
          href={buildHref(basePath, searchParams, currentPage - 1)}
          className="inline-flex min-h-11 items-center rounded-md px-3 py-2 text-sm text-stone-600 hover:bg-stone-100"
        >
          前へ
        </Link>
      )}

      {pages.map((page, idx) =>
        page === '...' ? (
          <span key={`ellipsis-${idx}`} className="px-2 py-2 text-sm text-stone-400">
            ...
          </span>
        ) : page === currentPage ? (
          <span
            key={page}
            className="inline-flex min-h-11 items-center rounded-md bg-brand-primary px-3 py-2 text-sm font-medium text-white"
          >
            {page}
          </span>
        ) : (
          <Link
            key={page}
            href={buildHref(basePath, searchParams, page)}
            className="inline-flex min-h-11 items-center rounded-md px-3 py-2 text-sm text-stone-600 hover:bg-stone-100"
          >
            {page}
          </Link>
        ),
      )}

      {currentPage < totalPages && (
        <Link
          href={buildHref(basePath, searchParams, currentPage + 1)}
          className="inline-flex min-h-11 items-center rounded-md px-3 py-2 text-sm text-stone-600 hover:bg-stone-100"
        >
          次へ
        </Link>
      )}
    </nav>
  )
}

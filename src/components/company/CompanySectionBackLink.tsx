'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export function shouldRenderCompanyBackLink(pathname: string | null): boolean {
  if (!pathname) return true
  return pathname !== '/company'
}

export function CompanySectionBackLink() {
  const pathname = usePathname()

  if (!shouldRenderCompanyBackLink(pathname)) {
    return <span className="text-sm font-medium text-stone-900">会社情報</span>
  }

  return (
    <Link
      href="/company"
      className="text-sm text-stone-600 hover:text-stone-900"
    >
      &larr; 会社情報
    </Link>
  )
}

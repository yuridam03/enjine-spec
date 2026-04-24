'use client'

import { usePathname } from 'next/navigation'
import { getAdminHeaderTitle } from '@/lib/admin/navigation'

interface AdminHeaderProps {
  adminName: string
  isMenuOpen?: boolean
  onMenuToggle?: () => void
}

export default function AdminHeader({
  adminName,
  isMenuOpen = false,
  onMenuToggle
}: AdminHeaderProps) {
  const pathname = usePathname()
  const title = getAdminHeaderTitle(pathname)

  return (
    <header className="border-brand-primary/20 sticky top-0 z-30 border-b bg-white">
      <div className="flex min-h-16 items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onMenuToggle}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-stone-200 text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-900 lg:hidden"
            aria-label={isMenuOpen ? 'メニューを閉じる' : 'メニューを開く'}
            aria-expanded={isMenuOpen}
            aria-controls="admin-mobile-nav"
          >
            <svg
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              {isMenuOpen ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M6 18L18 6M6 6l12 12"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                />
              )}
            </svg>
          </button>
          <div className="min-w-0">
            <h2 className="truncate font-serif text-lg font-semibold text-stone-800">{title}</h2>
          </div>
        </div>
        <span className="max-w-[11rem] truncate text-sm text-stone-500 sm:max-w-none">
          {adminName}
        </span>
      </div>
    </header>
  )
}

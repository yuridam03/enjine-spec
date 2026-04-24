'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useUserLogout } from '@/components/auth/useUserLogout'
import NotificationBell from '@/components/notifications/NotificationBell'

interface AuthenticatedUserHeaderProps {
  userId: string
}

const NAV_LINKS = [
  { href: '/projects', label: '自社案件' },
  { href: '/job-postings', label: '自社求人' },
  { href: '/jobs', label: '公開求人' },
  { href: '/purchase-orders', label: '発注書管理' },
  { href: '/messages', label: 'メッセージ' },
  { href: '/company', label: '会社情報' },
  { href: '/search', label: '企業を探す' },
  { href: '/projects/search', label: '案件を探す' },
] as const

const HEADER_HIDDEN_PATH_PREFIXES = ['/auth/register', '/auth/reverify'] as const

function matchesPathPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

export function shouldHideAuthenticatedUserHeader(pathname: string | null): boolean {
  if (!pathname) return false
  return (
    pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    HEADER_HIDDEN_PATH_PREFIXES.some((prefix) => matchesPathPrefix(pathname, prefix))
  )
}

export default function AuthenticatedUserHeader({
  userId,
}: AuthenticatedUserHeaderProps) {
  const pathname = usePathname()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const shouldHideHeader = shouldHideAuthenticatedUserHeader(pathname)
  const previousOverflowRef = useRef<string | null>(null)
  const { logout, isSubmitting, error, clearError } = useUserLogout()

  const handleMenuClose = () => setIsMenuOpen(false)

  const handleMenuToggle = () => {
    setIsMenuOpen((prev) => {
      const next = !prev
      if (next) {
        clearError()
      }
      return next
    })
  }

  const handleDesktopLogout = () => {
    clearError()
    void logout()
  }

  const handleMobileLogout = async () => {
    clearError()
    const didLogout = await logout()
    if (didLogout) {
      handleMenuClose()
    }
  }

  useEffect(() => {
    if (shouldHideHeader || !isMenuOpen) {
      return
    }

    previousOverflowRef.current = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflowRef.current ?? ''
      previousOverflowRef.current = null
    }
  }, [isMenuOpen, shouldHideHeader])

  if (shouldHideHeader) {
    return null
  }

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={handleMenuToggle}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-stone-200 text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-900 md:hidden"
              aria-label={isMenuOpen ? 'メニューを閉じる' : 'メニューを開く'}
              aria-expanded={isMenuOpen}
              aria-controls="authenticated-mobile-nav"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                className="h-6 w-6"
                aria-hidden="true"
              >
                {isMenuOpen ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18 18 6M6 6l12 12"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                  />
                )}
              </svg>
            </button>

            <Link
              href="/company"
              className="truncate font-serif text-sm font-semibold text-stone-900 md:hidden"
            >
              建設円陣
            </Link>

            <nav className="hidden md:flex items-center gap-4 text-sm text-stone-600">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center hover:text-stone-900"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleDesktopLogout}
              disabled={isSubmitting}
              className="hidden min-h-11 items-center rounded-md border border-stone-200 px-4 text-sm font-medium text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-900 disabled:cursor-not-allowed disabled:border-stone-100 disabled:text-stone-400 md:inline-flex"
            >
              {isSubmitting ? 'ログアウト中...' : 'ログアウト'}
            </button>
            <NotificationBell userId={userId} />
          </div>
        </div>
        {error && !isMenuOpen && (
          <div className="hidden border-t border-red-100 pb-3 pt-2 md:block">
            <p className="text-right text-sm text-red-600">{error}</p>
          </div>
        )}
      </header>

      {isMenuOpen && (
        <div
          className="fixed inset-x-0 bottom-0 top-14 z-40 bg-stone-950/20 px-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-3 md:hidden"
          onClick={handleMenuClose}
        >
          <div
            id="authenticated-mobile-nav"
            data-testid="authenticated-mobile-nav"
            className="mx-auto flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
              <p className="text-sm font-semibold text-stone-900">メニュー</p>
              <button
                type="button"
                onClick={handleMenuClose}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-stone-200 text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-900"
                aria-label="メニューを閉じる"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                  className="h-6 w-6"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18 18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            <nav className="flex flex-col gap-2 p-4">
              {NAV_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  onClick={handleMenuClose}
                  className="flex min-h-11 items-center rounded-lg px-3 text-base font-medium text-stone-700 transition-colors hover:bg-stone-100 hover:text-stone-900"
                >
                  {item.label}
                </Link>
              ))}
            </nav>

            <div className="border-t border-stone-200 p-4">
              {error && (
                <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                  {error}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  void handleMobileLogout()
                }}
                disabled={isSubmitting}
                className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-base font-medium text-stone-700 transition-colors hover:bg-stone-100 hover:text-stone-900 disabled:cursor-not-allowed disabled:text-stone-400"
              >
                {isSubmitting ? 'ログアウト中...' : 'ログアウト'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

'use client'

import { useState } from 'react'
import Link from 'next/link'
import { SiteLogo } from '@/components/branding/SiteLogo'

export function PublicHeader() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 flex items-center justify-between h-14">
        {/* Logo */}
        <Link href="/" className="inline-flex min-h-[44px] items-center" aria-label="建設円陣">
          <SiteLogo priority size="header" />
        </Link>

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-6">
          <Link href="/companies" className="text-sm text-stone-600 hover:text-stone-900">
            企業一覧
          </Link>
          <Link href="/projects" className="text-sm text-stone-600 hover:text-stone-900">
            案件一覧
          </Link>
          <Link href="/jobs" className="text-sm text-stone-600 hover:text-stone-900">
            求人一覧
          </Link>
          <Link
            href="/auth/login"
            className="inline-flex min-h-[44px] items-center rounded-md bg-brand-primary px-4 py-2 text-sm font-semibold text-white hover:bg-brand-primary-hover"
          >
            無料で登録する
          </Link>
        </nav>

        {/* Mobile hamburger */}
        <button
          type="button"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-stone-200 text-stone-600 transition-colors hover:border-stone-300 hover:text-stone-900 md:hidden"
          aria-label={menuOpen ? 'メニューを閉じる' : 'メニューを開く'}
          aria-expanded={menuOpen}
          aria-controls="public-mobile-nav"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            {menuOpen ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
            )}
          </svg>
        </button>
      </div>

      {/* Mobile nav */}
      {menuOpen && (
        <nav
          id="public-mobile-nav"
          data-testid="mobile-nav"
          className="space-y-3 border-t border-stone-200 bg-white px-4 py-3 md:hidden"
        >
          <Link
            href="/companies"
            onClick={() => setMenuOpen(false)}
            className="block text-sm text-stone-600 hover:text-stone-900"
          >
            企業一覧
          </Link>
          <Link
            href="/projects"
            onClick={() => setMenuOpen(false)}
            className="block text-sm text-stone-600 hover:text-stone-900"
          >
            案件一覧
          </Link>
          <Link
            href="/jobs"
            onClick={() => setMenuOpen(false)}
            className="block text-sm text-stone-600 hover:text-stone-900"
          >
            求人一覧
          </Link>
          <Link
            href="/auth/login"
            onClick={() => setMenuOpen(false)}
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-md bg-brand-primary px-4 py-2 text-center text-sm font-semibold text-white hover:bg-brand-primary-hover"
          >
            無料で登録する
          </Link>
        </nav>
      )}
    </header>
  )
}

'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ADMIN_ROUTE_DEFINITIONS } from '@/lib/admin/navigation'

interface AdminSidebarProps {
  adminName: string
  adminEmail: string
  isMobileOpen?: boolean
  onClose?: () => void
}

interface AdminDesktopSidebarProps {
  adminName: string
  adminEmail: string
}

const NAV_ICONS = {
  '/admin': HomeIcon,
  '/admin/companies': BuildingIcon,
  '/admin/chat-room-reports': ChatAlertIcon,
  '/admin/company-profile-revisions': ClipboardListIcon,
  '/admin/antisocial-checks': ShieldIcon,
  '/admin/badge-applications': BadgeIcon,
  '/admin/projects': FolderIcon,
  '/admin/attribution': ChartIcon,
  '/admin/job-postings': BriefcaseIcon
} as const

const navItems = ADMIN_ROUTE_DEFINITIONS.map((item) => ({
  label: item.sidebarLabel,
  href: item.href,
  icon: NAV_ICONS[item.href as keyof typeof NAV_ICONS]
}))

export default function AdminSidebar({
  adminName,
  adminEmail,
  isMobileOpen = false,
  onClose
}: AdminSidebarProps) {
  const { pathname, logoutError, handleLogout } = useAdminSidebarController(onClose)

  if (!isMobileOpen) {
    return null
  }

  return (
    <div
      className="fixed inset-0 z-40 bg-stone-950/30 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-6 sm:pt-6 lg:hidden"
      onClick={onClose}
    >
      <aside
        id="admin-mobile-nav"
        data-testid="admin-mobile-nav"
        className="flex min-h-full w-72 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-stone-700 bg-stone-900 text-white shadow-2xl sm:w-80 sm:max-w-[22rem]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-700 px-4 py-3">
          <div>
            <h2 className="text-brand-primary-light font-serif text-lg font-bold">建設円陣</h2>
            <p className="mt-1 text-xs text-stone-400">管理画面</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-stone-700 text-stone-300 transition-colors hover:border-stone-500 hover:text-white"
            aria-label="メニューを閉じる"
          >
            <svg
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>
        <SidebarContent
          pathname={pathname}
          adminName={adminName}
          adminEmail={adminEmail}
          logoutError={logoutError}
          onClose={onClose}
          onLogout={handleLogout}
        />
      </aside>
    </div>
  )
}

export function AdminDesktopSidebar({ adminName, adminEmail }: AdminDesktopSidebarProps) {
  const { pathname, logoutError, handleLogout } = useAdminSidebarController()

  return (
    <aside className="hidden h-screen border-r border-stone-200 bg-stone-900 text-white lg:sticky lg:top-0 lg:flex lg:max-h-screen lg:flex-col lg:overflow-y-auto">
      <SidebarContent
        pathname={pathname}
        adminName={adminName}
        adminEmail={adminEmail}
        logoutError={logoutError}
        onLogout={handleLogout}
      />
    </aside>
  )
}

function useAdminSidebarController(onAfterLogout?: () => void) {
  const pathname = usePathname()
  const router = useRouter()
  const [logoutError, setLogoutError] = useState<string | null>(null)

  async function handleLogout() {
    setLogoutError(null)

    try {
      const response = await fetch('/api/admin/auth/logout', { method: 'POST' })
      if (!response.ok) {
        throw new Error('logout_failed')
      }

      onAfterLogout?.()
      router.push('/admin/login')
      router.refresh()
    } catch {
      setLogoutError('ログアウトに失敗しました。時間をおいて再度お試しください。')
    }
  }

  return {
    pathname,
    logoutError,
    handleLogout
  }
}

function SidebarContent({
  pathname,
  adminName,
  adminEmail,
  logoutError,
  onClose,
  onLogout
}: {
  pathname: string
  adminName: string
  adminEmail: string
  logoutError: string | null
  onClose?: () => void
  onLogout: () => void
}) {
  return (
    <>
      <div className="border-b border-stone-700 p-6">
        <h1 className="text-brand-primary-light font-serif text-xl font-bold">建設円陣</h1>
        <p className="mt-1 text-xs text-stone-400">管理画面</p>
      </div>

      <nav className="flex-1 py-4">
        {navItems.map((item) => {
          const active = isActive(pathname, item.href)
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              className={`flex min-h-11 items-center gap-3 px-6 py-3 text-sm transition-colors ${
                active
                  ? 'border-brand-primary border-r-2 bg-stone-800 text-white'
                  : 'text-stone-300 hover:bg-stone-800 hover:text-white'
              }`}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </Link>
          )
        })}
      </nav>

      <div className="border-t border-stone-700 p-4">
        <div className="mb-3">
          <p className="truncate text-sm font-medium">{adminName}</p>
          <p className="truncate text-xs text-stone-400">{adminEmail}</p>
        </div>
        {logoutError && (
          <p className="mb-3 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-100">
            {logoutError}
          </p>
        )}
        <button
          type="button"
          onClick={onLogout}
          className="flex min-h-11 w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-stone-300 transition-colors hover:bg-stone-800 hover:text-white"
        >
          <LogoutIcon className="h-4 w-4" />
          ログアウト
        </button>
      </div>
    </>
  )
}

function isActive(pathname: string, href: string) {
  if (href === '/admin') return pathname === '/admin'
  return pathname.startsWith(href)
}

function HomeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
      />
    </svg>
  )
}

function ClipboardListIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={1.5}
        d="M9 5.25a3 3 0 0 1 6 0m-7.5 0H6.75A2.25 2.25 0 0 0 4.5 7.5v10.5a2.25 2.25 0 0 0 2.25 2.25h10.5A2.25 2.25 0 0 0 19.5 18V7.5a2.25 2.25 0 0 0-2.25-2.25H16.5m-9 0h9m-9 4.5h9m-9 4.5h5.25"
      />
    </svg>
  )
}

function ChatAlertIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
      />
    </svg>
  )
}

function BuildingIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
      />
    </svg>
  )
}

function FolderIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
      />
    </svg>
  )
}

function BriefcaseIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
      />
    </svg>
  )
}

function ChartIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M7 20V10m5 10V4m5 16v-7M4 20h16"
      />
    </svg>
  )
}

function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
      />
    </svg>
  )
}

function BadgeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"
      />
    </svg>
  )
}

function LogoutIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
      />
    </svg>
  )
}

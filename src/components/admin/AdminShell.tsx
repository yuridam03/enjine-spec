'use client'

import { useEffect, useRef, useState } from 'react'
import AdminHeader from '@/components/admin/AdminHeader'
import AdminSidebar, { AdminDesktopSidebar } from '@/components/admin/AdminSidebar'

interface AdminShellProps {
  adminName: string
  adminEmail: string
  children: React.ReactNode
}

export default function AdminShell({ adminName, adminEmail, children }: AdminShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const previousOverflowRef = useRef<string | null>(null)

  useEffect(() => {
    if (!mobileMenuOpen) {
      return
    }

    previousOverflowRef.current = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflowRef.current ?? ''
      previousOverflowRef.current = null
    }
  }, [mobileMenuOpen])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }

    const desktopMediaQuery = window.matchMedia('(min-width: 1024px)')
    const handleDesktopSidebarBreakpoint = (event: MediaQueryListEvent | MediaQueryList) => {
      if (event.matches) {
        setMobileMenuOpen(false)
      }
    }

    handleDesktopSidebarBreakpoint(desktopMediaQuery)

    if (typeof desktopMediaQuery.addEventListener === 'function') {
      desktopMediaQuery.addEventListener('change', handleDesktopSidebarBreakpoint)
      return () => {
        desktopMediaQuery.removeEventListener('change', handleDesktopSidebarBreakpoint)
      }
    }

    desktopMediaQuery.addListener(handleDesktopSidebarBreakpoint)
    return () => {
      desktopMediaQuery.removeListener(handleDesktopSidebarBreakpoint)
    }
  }, [])

  function closeMobileMenu() {
    setMobileMenuOpen(false)
  }

  return (
    <div className="min-h-screen bg-stone-50 lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
      <AdminDesktopSidebar adminName={adminName} adminEmail={adminEmail} />
      <div className="min-h-screen min-w-0">
        <AdminSidebar
          adminName={adminName}
          adminEmail={adminEmail}
          isMobileOpen={mobileMenuOpen}
          onClose={closeMobileMenu}
        />
        <AdminHeader
          adminName={adminName}
          isMenuOpen={mobileMenuOpen}
          onMenuToggle={() => setMobileMenuOpen((current) => !current)}
        />
        <main className="min-w-0 px-4 py-4 sm:px-6 sm:py-6">{children}</main>
      </div>
    </div>
  )
}

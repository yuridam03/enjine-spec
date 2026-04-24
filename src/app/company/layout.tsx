import Link from 'next/link'
import { CompanySectionBackLink } from '@/components/company/CompanySectionBackLink'

export default function CompanyLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 px-4 py-3">
        <div className="mx-auto flex max-w-lg flex-wrap items-center justify-between gap-3">
          <CompanySectionBackLink />
          <div className="flex flex-wrap items-center justify-end gap-3">
            <Link
              href="/purchase-orders"
              className="text-sm text-stone-600 hover:text-stone-900"
            >
              発注書管理
            </Link>
            <Link
              href="/company/members"
              className="text-sm text-stone-600 hover:text-stone-900"
            >
              メンバー管理
            </Link>
            <Link
              href="/company/invoices"
              className="text-sm text-stone-600 hover:text-stone-900"
            >
              請求書
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-lg px-4 py-6">{children}</main>
    </div>
  )
}

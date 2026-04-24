import { Suspense } from 'react'
import AdminDashboardStats, {
  AdminDashboardStatsFallback,
} from '@/components/admin/AdminDashboardStats'
import { ADMIN_DASHBOARD_ROUTE } from '@/lib/admin/navigation'

export default function AdminDashboardPage() {
  return (
    <div>
      <div className="mb-6">
        <h1 className="font-serif text-2xl font-bold text-stone-900">
          {ADMIN_DASHBOARD_ROUTE.sectionTitle ?? ADMIN_DASHBOARD_ROUTE.headerTitle}
        </h1>
        <p className="mt-1 text-sm text-stone-500">{ADMIN_DASHBOARD_ROUTE.sectionDescription}</p>
      </div>
      <Suspense fallback={<AdminDashboardStatsFallback />}>
        <AdminDashboardStats />
      </Suspense>
    </div>
  )
}

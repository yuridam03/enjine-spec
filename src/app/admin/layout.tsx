import { headers } from 'next/headers'
import { requireAdmin } from '@/lib/auth/admin-session'
import AdminShell from '@/components/admin/AdminShell'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const requestHeaders = await headers()
  if (requestHeaders.get('x-admin-login-route') === '1') {
    return children
  }

  const admin = await requireAdmin()

  return (
    <AdminShell adminName={admin.display_name || admin.email} adminEmail={admin.email}>
      {children}
    </AdminShell>
  )
}

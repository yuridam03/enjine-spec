import { redirect } from 'next/navigation'
import {
  buildSessionRefreshPath,
  getCurrentUser,
  getLatestUserRecord,
} from '@/lib/auth/session'

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const user = await getCurrentUser()

  if (!user) {
    redirect('/auth/login')
  }

  if (!user.phone_verified) {
    redirect('/auth/register')
  }

  if (!user.company_id) {
    const dbUser = await getLatestUserRecord(user.user_id)

    if (!dbUser) {
      redirect(buildSessionRefreshPath('dashboard'))
    }

    if (!dbUser.company_id) {
      redirect('/auth/register')
    }

    redirect(buildSessionRefreshPath('dashboard'))
  }

  redirect('/company')
}

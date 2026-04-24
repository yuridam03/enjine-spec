import { getCurrentUser } from '@/lib/auth/session'
import { redirect } from 'next/navigation'
import { AvailabilityPage } from '@/components/availability/AvailabilityPage'

export const metadata = {
  title: '対応可能日程 | 建設円陣',
}

export default async function AvailabilityPageRoute() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <AvailabilityPage />
    </div>
  )
}

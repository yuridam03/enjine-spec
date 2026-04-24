import { redirect } from 'next/navigation'
import { getCurrentUser, getLatestUserRecord } from '@/lib/auth/session'
import { ReferralList } from '@/components/company/ReferralList'

export default async function ReferralsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')
  const dbUser = await getLatestUserRecord(user.user_id)
  if (!dbUser?.phone_verified) redirect('/auth/register')
  if (!dbUser.company_id) redirect('/dashboard')
  if (dbUser.role !== 'admin') redirect('/company')

  return (
    <div className="space-y-4">
      <h1 className="font-serif text-xl font-bold text-stone-900">紹介一覧</h1>
      <ReferralList companyId={dbUser.company_id} />
    </div>
  )
}

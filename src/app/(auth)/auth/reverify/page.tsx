import { redirect } from 'next/navigation'
import {
  buildSessionRefreshPath,
  getCurrentUser,
  getLatestUserRecord,
} from '@/lib/auth/session'
import { maskPhoneNumber } from '@/lib/auth/phone'
import AuthFlowLogoutButton from '@/components/auth/AuthFlowLogoutButton'
import ReverifyForm from './ReverifyForm'

export const dynamic = 'force-dynamic'

export default async function ReverifyPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')

  const dbUser = await getLatestUserRecord(user.user_id)
  if (!dbUser) redirect(buildSessionRefreshPath('reverify'))

  if (
    user.phone_verified !== dbUser.phone_verified ||
    user.company_id !== dbUser.company_id
  ) {
    redirect(buildSessionRefreshPath('reverify'))
  }

  // No phone number set → initial registration
  if (!dbUser.phone_number) {
    redirect('/auth/register')
  }

  // Already verified → shouldn't be here
  if (dbUser.phone_verified) {
    if (dbUser.company_id) {
      redirect('/dashboard')
    }
    redirect('/auth/register')
  }

  const maskedPhone = maskPhoneNumber(dbUser.phone_number)

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-50 p-4">
      <div className="w-full max-w-md rounded-lg bg-white p-8 shadow-md">
        <h1 className="font-serif mb-2 text-center text-2xl font-bold text-stone-900">
          電話番号の再認証
        </h1>
        <p className="mb-6 text-center text-sm text-stone-600">
          新しい電話番号に SMS 認証コードを送信しました。
        </p>

        <AuthFlowLogoutButton className="mb-6" />

        <div className="mb-6 rounded-md bg-stone-100 p-3 text-center">
          <span className="text-sm text-stone-500">送信先</span>
          <p className="text-lg font-mono font-semibold text-stone-900">
            {maskedPhone}
          </p>
        </div>

        <ReverifyForm />

        <div className="mt-6 rounded-md border border-amber-200 bg-amber-50 p-3">
          <p className="text-center text-sm text-amber-800">
            ※ 認証が完了するまで全ての機能はご利用いただけません
          </p>
        </div>
      </div>
    </div>
  )
}

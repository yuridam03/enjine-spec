import { redirect } from 'next/navigation'
import {
  buildSessionRefreshPath,
  getCurrentUser,
  getLatestUserRecord,
} from '@/lib/auth/session'
import { SmsVerificationForm } from '@/components/auth/SmsVerificationForm'
import { CompanySetupFlow } from '@/components/auth/CompanySetupFlow'

export const dynamic = 'force-dynamic'

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')

  const dbUser = await getLatestUserRecord(user.user_id)
  if (!dbUser) redirect(buildSessionRefreshPath('register'))

  if (
    user.phone_verified !== dbUser.phone_verified ||
    user.company_id !== dbUser.company_id
  ) {
    redirect(buildSessionRefreshPath('register'))
  }

  // Phone number exists but not verified → reverification flow (Task 6)
  if (dbUser.phone_number && !dbUser.phone_verified) {
    redirect('/auth/reverify')
  }

  // Already fully registered → dashboard
  if (user.phone_verified && user.company_id) {
    redirect('/dashboard')
  }

  const displayName = dbUser.display_name
  const avatarUrl = dbUser.avatar_url

  if (!user.phone_verified) {
    return (
      <SmsVerificationForm displayName={displayName} avatarUrl={avatarUrl} />
    )
  }

  // phone_verified=true, company_id=null
  // Extract ref param (ignore if invite is present — invite takes priority)
  const params = await searchParams
  const hasInvite = params.invite !== undefined
  const ref = typeof params.ref === 'string' ? params.ref : undefined
  const referralCode = hasInvite ? undefined : ref

  return <CompanySetupFlow referralCode={referralCode} />
}

import { redirect } from 'next/navigation'
import { getCurrentUser, getLatestUserRecord } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import type { NewBadgeType } from '@/types/domain'
import { BadgeApplyClient } from './BadgeApplyClient'

const VALID_BADGE_TYPES: NewBadgeType[] = ['corporate', 'construction_license', 'insurance', 'ccus', 'greensite']

export default async function BadgeApplyPage({
  params,
}: {
  params: Promise<{ badgeType: string }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')
  const dbUser = await getLatestUserRecord(user.user_id)
  if (!dbUser?.phone_verified) redirect('/auth/register')
  if (!dbUser.company_id) redirect('/dashboard')
  if (dbUser.role !== 'admin') redirect('/company')

  const supabase = createAdminClient()
  const { data: company } = await supabase
    .from('companies')
    .select('status')
    .eq('id', dbUser.company_id)
    .single()

  if (!company || company.status !== 'active') redirect('/company')

  const { badgeType } = await params

  if (!VALID_BADGE_TYPES.includes(badgeType as NewBadgeType)) {
    redirect('/company/badges')
  }

  return <BadgeApplyClient badgeType={badgeType as NewBadgeType} />
}

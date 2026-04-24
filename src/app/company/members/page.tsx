import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { memberRowToResponse } from '@/lib/companies/members'
import { InviteSection } from '@/components/company/InviteSection'
import { MemberList } from '@/components/company/MemberList'

export default async function CompanyMembersPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')
  if (!user.phone_verified) redirect('/auth/register')
  if (!user.company_id) redirect('/dashboard')

  const supabase = createAdminClient()

  // DB-based verification: get current user's actual company_id and role
  const { data: dbUser } = await supabase
    .from('users')
    .select('company_id, role')
    .eq('id', user.user_id)
    .single()

  if (!dbUser || !dbUser.company_id) redirect('/dashboard')

  const companyId = dbUser.company_id
  const isAdmin = dbUser.role === 'admin'

  // Fetch company data (always select both; referral_code only used for admin)
  const { data: company } = await supabase
    .from('companies')
    .select('name, referral_code')
    .eq('id', companyId)
    .single()

  if (!company) redirect('/dashboard')

  // Fetch members
  const { data: memberRows } = await supabase
    .from('users')
    .select('id, display_name, avatar_url, role, job_category, created_at')
    .eq('company_id', companyId)
    .order('role', { ascending: true })
    .order('created_at', { ascending: true })

  const members = (memberRows ?? []).map(memberRowToResponse)

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? ''
  const referralCode = isAdmin ? company.referral_code : ''
  const inviteUrl = referralCode ? `${appUrl}/auth/register?invite=${referralCode}` : ''

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <h1 className="font-serif mb-1 text-xl font-bold text-stone-900">{company.name}</h1>
      <h2 className="mb-6 text-sm text-stone-500">メンバー管理</h2>

      <div className="space-y-4">
        {isAdmin && referralCode && (
          <InviteSection
            companyId={companyId}
            initialInviteCode={referralCode}
            initialInviteUrl={inviteUrl}
          />
        )}

        <MemberList
          companyId={companyId}
          members={members}
          currentUserId={user.user_id}
          isAdmin={isAdmin}
        />
      </div>
    </div>
  )
}

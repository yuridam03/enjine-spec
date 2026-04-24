import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getCurrentUser, getLatestUserRecord } from '@/lib/auth/session'
import { createAdminClient } from '@/lib/supabase/admin'
import { getCompanyBadges } from '@/lib/badges/service'
import { BADGE_CONFIGS, BADGE_DISPLAY_ORDER } from '@/lib/badges/config'
import { BadgeCheckIcon } from '@/components/badges/BadgeCheckIcon'
import { badgeApplicationRowToResponse } from '@/lib/badges/helpers'
import type { BadgeApplicationResponse } from '@/lib/badges/helpers'
import type { UnifiedBadgeInfo, NewBadgeType, VerificationStatus } from '@/types/domain'
import { AntiSocialCheckApplyButton } from '@/components/company/AntiSocialCheckApplyButton'

const APPLICATION_STATUS_LABEL: Record<string, { text: string; className: string }> = {
  submitted: { text: '審査待ち', className: 'bg-amber-100 text-amber-800' },
  under_review: { text: '審査中', className: 'bg-blue-100 text-blue-800' },
  approved: { text: '承認済み', className: 'bg-green-100 text-green-800' },
  rejected: { text: '差し戻し', className: 'bg-red-100 text-red-800' },
}

const NEW_BADGE_TYPES: NewBadgeType[] = ['corporate', 'construction_license', 'insurance', 'ccus', 'greensite']

export default async function CompanyBadgesPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')
  const dbUser = await getLatestUserRecord(user.user_id)
  if (!dbUser?.phone_verified) redirect('/auth/register')
  if (!dbUser.company_id) redirect('/dashboard')
  if (dbUser.role !== 'admin') redirect('/company')

  const supabase = createAdminClient()

  // Check company is active
  const { data: company } = await supabase
    .from('companies')
    .select('status, anti_social_check_status, anti_social_check_expires_at')
    .eq('id', dbUser.company_id)
    .single()

  if (!company || company.status !== 'active') redirect('/company')

  // Fetch badges and applications in parallel
  const [badges, applicationsResult] = await Promise.all([
    getCompanyBadges(dbUser.company_id),
    supabase
      .from('badge_applications')
      .select('*')
      .eq('company_id', dbUser.company_id)
      .order('created_at', { ascending: false }),
  ])

  const applications: BadgeApplicationResponse[] = (applicationsResult.data ?? []).map(badgeApplicationRowToResponse)
  const badgeMap = new Map(badges.map((b) => [b.badgeType, b]))

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-xl font-bold text-stone-900">バッジ管理</h1>
        <p className="mt-1 text-sm text-stone-600">
          認証バッジの取得状況と申請を管理します。
        </p>
      </div>

      {/* Badge overview */}
      <section>
        <h2 className="text-sm font-semibold text-stone-700 mb-3">認証バッジ一覧</h2>
        <div className="space-y-2">
          {BADGE_DISPLAY_ORDER.map((type) => {
            const badge = badgeMap.get(type)
            const config = BADGE_CONFIGS[type]
            const status: UnifiedBadgeInfo = badge ?? {
              badgeType: type,
              status: 'none',
              verifiedAt: null,
              expiresAt: null,
              isExpired: false,
              isGracePeriod: false,
            }
            const isVerified = status.status === 'verified' && !status.isExpired
            const isExpired = status.status === 'expired' || (status.status === 'verified' && status.isExpired)
            const isPending = status.status === 'pending'
            const colors = isVerified ? config.colors : config.expiredColors
            const isNewBadge = NEW_BADGE_TYPES.includes(type as NewBadgeType)

            return (
              <div
                key={type}
                className="flex items-center justify-between bg-white border border-stone-200 rounded-lg px-4 py-3"
              >
                <div className="flex items-center gap-3">
                  <span
                    style={{
                      backgroundColor: isVerified ? colors.bg : isExpired ? config.expiredColors.bg : '#f9fafb',
                      borderColor: isVerified ? colors.border : isExpired ? config.expiredColors.border : '#e5e7eb',
                      color: isVerified ? colors.text : isExpired ? config.expiredColors.text : '#9ca3af',
                    }}
                    className="inline-flex items-center gap-1 rounded-[20px] border px-3 py-[5px] text-[11px] font-medium leading-none"
                  >
                    <BadgeCheckIcon
                      color={isVerified ? config.colors.icon : isExpired ? config.expiredColors.icon : '#d1d5db'}
                      expired={isExpired}
                    />
                    {config.label}
                  </span>
                  <span className={`text-xs ${
                    isVerified ? 'text-green-700' : isExpired ? 'text-orange-600' : isPending ? 'text-yellow-600' : 'text-stone-400'
                  }`}>
                    {isVerified ? '取得済み' : isExpired ? '期限切れ' : isPending ? '審査中' : '未取得'}
                  </span>
                </div>
                <div>
                  {type === 'antisocial' ? (
                    isPending ? (
                      <span className="text-xs text-yellow-600">審査中です</span>
                    ) : (
                      <AntiSocialCheckApplyButton
                        variant="link"
                        companyStatus={company.status}
                        userRole="admin"
                        antiSocialCheckStatus={company.anti_social_check_status as VerificationStatus}
                        antiSocialCheckExpiresAt={company.anti_social_check_expires_at}
                      />
                    )
                  ) : (
                    <>
                      {isNewBadge && (status.status === 'none' || isExpired) && (
                        <Link
                          href={`/company/badges/${type}/apply`}
                          className={`text-xs font-medium ${
                            isExpired ? 'text-orange-600 hover:text-orange-700' : 'text-brand-primary hover:text-brand-primary-dark'
                          } hover:underline`}
                        >
                          {isExpired ? '更新する' : '申請する'}
                        </Link>
                      )}
                      {isPending && (
                        <span className="text-xs text-yellow-600">審査中です</span>
                      )}
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Application history */}
      {applications.length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-stone-700 mb-3">申請履歴</h2>
          <div className="bg-white border border-stone-200 rounded-lg overflow-hidden">
            <table className="w-full">
              <thead className="bg-stone-50 border-b border-stone-200">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-stone-500">バッジ</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-stone-500">申請日</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-stone-500">ステータス</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-stone-500"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {applications.map((app) => {
                  const statusInfo = APPLICATION_STATUS_LABEL[app.status]
                  const badgeConfig = BADGE_CONFIGS[app.badgeType as keyof typeof BADGE_CONFIGS]
                  return (
                    <tr key={app.id} className="hover:bg-stone-50">
                      <td className="px-4 py-3 text-sm text-stone-700">
                        {badgeConfig?.label ?? app.badgeType}
                      </td>
                      <td className="px-4 py-3 text-sm text-stone-600">
                        {new Date(app.createdAt).toLocaleDateString('ja-JP')}
                      </td>
                      <td className="px-4 py-3">
                        {statusInfo && (
                          <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full ${statusInfo.className}`}>
                            {statusInfo.text}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {app.status === 'rejected' && app.rejectionReason && (
                          <div>
                            <p className="text-xs text-red-600 truncate max-w-[200px]" title={app.rejectionReason}>
                              {app.rejectionReason}
                            </p>
                            <Link
                              href={`/company/badges/${app.badgeType}/apply`}
                              className="text-xs text-brand-primary hover:underline"
                            >
                              再申請する
                            </Link>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}

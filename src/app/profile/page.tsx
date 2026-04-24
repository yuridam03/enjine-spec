import { getCurrentUser } from '@/lib/auth/session'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'
import { userRowToResponse } from '@/lib/users/helpers'
import { ProfileEditForm } from '@/components/profile/ProfileEditForm'
import { ConstructionRecordList } from '@/components/construction-records/ConstructionRecordList'
import type { Database } from '@/types/database'
import type { AuthProviderType } from '@/types/domain'

const PROFILE_NOTICE_MESSAGES: Record<string, string> = {
  line_linked: 'LINEログインを連携しました。',
  line_unlinked: 'LINEログインの認可を解除しました。LINE通知は停止しています。',
}

const PROFILE_ERROR_MESSAGES: Record<string, string> = {
  line_link_failed:
    'LINE連携に失敗しました。時間をおいて再度お試しください。',
  line_already_linked_to_other:
    'そのLINEアカウントは他のユーザーに連携済みです。',
  line_unlink_failed:
    'LINE連携の解除に失敗しました。時間をおいて再度お試しください。',
}

const AUTH_PROVIDER_LABELS: Record<AuthProviderType, string> = {
  line: 'LINE',
  google: 'Google',
  apple: 'Apple',
}
const AUTH_PROVIDER_DISPLAY_ORDER: AuthProviderType[] = [
  'line',
  'google',
  'apple',
]

type ProfileAuthProviderRow = Pick<
  Database['public']['Tables']['user_auth_providers']['Row'],
  'provider'
>

function getAuthProviderLabel(authProvider: string): string {
  return AUTH_PROVIDER_LABELS[authProvider as AuthProviderType] ?? 'LINE'
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; error?: string }>
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/auth/login')

  const params = await searchParams

  const supabase = createAdminClient()
  const { data: dbUser } = await supabase
    .from('users')
    .select('*')
    .eq('id', user.user_id)
    .single()

  if (!dbUser) redirect('/auth/login')

  let companyName: string | null = null
  if (dbUser.company_id) {
    const { data: company } = await supabase
      .from('companies')
      .select('name')
      .eq('id', dbUser.company_id)
      .single()
    companyName = company?.name ?? null
  }

  const { data: authProviderRows, error: authProviderError } = await supabase
    .from('user_auth_providers')
    .select('provider')
    .eq('user_id', user.user_id)

  if (authProviderError) {
    console.error('Failed to load profile auth providers:', authProviderError)
  }

  const profile = userRowToResponse(dbUser)
  const linkedProviders = new Set(
    ((authProviderRows ?? []) as ProfileAuthProviderRow[]).map(
      (provider) => provider.provider,
    ),
  )
  const authMethods = AUTH_PROVIDER_DISPLAY_ORDER.filter((provider) =>
    linkedProviders.has(provider),
  ).map((provider) => AUTH_PROVIDER_LABELS[provider])
  const noticeMessage = params.notice
    ? PROFILE_NOTICE_MESSAGES[params.notice] ?? null
    : null
  const errorMessage = params.error
    ? PROFILE_ERROR_MESSAGES[params.error] ?? null
    : null

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-8 flex items-center gap-4">
        {profile.avatarUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={profile.avatarUrl}
            alt={profile.displayName}
            className="h-16 w-16 rounded-full"
          />
        )}
        <div>
          <h1 className="font-serif text-xl font-bold">{profile.displayName}</h1>
          {companyName && (
            <p className="text-sm text-stone-600">{companyName}</p>
          )}
          {profile.phoneNumber && (
            <p className="text-sm text-stone-500">{profile.phoneNumber}</p>
          )}
        </div>
      </div>

      {noticeMessage && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-sm text-emerald-800">{noticeMessage}</p>
        </div>
      )}

      {errorMessage && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">{errorMessage}</p>
        </div>
      )}

      <ProfileEditForm
        user={{
          displayName: profile.displayName,
          jobCategory: profile.jobCategory,
          qualifications: profile.qualifications,
        }}
      />

      <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-2">
          <h2 className="font-serif text-lg font-bold text-stone-900">
            LINEログインの認可解除
          </h2>
          <p className="text-sm text-stone-600">
            現在のログイン方法: {getAuthProviderLabel(user.auth_provider)}
          </p>
        </div>

        <div className="mt-5">
          <h3 className="text-sm font-semibold text-stone-900">
            利用中のログイン方法
          </h3>
          {authMethods.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {authMethods.map((method) => (
                <span
                  key={method}
                  className="rounded-full border border-stone-300 px-3 py-1 text-xs font-semibold text-stone-700"
                >
                  {method}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-stone-600">
              連携済みのソーシャルログインはありません。
            </p>
          )}
        </div>

        <div className="mt-5 space-y-2 text-sm text-stone-600">
          <p>解除後もアカウント自体は削除されません。</p>
          <p>解除すると LINE 通知は停止します。</p>
          <p>
            再連携する場合はログイン画面から再度LINEでログインしてください。
          </p>
        </div>

        <div className="mt-6">
          {dbUser.line_user_id ? (
            <Link
              href="/api/auth/line/login?intent=unlink"
              className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-red-100"
            >
              LINEログインの認可を解除する
            </Link>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-stone-500">LINEログインは未連携です。</p>
              <Link
                href="/api/auth/line/login?intent=link"
                className="inline-flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-700 transition-colors hover:bg-emerald-100"
              >
                LINEログインを連携する
              </Link>
            </div>
          )}
        </div>
      </section>

      <div className="mt-8">
        <ConstructionRecordList userId={profile.id} isOwner={true} />
      </div>
    </div>
  )
}

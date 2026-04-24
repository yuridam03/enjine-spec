import type { AttributionUserJourneyDetail } from '@/lib/admin/attribution/types'

type AttributionUserDetailPanelProps = {
  user: AttributionUserJourneyDetail | null
}

function formatDateTime(value: string | null) {
  if (!value) {
    return '-'
  }

  return new Date(value).toLocaleString('ja-JP')
}

export default function AttributionUserDetailPanel({ user }: AttributionUserDetailPanelProps) {
  return (
    <aside className="bg-white rounded-lg shadow-sm border border-stone-200 p-5">
      <h2 className="font-serif text-lg font-semibold text-stone-900">ユーザー詳細</h2>

      {!user ? (
        <p className="mt-4 text-sm text-stone-500">一覧からユーザーを選ぶと詳細を表示します。</p>
      ) : (
        <dl className="mt-4 space-y-4 text-sm">
          <div>
            <dt className="text-stone-500">ユーザーID</dt>
            <dd className="mt-1 font-medium text-stone-900">{user.internal_user_id}</dd>
          </div>
          <div>
            <dt className="text-stone-500">初回流入</dt>
            <dd className="mt-1 text-stone-700">
              {user.firstTouch
                ? `${user.firstTouch.sourceType} / ${user.firstTouch.utmCampaign ?? '-'} / ${user.firstTouch.searchKeyword ?? '-'}`
                : '-'}
            </dd>
          </div>
          <div>
            <dt className="text-stone-500">初回流入日時</dt>
            <dd className="mt-1 text-stone-700">{formatDateTime(user.firstTouch?.attributedAt ?? null)}</dd>
          </div>
          <div>
            <dt className="text-stone-500">登録紐付け</dt>
            <dd className="mt-1 text-stone-700">{formatDateTime(user.signupLinkedAt)}</dd>
          </div>
          <div>
            <dt className="text-stone-500">成立案件</dt>
            <dd className="mt-1 text-stone-700">{user.matchedApplication?.applicationId ?? '-'}</dd>
          </div>
          <div>
            <dt className="text-stone-500">流入ページ</dt>
            <dd className="mt-1 break-all text-stone-700">{user.firstTouch?.landingPage ?? '-'}</dd>
          </div>
        </dl>
      )}
    </aside>
  )
}

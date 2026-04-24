'use client'

import { useState, useEffect } from 'react'

interface ReferralItem {
  id: string
  referredCompanyId: string
  referredCompanyName: string
  referredCompanyStatus: string
  registeredAt: string
  createdAt: string
}

interface ReferralListProps {
  companyId: string
}

const STATUS_LABELS: Record<string, { label: string; className: string }> = {
  active: {
    label: '本登録',
    className: 'bg-green-100 text-green-800',
  },
  provisional: {
    label: '仮登録',
    className: 'bg-yellow-100 text-yellow-800',
  },
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) return '-'
  return date.toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}

export function ReferralList({ companyId }: ReferralListProps) {
  const [referrals, setReferrals] = useState<ReferralItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchReferrals() {
      try {
        const res = await fetch(`/api/companies/${companyId}/referrals`)
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            window.location.href = '/auth/login'
            return
          }
          setError('エラーが発生しました')
          return
        }
        const data = await res.json()
        setReferrals(data.referrals)
      } catch {
        setError('エラーが発生しました')
      } finally {
        setIsLoading(false)
      }
    }
    fetchReferrals()
  }, [companyId])

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-stone-300 border-t-brand-primary" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-600">{error}</p>
      </div>
    )
  }

  if (referrals.length === 0) {
    return (
      <div className="rounded-lg border border-stone-200 bg-stone-50 p-8 text-center">
        <p className="text-sm text-stone-500">まだ紹介実績はありません</p>
      </div>
    )
  }

  const activeCount = referrals.filter(
    (r) => r.referredCompanyStatus === 'active',
  ).length

  return (
    <div className="space-y-4">
      {/* サマリー */}
      <div className="flex gap-4">
        <div className="flex-1 rounded-lg border border-stone-200 bg-stone-50 p-3 text-center">
          <p className="text-xs text-stone-500">全体</p>
          <p className="text-xl font-bold text-stone-900">{referrals.length}</p>
          <p className="text-xs text-stone-500">件</p>
        </div>
        <div className="flex-1 rounded-lg border border-green-200 bg-green-50 p-3 text-center">
          <p className="text-xs text-stone-500">本登録済</p>
          <p className="text-xl font-bold text-green-700">{activeCount}</p>
          <p className="text-xs text-stone-500">件</p>
        </div>
      </div>

      {/* テーブル */}
      <div className="overflow-hidden rounded-lg border border-stone-200">
        <table className="w-full text-sm">
          <thead className="bg-stone-50">
            <tr>
              <th className="px-4 py-2 text-left font-medium text-stone-500">
                企業名
              </th>
              <th className="px-4 py-2 text-left font-medium text-stone-500">
                登録日
              </th>
              <th className="px-4 py-2 text-left font-medium text-stone-500">
                ステータス
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-200">
            {referrals.map((referral) => {
              const status = STATUS_LABELS[referral.referredCompanyStatus] ?? {
                label: referral.referredCompanyStatus,
                className: 'bg-stone-100 text-stone-700',
              }
              return (
                <tr key={referral.id}>
                  <td className="px-4 py-3 font-medium text-stone-900">
                    {referral.referredCompanyName}
                  </td>
                  <td className="px-4 py-3 text-stone-500">
                    {formatDate(referral.registeredAt)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${status.className}`}
                    >
                      {status.label}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

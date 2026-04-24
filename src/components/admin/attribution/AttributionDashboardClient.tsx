'use client'

import { useEffect, useState } from 'react'

import AttributionBreakdownTable from '@/components/admin/attribution/AttributionBreakdownTable'
import AttributionFunnel from '@/components/admin/attribution/AttributionFunnel'
import AttributionKpiCards from '@/components/admin/attribution/AttributionKpiCards'
import AttributionUserDetailPanel from '@/components/admin/attribution/AttributionUserDetailPanel'
import { ADMIN_ATTRIBUTION_ROUTE } from '@/lib/admin/navigation'
import type {
  AttributionFilters,
  AttributionOverview,
  AttributionUserJourneyDetail,
} from '@/lib/admin/attribution/types'

type SearchParamValue = string | string[] | undefined

type AttributionDashboardClientProps = {
  initialSearchParams: Record<string, SearchParamValue>
  emptyStateMessage: string
  blockedStateTitle: string
}

type FilterState = {
  sourceType: string
  utmCampaign: string
  searchKeyword: string
  matchedOnly: boolean
  touchpointType: AttributionFilters['touchpointType']
}

type PaginationState = {
  page: number
  limit: number
  total: number
  totalPages: number
}

type OverviewResponse = {
  overview: AttributionOverview
  funnel: AttributionOverview['totals']
  meta: AttributionResponseMeta
}

type UsersResponse = {
  users: AttributionUserJourneyDetail[]
  user: AttributionUserJourneyDetail | null
  pagination: PaginationState
  meta: AttributionResponseMeta
}

type AttributionResponseMeta = {
  isDataReady: boolean
  missingPrerequisites: string[]
}

const EMPTY_OVERVIEW: AttributionOverview = {
  totals: {
    firstTouchUsers: 0,
    signedUpUsers: 0,
    matchedUsers: 0,
    signupConversionRate: 0,
    matchConversionRate: 0,
  },
  channelBreakdown: [],
  campaignBreakdown: [],
  searchKeywordBreakdown: [],
}

const EMPTY_PAGINATION: PaginationState = {
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 1,
}

const BLOCKED_LABELS: Record<string, string> = {
  signup_linking: '登録紐付け',
}

function firstValue(value: SearchParamValue): string {
  if (Array.isArray(value)) {
    return value[0] ?? ''
  }

  return value ?? ''
}

function initialFilterState(params: Record<string, SearchParamValue>): FilterState {
  return {
    sourceType: firstValue(params.sourceType),
    utmCampaign: firstValue(params.utmCampaign),
    searchKeyword: firstValue(params.searchKeyword),
    matchedOnly: firstValue(params.matchedOnly) === 'true',
    touchpointType: firstValue(params.touchpointType) === 'latest_touch' ? 'latest_touch' : 'first_touch',
  }
}

function buildFilterParams(filters: FilterState) {
  const params = new URLSearchParams()

  if (filters.sourceType) {
    params.set('sourceType', filters.sourceType)
  }
  if (filters.utmCampaign.trim()) {
    params.set('utmCampaign', filters.utmCampaign.trim())
  }
  if (filters.searchKeyword.trim()) {
    params.set('searchKeyword', filters.searchKeyword.trim())
  }
  if (filters.matchedOnly) {
    params.set('matchedOnly', 'true')
  }
  if (filters.touchpointType !== 'first_touch') {
    params.set('touchpointType', filters.touchpointType)
  }

  return params
}

function toDisplayRows<
  T extends {
    firstTouchUsers: number
    signedUpUsers: number
    matchedUsers: number
    signupConversionRate: number
    matchConversionRate: number
  },
>(rows: T[], getLabel: (row: T) => string) {
  return rows.map((row) => ({
    label: getLabel(row),
    firstTouchUsers: row.firstTouchUsers,
    signedUpUsers: row.signedUpUsers,
    matchedUsers: row.matchedUsers,
    signupConversionRate: row.signupConversionRate,
    matchConversionRate: row.matchConversionRate,
  }))
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error('request_failed')
  }

  return response.json() as Promise<T>
}

export default function AttributionDashboardClient({
  initialSearchParams,
  emptyStateMessage,
  blockedStateTitle,
}: AttributionDashboardClientProps) {
  const [filters, setFilters] = useState<FilterState>(() => initialFilterState(initialSearchParams))
  const [pagination, setPagination] = useState<PaginationState>(EMPTY_PAGINATION)
  const [overview, setOverview] = useState<AttributionOverview>(EMPTY_OVERVIEW)
  const [funnel, setFunnel] = useState<AttributionOverview['totals']>(EMPTY_OVERVIEW.totals)
  const [users, setUsers] = useState<AttributionUserJourneyDetail[]>([])
  const [selectedUser, setSelectedUser] = useState<AttributionUserJourneyDetail | null>(null)
  const [meta, setMeta] = useState<AttributionResponseMeta>({ isDataReady: true, missingPrerequisites: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function load() {
      setLoading(true)
      setError(null)

      try {
        const filterParams = buildFilterParams(filters)
        const userParams = new URLSearchParams(filterParams)
        userParams.set('page', String(pagination.page))
        userParams.set('limit', String(pagination.limit))

        const [overviewResponse, usersResponse] = await Promise.all([
          fetchJson<OverviewResponse>(`/api/admin/attribution/overview?${filterParams.toString()}`),
          fetchJson<UsersResponse>(`/api/admin/attribution/users?${userParams.toString()}`),
        ])

        if (!active) {
          return
        }

        setOverview(overviewResponse.overview)
        setFunnel(overviewResponse.funnel)
        setUsers(usersResponse.users)
        setPagination(usersResponse.pagination)
        setMeta(overviewResponse.meta)

        if (usersResponse.user) {
          setSelectedUser(usersResponse.user)
        } else {
          setSelectedUser((current) =>
            usersResponse.users.find((user) => user.internal_user_id === current?.internal_user_id) ??
            usersResponse.users[0] ??
            null
          )
        }
      } catch {
        if (!active) {
          return
        }

        setError('流入分析データの取得に失敗しました')
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    void load()

    return () => {
      active = false
    }
  }, [filters, pagination.page, pagination.limit])

  const exportParams = buildFilterParams(filters)
  const exportBase = `/api/admin/attribution/export?${exportParams.toString()}`
  const hasAnyData = funnel.firstTouchUsers > 0 || users.length > 0

  function updateFilter<K extends keyof FilterState>(key: K, value: FilterState[K]) {
    setPagination((current) => ({ ...current, page: 1 }))
    setFilters((current) => ({ ...current, [key]: value }))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-bold text-stone-900">
            {ADMIN_ATTRIBUTION_ROUTE.sectionTitle ?? ADMIN_ATTRIBUTION_ROUTE.headerTitle}
          </h1>
          <p className="mt-1 text-sm text-stone-500">{ADMIN_ATTRIBUTION_ROUTE.sectionDescription}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            href={`${exportBase}${exportParams.toString() ? '&' : ''}format=json`}
            className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm text-stone-700 hover:bg-stone-50"
          >
            JSONエクスポート
          </a>
          <a
            href={`${exportBase}${exportParams.toString() ? '&' : ''}format=csv`}
            className="inline-flex min-h-11 items-center rounded-lg bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-primary/90"
          >
            CSVエクスポート
          </a>
        </div>
      </div>

      <section className="bg-white rounded-lg shadow-sm border border-stone-200 p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          <label className="text-sm text-stone-600">
            流入媒体
            <select
              value={filters.sourceType}
              onChange={(event) => updateFilter('sourceType', event.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:ring-2 focus:ring-brand-primary"
            >
              <option value="">すべて</option>
              <option value="paid">広告</option>
              <option value="seo">SEO</option>
              <option value="referral">紹介</option>
              <option value="direct">直接流入</option>
              <option value="unknown">不明</option>
            </select>
          </label>

          <label className="text-sm text-stone-600">
            キャンペーン
            <input
              value={filters.utmCampaign}
              onChange={(event) => updateFilter('utmCampaign', event.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:ring-2 focus:ring-brand-primary"
            />
          </label>

          <label className="text-sm text-stone-600">
            検索語
            <input
              value={filters.searchKeyword}
              onChange={(event) => updateFilter('searchKeyword', event.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:ring-2 focus:ring-brand-primary"
            />
          </label>

          <label className="text-sm text-stone-600">
            タッチポイント
            <select
              value={filters.touchpointType}
              onChange={(event) => updateFilter('touchpointType', event.target.value as FilterState['touchpointType'])}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-primary focus:ring-2 focus:ring-brand-primary"
            >
              <option value="first_touch">初回流入</option>
              <option value="latest_touch">最終流入</option>
            </select>
          </label>

          <label className="flex items-end gap-2 text-sm text-stone-600">
            <input
              type="checkbox"
              checked={filters.matchedOnly}
              onChange={(event) => updateFilter('matchedOnly', event.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-brand-primary focus:ring-brand-primary"
            />
            成立済みのみ
          </label>
        </div>
      </section>

      {loading ? (
        <div className="rounded-lg border border-stone-200 bg-white px-6 py-12 text-center text-stone-500">
          読み込み中...
        </div>
      ) : error ? (
        <div className="rounded-lg border border-red-200 bg-white px-6 py-12 text-center text-red-600">
          {error}
        </div>
      ) : !meta.isDataReady ? (
        <section className="rounded-lg border border-stone-200 bg-white px-6 py-10">
          <h2 className="font-serif text-xl font-semibold text-stone-900">{blockedStateTitle}</h2>
          <p className="mt-3 text-sm text-stone-600">分析を始める前に投入が必要な前提機能があります。</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {meta.missingPrerequisites.map((item) => (
              <span
                key={item}
                className="rounded-full bg-brand-primary-light px-3 py-1 text-sm font-medium text-brand-primary"
              >
                {BLOCKED_LABELS[item] ?? item}
              </span>
            ))}
          </div>
        </section>
      ) : !hasAnyData ? (
        <div className="rounded-lg border border-stone-200 bg-white px-6 py-12 text-center text-stone-500">
          {emptyStateMessage}
        </div>
      ) : (
        <div className="space-y-6">
          <AttributionKpiCards funnel={funnel} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(320px,1fr)]">
            <div className="space-y-6">
              <AttributionFunnel funnel={funnel} />
              <AttributionBreakdownTable
                title="媒体別内訳"
                rows={toDisplayRows(overview.channelBreakdown, (row) => row.sourceType)}
              />
              <AttributionBreakdownTable
                title="キャンペーン別内訳"
                rows={toDisplayRows(overview.campaignBreakdown, (row) => row.utmCampaign)}
              />
              <AttributionBreakdownTable
                title="検索語別内訳"
                rows={toDisplayRows(overview.searchKeywordBreakdown, (row) => row.searchKeyword)}
              />

              <section className="bg-white rounded-lg shadow-sm border border-stone-200 overflow-hidden">
                <div className="border-b border-stone-200 px-5 py-4">
                  <h2 className="font-serif text-lg font-semibold text-stone-900">ユーザー一覧</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[42rem]">
                    <thead className="bg-stone-50 border-b border-stone-200">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium uppercase text-stone-500">ユーザー</th>
                        <th className="px-4 py-3 text-left text-xs font-medium uppercase text-stone-500">媒体</th>
                        <th className="px-4 py-3 text-left text-xs font-medium uppercase text-stone-500">キャンペーン</th>
                        <th className="px-4 py-3 text-left text-xs font-medium uppercase text-stone-500">状態</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {users.map((user) => (
                        <tr key={user.internal_user_id} className="hover:bg-stone-50">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setSelectedUser(user)}
                              className="text-brand-primary hover:underline"
                              aria-label={`${user.internal_user_id} の詳細を表示`}
                            >
                              {user.internal_user_id}
                            </button>
                          </td>
                          <td className="px-4 py-3 text-sm text-stone-600">{user.firstTouch?.sourceType ?? '-'}</td>
                          <td className="px-4 py-3 text-sm text-stone-600">{user.firstTouch?.utmCampaign ?? '-'}</td>
                          <td className="px-4 py-3 text-sm text-stone-600">
                            {user.matchedApplication ? '成立済み' : user.signupLinkedAt ? '登録済み' : '流入のみ'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-col gap-3 border-t border-stone-200 px-5 py-4 text-sm text-stone-600 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    {pagination.page} / {pagination.totalPages} ページ
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPagination((current) => ({ ...current, page: current.page - 1 }))}
                      disabled={pagination.page <= 1}
                      className="min-h-11 rounded-lg border border-stone-300 px-3 py-2 disabled:opacity-50"
                    >
                      前のページ
                    </button>
                    <button
                      type="button"
                      onClick={() => setPagination((current) => ({ ...current, page: current.page + 1 }))}
                      disabled={pagination.page >= pagination.totalPages}
                      className="min-h-11 rounded-lg border border-stone-300 px-3 py-2 disabled:opacity-50"
                    >
                      次のページ
                    </button>
                  </div>
                </div>
              </section>
            </div>

            <AttributionUserDetailPanel user={selectedUser} />
          </div>
        </div>
      )}
    </div>
  )
}

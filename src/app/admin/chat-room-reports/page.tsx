'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'

type AdminReportStatus = 'unreviewed' | 'in_progress' | 'completed'

interface ReportRow {
  id: string
  chatRoomId: string
  projectTitle: string
  reporterCompanyId: string
  reporterCompanyName: string
  reportedCompanyId: string
  reportedCompanyName: string
  category: string
  detail: string
  adminStatus: AdminReportStatus
  createdAt: string
}

const STATUS_TABS: { label: string; value: 'all' | AdminReportStatus }[] = [
  { label: 'すべて', value: 'all' },
  { label: '未確認', value: 'unreviewed' },
  { label: '対応中', value: 'in_progress' },
  { label: '完了', value: 'completed' },
]

const CATEGORY_LABEL: Record<string, string> = {
  harassment: '迷惑行為',
  inappropriate: '不適切な発言',
  other: 'その他',
}

const STATUS_LABEL: Record<AdminReportStatus, string> = {
  unreviewed: '未確認',
  in_progress: '対応中',
  completed: '完了',
}

export default function AdminChatRoomReportsPage() {
  const [tab, setTab] = useState<'all' | AdminReportStatus>('unreviewed')
  const [reports, setReports] = useState<ReportRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [suspendLoading, setSuspendLoading] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const q = tab === 'all' ? '' : `?status=${encodeURIComponent(tab)}`
      const res = await fetch(`/api/admin/chat-room-reports${q}`)
      if (!res.ok) throw new Error('fetch failed')
      const data = await res.json()
      setReports(data.reports as ReportRow[])
    } catch {
      setError('一覧の取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [tab])

  useEffect(() => {
    void load()
  }, [load])

  const updateStatus = async (reportId: string, adminStatus: AdminReportStatus) => {
    try {
      const res = await fetch(`/api/admin/chat-room-reports/${reportId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminStatus }),
      })
      if (!res.ok) throw new Error('patch failed')
      await load()
    } catch {
      alert('ステータスの更新に失敗しました')
    }
  }

  const suspendCompany = async (companyId: string, companyName: string) => {
    if (!confirm(`「${companyName}」を利用停止にしますか？`)) return
    setSuspendLoading(companyId)
    try {
      const res = await fetch(`/api/admin/companies/${companyId}/suspend`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        alert(typeof data.error === 'string' ? data.error : '利用停止に失敗しました')
        return
      }
      alert('利用停止にしました')
      await load()
    } catch {
      alert('利用停止に失敗しました')
    } finally {
      setSuspendLoading(null)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-stone-900">トークルーム通報</h1>
        <p className="mt-1 text-sm text-stone-600">
          ユーザーからの通報一覧です。対応ステータスで絞り込みできます。必要に応じて企業詳細から確認するか、この画面から利用停止できます。
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {STATUS_TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm font-medium transition-colors ${
              tab === t.value
                ? 'bg-stone-900 text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {loading ? (
        <p className="text-sm text-stone-500">読み込み中...</p>
      ) : reports.length === 0 ? (
        <p className="text-sm text-stone-500">該当する通報はありません</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-stone-200 text-left text-sm">
            <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wide text-stone-600">
              <tr>
                <th className="px-3 py-3">トークルーム（案件）</th>
                <th className="px-3 py-3">通報した会社</th>
                <th className="px-3 py-3">通報された会社</th>
                <th className="px-3 py-3">カテゴリ</th>
                <th className="px-3 py-3">詳細</th>
                <th className="px-3 py-3">対応ステータス</th>
                <th className="px-3 py-3">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {reports.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="px-3 py-3 text-stone-900">
                    <p className="font-medium">{r.projectTitle}</p>
                    <p className="mt-1 text-xs text-stone-500 break-all">{r.chatRoomId}</p>
                  </td>
                  <td className="px-3 py-3">
                    <Link
                      href={`/admin/companies/${r.reporterCompanyId}`}
                      className="text-brand-primary hover:underline"
                    >
                      {r.reporterCompanyName}
                    </Link>
                  </td>
                  <td className="px-3 py-3">
                    <Link
                      href={`/admin/companies/${r.reportedCompanyId}`}
                      className="text-brand-primary hover:underline"
                    >
                      {r.reportedCompanyName}
                    </Link>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-stone-800">
                    {CATEGORY_LABEL[r.category] ?? r.category}
                  </td>
                  <td className="max-w-xs px-3 py-3 text-stone-700">
                    <p className="line-clamp-4 whitespace-pre-wrap break-words">{r.detail || '—'}</p>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <select
                      value={r.adminStatus}
                      onChange={(e) =>
                        void updateStatus(r.id, e.target.value as AdminReportStatus)
                      }
                      className="rounded-md border border-stone-300 px-2 py-1.5 text-sm outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary"
                      aria-label="対応ステータス"
                    >
                      {(Object.keys(STATUS_LABEL) as AdminReportStatus[]).map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        disabled={suspendLoading === r.reportedCompanyId}
                        onClick={() => void suspendCompany(r.reportedCompanyId, r.reportedCompanyName)}
                        className="inline-flex min-h-9 items-center justify-center rounded-md border border-red-200 bg-red-50 px-2 text-xs font-medium text-red-800 hover:bg-red-100 disabled:opacity-50"
                      >
                        {suspendLoading === r.reportedCompanyId ? '処理中...' : '通報先を利用停止'}
                      </button>
                      <button
                        type="button"
                        disabled={suspendLoading === r.reporterCompanyId}
                        onClick={() => void suspendCompany(r.reporterCompanyId, r.reporterCompanyName)}
                        className="inline-flex min-h-9 items-center justify-center rounded-md border border-stone-200 bg-stone-50 px-2 text-xs font-medium text-stone-800 hover:bg-stone-100 disabled:opacity-50"
                      >
                        {suspendLoading === r.reporterCompanyId ? '処理中...' : '通報元を利用停止'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

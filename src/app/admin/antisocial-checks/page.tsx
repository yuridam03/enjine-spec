'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import type { AntiSocialCheckStatus } from '@/types/domain'

interface AdminAntiSocialCheckListItem {
  id: string
  companyId: string
  companyName: string
  amount: number
  status: AntiSocialCheckStatus
  rejectionReason: string | null
  expiresAt: string | null
  createdAt: string
}

type TabStatus = 'paid' | 'approved' | 'rejected'

const STATUS_TABS: { label: string; value: TabStatus }[] = [
  { label: '未審査', value: 'paid' },
  { label: '承認済', value: 'approved' },
  { label: '却下', value: 'rejected' },
]

const STATUS_BADGE: Record<TabStatus, { label: string; className: string }> = {
  paid: { label: '未審査', className: 'bg-amber-100 text-amber-800' },
  approved: { label: '承認済', className: 'bg-green-100 text-green-800' },
  rejected: { label: '却下', className: 'bg-red-100 text-red-800' },
}

export default function AdminAntiSocialChecksPage() {
  const [status, setStatus] = useState<TabStatus>('paid')
  const [search, setSearch] = useState('')
  const [checks, setChecks] = useState<AdminAntiSocialCheckListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [rejectModal, setRejectModal] = useState<{ checkId: string; companyName: string } | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [processing, setProcessing] = useState(false)

  const fetchChecks = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ status })
      if (search.trim()) params.set('search', search.trim())
      const res = await fetch(`/api/admin/antisocial-checks?${params}`)
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setChecks(data.checks)
    } catch {
      setError('反社チェック一覧の取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [status, search])

  useEffect(() => {
    fetchChecks()
  }, [fetchChecks])

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000)
      return () => clearTimeout(timer)
    }
  }, [toast])

  async function handleApprove(checkId: string) {
    if (!confirm('この反社チェック申請を承認しますか？')) return

    setProcessing(true)
    try {
      const res = await fetch(`/api/admin/antisocial-checks/${checkId}/approve`, {
        method: 'POST',
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '承認に失敗しました')
      }
      setToast({ type: 'success', message: '承認しました' })
      fetchChecks()
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : '承認に失敗しました' })
    } finally {
      setProcessing(false)
    }
  }

  async function handleReject() {
    if (!rejectModal) return
    const trimmed = rejectReason.trim()
    if (!trimmed) return

    setProcessing(true)
    try {
      const res = await fetch(`/api/admin/antisocial-checks/${rejectModal.checkId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: trimmed }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || '却下に失敗しました')
      }
      setToast({ type: 'success', message: '却下しました' })
      setRejectModal(null)
      setRejectReason('')
      fetchChecks()
    } catch (e) {
      setToast({ type: 'error', message: e instanceof Error ? e.message : '却下に失敗しました' })
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div>
      <h1 className="font-serif text-2xl font-bold text-stone-900 mb-6">反社チェック管理</h1>

      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium ${
            toast.type === 'success' ? 'bg-green-500 text-white' : 'bg-red-500 text-white'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* Status tabs */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-stone-200 pb-2">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => setStatus(tab.value)}
            className={`min-h-11 rounded-t-lg border-b-2 px-4 py-3 text-sm font-medium transition-colors sm:px-6 ${
              status === tab.value
                ? 'border-brand-primary text-brand-primary'
                : 'border-transparent text-stone-500 hover:text-stone-700 hover:border-stone-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="mb-6">
        <input
          type="text"
          placeholder="企業名で検索..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full max-w-md px-4 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
        />
      </div>

      {/* Content */}
      {loading ? (
        <div className="text-center py-12 text-stone-500">読み込み中...</div>
      ) : error ? (
        <div className="text-center py-12 text-red-500">{error}</div>
      ) : checks.length === 0 ? (
        <div className="text-center py-12 text-stone-500">
          {status === 'paid' && '未審査の申請はありません'}
          {status === 'approved' && '承認済みの申請はありません'}
          {status === 'rejected' && '却下された申請はありません'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white shadow-sm">
          <table className="w-full min-w-[56rem]">
            <thead className="bg-stone-50 border-b border-stone-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                  企業名
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                  金額
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                  申請日
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                  ステータス
                </th>
                {status === 'approved' && (
                  <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                    有効期限
                  </th>
                )}
                {status === 'rejected' && (
                  <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                    却下理由
                  </th>
                )}
                {status === 'paid' && (
                  <th className="px-6 py-3 text-left text-xs font-medium text-stone-500 uppercase">
                    操作
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {checks.map((check) => {
                const badge = STATUS_BADGE[check.status as TabStatus]
                return (
                  <tr key={check.id} className="hover:bg-stone-50">
                    <td className="px-6 py-4">
                      <Link
                        href={`/admin/companies/${check.companyId}`}
                        className="text-brand-primary hover:underline font-medium"
                      >
                        {check.companyName}
                      </Link>
                    </td>
                    <td className="px-6 py-4 text-sm text-stone-600">
                      ¥{check.amount.toLocaleString()}
                    </td>
                    <td className="px-6 py-4 text-sm text-stone-600">
                      {new Date(check.createdAt).toLocaleDateString('ja-JP')}
                    </td>
                    <td className="px-6 py-4">
                      {badge && (
                        <span className={`inline-block px-2 py-1 text-xs font-medium rounded-full ${badge.className}`}>
                          {badge.label}
                        </span>
                      )}
                    </td>
                    {status === 'approved' && (
                      <td className="px-6 py-4 text-sm text-stone-600">
                        {check.expiresAt
                          ? new Date(check.expiresAt).toLocaleDateString('ja-JP')
                          : '-'}
                      </td>
                    )}
                    {status === 'rejected' && (
                      <td className="max-w-xs px-6 py-4 text-sm text-red-600">
                        {check.rejectionReason || '-'}
                      </td>
                    )}
                    {status === 'paid' && (
                      <td className="px-6 py-4">
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <button
                            onClick={() => handleApprove(check.id)}
                            disabled={processing}
                            className="min-h-11 rounded bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                          >
                            承認
                          </button>
                          <button
                            onClick={() => setRejectModal({ checkId: check.id, companyName: check.companyName })}
                            disabled={processing}
                            className="min-h-11 rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                          >
                            却下
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Reject Modal */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-primary/50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md mx-4">
            <h2 className="text-lg font-bold text-stone-900 mb-2">反社チェック却下</h2>
            <p className="text-sm text-stone-600 mb-4">
              {rejectModal.companyName} の反社チェック申請を却下します。
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="却下理由を入力..."
              maxLength={1000}
              rows={4}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary resize-none"
            />
            <p className="text-xs text-stone-400 mt-1 text-right">
              {rejectReason.length}/1000
            </p>
            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => {
                  setRejectModal(null)
                  setRejectReason('')
                }}
                className="px-4 py-2 text-sm text-stone-700 bg-stone-100 rounded-lg hover:bg-stone-200"
              >
                キャンセル
              </button>
              <button
                onClick={handleReject}
                disabled={!rejectReason.trim() || processing}
                className="px-4 py-2 text-sm text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                却下する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

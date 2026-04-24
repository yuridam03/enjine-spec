'use client'

import { useMemo, useState } from 'react'

type SearchResult = {
  id: string
  name: string
  address: string
  status: string
}

type MergeResult = {
  auditId: string
  targetCompanyId: string
  targetCompanyName: string
}

export function AdminCompanyMergePanel({
  sourceCompanyId,
  sourceCompanyStatus,
  mergedIntoCompanyId,
  mergedIntoCompanyName,
  mergeNote,
  mergedAt,
  onMerged,
}: {
  sourceCompanyId: string
  sourceCompanyStatus?: string
  mergedIntoCompanyId?: string | null
  mergedIntoCompanyName?: string | null
  mergeNote?: string | null
  mergedAt?: string | null
  onMerged?: (result: MergeResult) => void
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [selectedCompany, setSelectedCompany] = useState<SearchResult | null>(null)
  const [reason, setReason] = useState('')
  const [confirmationText, setConfirmationText] = useState('')
  const [searching, setSearching] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const canSubmit = useMemo(
    () =>
      Boolean(
        selectedCompany &&
          reason.trim() &&
          confirmationText.trim() === 'MERGE' &&
          !submitting,
      ),
    [confirmationText, reason, selectedCompany, submitting],
  )

  async function handleSearch() {
    const trimmedQuery = query.trim()
    if (!trimmedQuery) {
      setResults([])
      setError(null)
      return
    }

    setSearching(true)
    setError(null)
    try {
      const res = await fetch(
        `/api/admin/companies/search?query=${encodeURIComponent(trimmedQuery)}&excludeCompanyId=${encodeURIComponent(sourceCompanyId)}`,
      )
      const body = await res.json()
      if (!res.ok) {
        throw new Error(body.error || '企業検索に失敗しました')
      }
      setResults(body.companies ?? [])
    } catch (caughtError) {
      setResults([])
      setError(caughtError instanceof Error ? caughtError.message : '企業検索に失敗しました')
    } finally {
      setSearching(false)
    }
  }

  async function handleMerge() {
    if (!canSubmit || !selectedCompany) return

    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch(`/api/admin/companies/${sourceCompanyId}/merge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetCompanyId: selectedCompany.id,
          reason: reason.trim(),
          confirmationText: confirmationText.trim(),
        }),
      })
      const body = await res.json()
      if (!res.ok) {
        throw new Error(body.error || '会社統合に失敗しました')
      }

      setResults([])
      setSelectedCompany(null)
      setQuery('')
      setReason('')
      setConfirmationText('')
      onMerged?.(body.merge)
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : '会社統合に失敗しました')
    } finally {
      setSubmitting(false)
    }
  }

  if (mergedIntoCompanyId) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
        <h3 className="font-semibold text-amber-900">会社統合済み</h3>
        <p className="mt-2 text-sm text-amber-900">
          この会社は
          {' '}
          <a
            href={`/admin/companies/${mergedIntoCompanyId}`}
            className="font-medium underline"
          >
            {mergedIntoCompanyName ?? mergedIntoCompanyId}
          </a>
          {' '}
          へ統合済みです。
        </p>
        {mergedAt ? (
          <p className="mt-1 text-xs text-amber-800">
            統合日時:
            {' '}
            {new Date(mergedAt).toLocaleString('ja-JP')}
          </p>
        ) : null}
        {mergeNote ? <p className="mt-2 text-sm text-amber-900">理由: {mergeNote}</p> : null}
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4">
      <h3 className="font-semibold text-red-900">会社統合</h3>
      <p className="mt-2 text-sm text-red-900">
        重複登録などで会社を別の本登録企業へ統合します。source 会社は停止状態になり、主要データは統合先へ移ります。
      </p>
      {sourceCompanyStatus && sourceCompanyStatus !== 'active' ? (
        <p className="mt-2 text-xs text-red-800">
          現在ステータス:
          {' '}
          {sourceCompanyStatus}
          。本登録以外でも統合は実行できますが、統合先は本登録企業のみ選択できます。
        </p>
      ) : null}

      <div className="mt-4 space-y-4">
        <div>
          <label htmlFor="merge-search" className="block text-sm font-medium text-stone-900">
            統合先企業を検索
          </label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              id="merge-search"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="会社名または住所"
              className="min-h-11 flex-1 rounded-md border border-stone-300 px-3 py-2"
            />
            <button
              type="button"
              onClick={handleSearch}
              disabled={searching}
              className="min-h-11 rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {searching ? '検索中...' : '検索'}
            </button>
          </div>
          {results.length > 0 ? (
            <div className="mt-3 space-y-2">
              {results.map((company) => (
                <button
                  key={company.id}
                  type="button"
                  onClick={() => setSelectedCompany(company)}
                  className={`block w-full rounded-md border px-3 py-3 text-left ${
                    selectedCompany?.id === company.id
                      ? 'border-red-500 bg-white'
                      : 'border-stone-200 bg-white'
                  }`}
                  aria-label={`${company.name}（${company.address}）を選択`}
                >
                  <p className="font-medium text-stone-900">{company.name}</p>
                  <p className="text-sm text-stone-600">{company.address}</p>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          <label htmlFor="merge-reason" className="block text-sm font-medium text-stone-900">
            統合理由
          </label>
          <textarea
            id="merge-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            className="mt-2 w-full rounded-md border border-stone-300 px-3 py-2"
            placeholder="例: 法人名揺れで重複登録されていたため"
          />
        </div>

        <div>
          <label htmlFor="merge-confirmation" className="block text-sm font-medium text-stone-900">
            確認テキスト
          </label>
          <input
            id="merge-confirmation"
            type="text"
            value={confirmationText}
            onChange={(event) => setConfirmationText(event.target.value)}
            className="mt-2 w-full rounded-md border border-stone-300 px-3 py-2"
            placeholder="MERGE と入力"
          />
        </div>
      </div>

      {selectedCompany ? (
        <div className="mt-4 rounded-md border border-red-200 bg-white p-3 text-sm text-stone-800">
          統合先:
          {' '}
          <span className="font-medium">{selectedCompany.name}</span>
          {' '}
          ({selectedCompany.address})
        </div>
      ) : null}

      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}

      <button
        type="button"
        onClick={handleMerge}
        disabled={!canSubmit}
        className="mt-4 min-h-11 rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? '統合中...' : '会社統合を実行する'}
      </button>
    </div>
  )
}

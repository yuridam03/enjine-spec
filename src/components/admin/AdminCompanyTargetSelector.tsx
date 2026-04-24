'use client'

import { useState } from 'react'

export type AdminTargetCompany = {
  id: string
  name: string
  address: string
  status: string
  logoUrl: string | null
}

export function AdminCompanyTargetSelector({
  label,
  selectedCompany,
  onSelect,
  searchParams,
  hint,
}: {
  label: string
  selectedCompany: AdminTargetCompany | null
  onSelect: (company: AdminTargetCompany | null) => void
  searchParams?: Record<string, string>
  hint?: string
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<AdminTargetCompany[]>([])
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
      const params = new URLSearchParams({
        query: trimmedQuery,
        ...searchParams,
      })
      const res = await fetch(`/api/admin/companies/search?${params.toString()}`)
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

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4 shadow-sm">
      <h2 className="text-lg font-semibold text-stone-900">{label}</h2>
      <p className="mt-1 text-sm text-stone-600">
        会社名または住所で検索し、代理作成の対象企業を選択してください。
      </p>
      {hint ? <p className="mt-2 text-xs text-stone-500">{hint}</p> : null}

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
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

      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

      {selectedCompany ? (
        <div className="mt-4 rounded-md border border-brand-primary/20 bg-brand-primary-light/30 p-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-1 gap-3">
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-stone-200 bg-white">
                {selectedCompany.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selectedCompany.logoUrl}
                    alt=""
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-stone-100 text-xs text-stone-500">
                    企業
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className="font-medium text-stone-900">{selectedCompany.name}</p>
                <p className="text-sm text-stone-600">{selectedCompany.address}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelect(null)}
              className="shrink-0 rounded-md border border-stone-300 px-3 py-1.5 text-sm text-stone-700 hover:bg-white"
            >
              選び直す
            </button>
          </div>
        </div>
      ) : null}

      {results.length > 0 ? (
        <div className="mt-4 space-y-2">
          {results.map((company) => (
            <button
              key={company.id}
              type="button"
              onClick={() => onSelect(company)}
              className={`flex w-full gap-3 rounded-md border px-3 py-3 text-left ${
                selectedCompany?.id === company.id
                  ? 'border-brand-primary bg-white'
                  : 'border-stone-200 bg-white'
              }`}
              aria-label={`${company.name}（${company.address}）を選択`}
            >
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md border border-stone-200 bg-stone-50">
                {company.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={company.logoUrl}
                    alt=""
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[10px] text-stone-500">—</div>
                )}
              </div>
              <div className="min-w-0 text-left">
                <p className="font-medium text-stone-900">{company.name}</p>
                <p className="text-sm text-stone-600">{company.address}</p>
              </div>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

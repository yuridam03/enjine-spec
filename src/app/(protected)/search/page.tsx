'use client'

import { useEffect, useState, useCallback, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { getReceivingInterestLabel } from '@/lib/companies/receiving-interest'
import { SearchAssistPanel, type ActiveSearchFilter } from '@/components/search/SearchAssistPanel'
import { SearchFilters } from '@/components/search/SearchFilters'
import { CompanySearchCard } from '@/components/search/CompanySearchCard'
import { SearchSortSelector } from '@/components/search/SearchSortSelector'
import { SearchPagination } from '@/components/search/SearchPagination'
import type { CompanySearchResult } from '@/lib/search/helpers'
import {
  buildCompanySearchParams,
  canonicalizeCompanySearchParams,
  parseCompanySearchFilterValues,
  type CompanySearchFilterValues,
} from '@/lib/search/query-state'

const DEFAULT_SORT = 'receiving_interest'

function SearchContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [companies, setCompanies] = useState<CompanySearchResult[]>([])
  const [total, setTotal] = useState(0)
  const [isLoading, setIsLoading] = useState(false)

  const canonicalParams = canonicalizeCompanySearchParams(new URLSearchParams(searchParams.toString()))
  const canonicalQuery = canonicalParams.toString()
  const currentQuery = searchParams.toString()
  const sort = canonicalParams.get('sort') || DEFAULT_SORT
  const page = Number(canonicalParams.get('page') || '1')
  const limit = Number(canonicalParams.get('limit') || '20')
  const totalPages = Math.ceil(total / limit)
  const filterValues = parseCompanySearchFilterValues(canonicalParams)

  useEffect(() => {
    if (canonicalQuery === currentQuery) {
      return
    }

    router.replace(canonicalQuery ? `/search?${canonicalQuery}` : '/search')
  }, [canonicalQuery, currentQuery, router])

  const fetchCompanies = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await fetch(`/api/search/companies?${canonicalQuery}`)
      if (!res.ok) {
        setCompanies([])
        setTotal(0)
        return
      }
      const data = await res.json()
      setCompanies(data.companies)
      setTotal(data.total)
    } catch {
      setCompanies([])
      setTotal(0)
    } finally {
      setIsLoading(false)
    }
  }, [canonicalQuery])

  useEffect(() => {
    fetchCompanies()
  }, [fetchCompanies])

  function handleSearch(filters: CompanySearchFilterValues) {
    const params = buildCompanySearchParams(filters, { sort })
    const query = params.toString()
    router.push(query ? `/search?${query}` : '/search')
  }

  function handleSortChange(newSort: string) {
    const params = buildCompanySearchParams(filterValues, { sort: newSort })
    const query = params.toString()
    router.push(query ? `/search?${query}` : '/search')
  }

  function handlePageChange(newPage: number) {
    const params = buildCompanySearchParams(filterValues, { sort, page: newPage, limit })
    const query = params.toString()
    router.push(query ? `/search?${query}` : '/search')
  }

  const activeFilters: ActiveSearchFilter[] = []
  if (filterValues.jobCategory) activeFilters.push({ key: 'jobCategory', label: `職種: ${filterValues.jobCategory}` })
  if (filterValues.location) activeFilters.push({ key: 'location', label: `所在地: ${filterValues.location}` })
  if (filterValues.receivingInterest) {
    const receivingInterestLabel = getReceivingInterestLabel(filterValues.receivingInterest)
    if (receivingInterestLabel) {
      activeFilters.push({ key: 'receivingInterest', label: `受注意欲: ${receivingInterestLabel}` })
    }
  }
  if (filterValues.qualifications) activeFilters.push({ key: 'qualifications', label: `資格: ${filterValues.qualifications}` })
  if (filterValues.constructionContent) activeFilters.push({ key: 'constructionContent', label: `施工実績: ${filterValues.constructionContent}` })
  if (filterValues.availableFrom) {
    activeFilters.push({
      key: 'available',
      label: `対応可能日程: ${filterValues.availableFrom || '指定なし'}〜${filterValues.availableTo || '指定なし'}`,
    })
  }
  if (!filterValues.verifiedOnly) {
    activeFilters.push({ key: 'verifiedOnly', label: '未認証も含む' })
  }
  if (filterValues.badgeTypes.length > 0) {
    activeFilters.push({ key: 'badgeTypes', label: `認証バッジ: ${filterValues.badgeTypes.length}件` })
  }

  function handleClearAllFilters() {
    const query = buildCompanySearchParams({
      ...filterValues,
      jobCategory: '',
      qualifications: '',
      constructionContent: '',
      receivingInterest: '',
      location: '',
      availableFrom: '',
      availableTo: '',
      verifiedOnly: true,
      badgeTypes: [],
    }, { sort }).toString()
    router.push(query ? `/search?${query}` : '/search')
  }

  return (
    <div className="space-y-4">
      <h1 className="font-serif text-xl font-bold text-stone-900">企業を探す</h1>

      <SearchFilters
        key={canonicalQuery}
        initialValues={filterValues}
        onSearch={handleSearch}
      />

      <SearchAssistPanel activeFilters={activeFilters} onClearAll={handleClearAllFilters} />

      {/* Sort + count */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-stone-600">
          {isLoading ? '検索中...' : `${total}件の企業`}
        </p>
        <SearchSortSelector value={sort} onChange={handleSortChange} />
      </div>

      {/* Results */}
      {isLoading ? (
        <div className="py-12 text-center text-sm text-stone-500">読み込み中...</div>
      ) : companies.length === 0 ? (
        <div className="py-12 text-center text-sm text-stone-500">
          条件に一致する企業が見つかりませんでした
        </div>
      ) : (
        <div className="space-y-3">
          {companies.map((company) => (
            <CompanySearchCard key={company.id} company={company} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {!isLoading && totalPages > 1 && (
        <SearchPagination
          page={page}
          totalPages={totalPages}
          onPageChange={handlePageChange}
        />
      )}
    </div>
  )
}

export default function CompanySearchPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-stone-500">読み込み中...</div>}>
      <SearchContent />
    </Suspense>
  )
}

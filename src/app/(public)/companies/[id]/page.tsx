import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import {
  fetchPublicCompany,
  fetchCompanyReviewCount,
  fetchCompanyMembers,
  fetchCompanyReviews
} from '@/lib/public/company'
import { getBaseUrl, buildCompanyMetadata, buildCompanyJsonLd } from '@/lib/seo/company'
import {
  getSafeDisplayText,
  serializeJsonLdForScript,
  shouldRenderAntiSocialBadge
} from '@/lib/render-guards'
import { StarRating } from '@/components/reviews/StarRating'
import { PublicCompanyPhotoGallery } from '@/components/public/PublicCompanyPhotoGallery'
import { groupBusinessCategoryLabels } from '@/lib/companies/business-categories'
import { formatCapitalAmountInManYen } from '@/lib/companies/capital'

export const dynamic = 'force-dynamic'
export const dynamicParams = true

interface PageProps {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const company = await fetchPublicCompany(id)
  if (!company) {
    return { title: '企業が見つかりません | 建設円陣' }
  }
  const baseUrl = getBaseUrl()
  return buildCompanyMetadata(company, baseUrl)
}

export default async function CompanyPublicPage({ params }: PageProps) {
  const { id } = await params
  const company = await fetchPublicCompany(id)
  if (!company) {
    notFound()
  }

  const [reviewCount, members, reviews] = await Promise.all([
    fetchCompanyReviewCount(company.id),
    fetchCompanyMembers(company.id),
    fetchCompanyReviews(company.id)
  ])

  const baseUrl = getBaseUrl()
  const jsonLd = buildCompanyJsonLd(company, members, reviews, reviewCount, baseUrl)
  const companyName = getSafeDisplayText(company.name, '企業情報') ?? '企業情報'
  const companyAddress =
    getSafeDisplayText(company.address, '所在地は確認中です') ?? '所在地は確認中です'
  const strengths = getSafeDisplayText(company.strengths)
  const specialties = getSafeDisplayText(company.specialties)
  const photoUrls = (company.photo_urls ?? [])
    .filter((url): url is string => typeof url === 'string')
    .map((url) => url.trim())
    .filter(Boolean)
  const businessCategoryGroups = groupBusinessCategoryLabels(
    company.business_category_large_codes,
    company.business_category_small_codes
  )
  const serviceAreaPrefectures = company.service_area_prefectures ?? []
  const jsonLdScript = serializeJsonLdForScript(jsonLd)

  // Aggregate members by job_category
  const jobCategoryMap = new Map<string, number>()
  const allQualifications = new Set<string>()
  for (const m of members) {
    const jobCategory = getSafeDisplayText(m.job_category)
    if (jobCategory) {
      jobCategoryMap.set(jobCategory, (jobCategoryMap.get(jobCategory) ?? 0) + 1)
    }
    for (const q of m.qualifications) {
      const qualification = getSafeDisplayText(q)
      if (qualification) {
        allQualifications.add(qualification)
      }
    }
  }
  const hasJobCategories = jobCategoryMap.size > 0

  return (
    <div className="space-y-6">
      {/* Company header */}
      <div>
        <h1 className="font-serif text-2xl font-bold text-stone-900">{companyName}</h1>
        <p className="mt-1 text-sm text-stone-500">{companyAddress}</p>
      </div>

      {/* Company info */}
      <div className="space-y-4 rounded-lg border border-stone-200 bg-white p-6">
        {strengths && (
          <div>
            <h2 className="text-sm font-medium text-stone-500">強み・こだわり</h2>
            <p className="mt-1 text-base whitespace-pre-wrap text-stone-900">{strengths}</p>
          </div>
        )}
        {specialties && (
          <div>
            <h2 className="text-sm font-medium text-stone-500">得意分野</h2>
            <p className="mt-1 text-base whitespace-pre-wrap text-stone-900">{specialties}</p>
          </div>
        )}
        {company.website_url && (
          <div>
            <h2 className="text-sm font-medium text-stone-500">ホームページ</h2>
            <a
              href={company.website_url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-block text-base text-brand-primary hover:underline"
            >
              {company.website_url}
            </a>
          </div>
        )}
        {(company.instagram_url || company.x_url || company.facebook_url) && (
          <div className="space-y-2">
            <h2 className="text-sm font-medium text-stone-500">SNS</h2>
            <div className="flex flex-wrap gap-3 text-sm">
              {company.instagram_url && (
                <a href={company.instagram_url} target="_blank" rel="noreferrer" className="text-brand-primary hover:underline">
                  Instagram
                </a>
              )}
              {company.x_url && (
                <a href={company.x_url} target="_blank" rel="noreferrer" className="text-brand-primary hover:underline">
                  X
                </a>
              )}
              {company.facebook_url && (
                <a href={company.facebook_url} target="_blank" rel="noreferrer" className="text-brand-primary hover:underline">
                  Facebook
                </a>
              )}
            </div>
          </div>
        )}
        {(company.capital_amount != null || company.founded_year != null || company.employee_count != null) && (
          <div className="grid gap-3 sm:grid-cols-3">
            {company.capital_amount != null && (
              <div>
                <h2 className="text-sm font-medium text-stone-500">資本金</h2>
                <p className="mt-1 text-base text-stone-900">
                  {formatCapitalAmountInManYen(company.capital_amount)}
                </p>
              </div>
            )}
            {company.founded_year != null && (
              <div>
                <h2 className="text-sm font-medium text-stone-500">設立年</h2>
                <p className="mt-1 text-base text-stone-900">{company.founded_year}年</p>
              </div>
            )}
            {company.employee_count != null && (
              <div>
                <h2 className="text-sm font-medium text-stone-500">従業員数</h2>
                <p className="mt-1 text-base text-stone-900">{company.employee_count}名</p>
              </div>
            )}
          </div>
        )}
      </div>

      {(serviceAreaPrefectures.length > 0 || businessCategoryGroups.length > 0) && (
        <div className="space-y-4 rounded-lg border border-stone-200 bg-white p-6">
          {serviceAreaPrefectures.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-sm font-medium text-stone-500">対応可能エリア</h2>
              <div className="flex flex-wrap gap-2">
                {serviceAreaPrefectures.map((prefecture) => (
                  <span
                    key={prefecture}
                    className="inline-flex items-center rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700"
                  >
                    {prefecture}
                  </span>
                ))}
              </div>
            </div>
          )}
          {businessCategoryGroups.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-medium text-stone-500">対応業種</h2>
              {businessCategoryGroups.map((group) => (
                <div key={group.code} className="space-y-2">
                  <p className="text-sm font-semibold text-stone-900">{group.label}</p>
                  {group.children.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {group.children.map((label) => (
                        <span
                          key={`${group.code}-${label}`}
                          className="inline-flex items-center rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700"
                        >
                          {label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <PublicCompanyPhotoGallery companyName={companyName} photoUrls={photoUrls} />

      {/* Badges */}
      <div className="flex flex-wrap gap-2">
        {company.identity_verification_status === 'verified' && (
          <span className="inline-flex items-center rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-800">
            本人確認済み
          </span>
        )}
        {shouldRenderAntiSocialBadge(
          company.anti_social_check_status,
          company.anti_social_check_expires_at
        ) && (
          <span className="inline-flex items-center rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-800">
            反社チェック済み
          </span>
        )}
        {company.referral_badge && (
          <span className="inline-flex items-center rounded-full bg-yellow-100 px-3 py-1 text-xs font-medium text-yellow-800">
            紹介バッジ: {company.referral_badge}
          </span>
        )}
      </div>

      {/* Rating & Reviews */}
      <div className="space-y-4 rounded-lg border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-stone-900">評価・レビュー</h2>
        {reviewCount > 0 ? (
          <>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold text-stone-900">
                {company.average_rating.toFixed(1)}
              </span>
              <span className="text-sm text-stone-500">/ 5.0（{reviewCount}件のレビュー）</span>
            </div>
            <div className="divide-y divide-stone-100">
              {reviews.map((review) => (
                <div key={review.id} className="py-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-stone-900">
                      {getSafeDisplayText(review.reviewer?.name, '不明') ?? '不明'}
                    </span>
                    <StarRating value={review.rating} readonly size="sm" />
                  </div>
                  {getSafeDisplayText(review.comment) && (
                    <p className="mt-1 text-sm text-stone-700">
                      {getSafeDisplayText(review.comment)}
                    </p>
                  )}
                  {getSafeDisplayText(review.project?.title) && (
                    <p className="mt-1 text-xs text-stone-400">
                      案件: {getSafeDisplayText(review.project?.title)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="text-sm text-stone-500">まだレビューはありません</p>
        )}
      </div>

      {/* Members */}
      {hasJobCategories && (
        <div className="space-y-4 rounded-lg border border-stone-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-stone-900">所属メンバー</h2>
          <div className="space-y-2">
            <h3 className="text-sm font-medium text-stone-500">職種構成</h3>
            <div className="flex flex-wrap gap-2">
              {Array.from(jobCategoryMap.entries()).map(([category, count]) => (
                <span
                  key={category}
                  className="inline-flex items-center rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700"
                >
                  {category} {count}名
                </span>
              ))}
            </div>
          </div>
          {allQualifications.size > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-stone-500">保有資格</h3>
              <div className="flex flex-wrap gap-2">
                {Array.from(allQualifications).map((q) => (
                  <span
                    key={q}
                    className="bg-brand-primary-light text-brand-primary inline-flex items-center rounded-full px-3 py-1 text-xs font-medium"
                  >
                    {q}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* CTA */}
      <div className="bg-brand-primary-light space-y-3 rounded-lg p-6 text-center">
        <p className="text-sm text-stone-700">
          この企業の詳細情報やマッチング機能をご利用いただけます
        </p>
        <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
          <a
            href="/auth/login"
            className="bg-brand-primary hover:bg-brand-primary-hover inline-block rounded-md px-6 py-2.5 text-sm font-semibold text-white"
          >
            無料で登録する
          </a>
        </div>
      </div>

      {/* JSON-LD */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript }} />
    </div>
  )
}

export function generateStaticParams() {
  return []
}

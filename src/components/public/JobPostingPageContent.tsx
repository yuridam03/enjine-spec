import Link from 'next/link'
import { FallbackImage } from '@/components/ui/FallbackImage'
import { getJobPostingBusinessCategoryGroups } from '@/lib/job-postings/business-category-display'
import type { PublicJobPostingDetailData } from '@/lib/public/job-posting'
import { getSafeDisplayText, shouldRenderAntiSocialBadge } from '@/lib/render-guards'

const JOB_TYPE_LABELS: Record<string, string> = {
  full_time: '正社員',
  contract: '契約社員',
  dispatch: '派遣社員',
  part_time: 'パート・アルバイト',
  freelance: '業務委託',
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '未設定'
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return '未設定'
  return date.toLocaleDateString('ja-JP')
}

function InfoItem({ label, value }: { label: string; value: string | null | undefined }) {
  const safeValue = getSafeDisplayText(value, '未設定') ?? '未設定'

  return (
    <div>
      <dt className="text-sm font-medium text-stone-500">{label}</dt>
      <dd className="mt-1 whitespace-pre-wrap text-base text-stone-900">{safeValue}</dd>
    </div>
  )
}

export function JobPostingPageContent({
  jobPosting,
  showAuthCta,
}: {
  jobPosting: PublicJobPostingDetailData
  showAuthCta: boolean
}) {
  const title = getSafeDisplayText(jobPosting.title, '求人情報') ?? '求人情報'
  const description = getSafeDisplayText(jobPosting.description, '未設定') ?? '未設定'
  const companyName = getSafeDisplayText(jobPosting.company.name, '企業情報') ?? '企業情報'
  const companyAddress =
    getSafeDisplayText(jobPosting.company.address, '所在地は確認中です') ?? '所在地は確認中です'
  const location = [jobPosting.state, jobPosting.city].filter(Boolean).join(' ')
  const jobType = JOB_TYPE_LABELS[jobPosting.job_type] ?? jobPosting.job_type
  const strengths = getSafeDisplayText(jobPosting.company.strengths)
  const specialties = getSafeDisplayText(jobPosting.company.specialties)
  const businessCategoryGroups = getJobPostingBusinessCategoryGroups({
    businessCategoryLargeCodes: jobPosting.company.business_category_large_codes,
    businessCategorySmallCodes: jobPosting.company.business_category_small_codes,
  })
  const photoFallback = <div className="absolute inset-0 bg-stone-100" aria-hidden="true" />

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-stone-900">{title}</h1>
        <p className="mt-1 text-sm text-stone-500">
          公開日: {formatDate(jobPosting.published_at)} / 企業: {companyName}
        </p>
      </div>

      <div className="space-y-4 rounded-lg border border-stone-200 bg-white p-6">
        <InfoItem label="仕事内容" value={description} />
        <InfoItem label="勤務地" value={location || '未設定'} />
        {jobPosting.station && <InfoItem label="最寄り駅" value={jobPosting.station} />}
        <InfoItem label="給与" value={jobPosting.salary} />
        <InfoItem label="雇用形態" value={jobType} />
        <InfoItem label="福利厚生" value={jobPosting.benefits} />
        <InfoItem label="加入保険" value={jobPosting.insurance} />
        <InfoItem label="受動喫煙防止措置" value={jobPosting.prevent_smoke} />
        <InfoItem label="勤務時間" value={jobPosting.working_hours} />
        <InfoItem label="休日" value={jobPosting.holiday} />
        <InfoItem label="契約期間" value={jobPosting.contract_period} />
        {jobPosting.requirements && <InfoItem label="応募条件" value={jobPosting.requirements} />}
        {jobPosting.headcount != null && <InfoItem label="募集人数" value={`${jobPosting.headcount}名`} />}
        {jobPosting.education && <InfoItem label="学歴" value={jobPosting.education} />}
        {jobPosting.trial_period && <InfoItem label="試用期間" value={jobPosting.trial_period} />}
        {jobPosting.business_contents && <InfoItem label="事業内容" value={jobPosting.business_contents} />}
        {jobPosting.job_information && <InfoItem label="職場情報・PR" value={jobPosting.job_information} />}
      </div>

      {jobPosting.image_urls.length > 0 && (
        <div className="space-y-3 rounded-lg border border-stone-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-stone-900">掲載写真</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {jobPosting.image_urls.map((url, index) => (
              <div key={url} className="relative aspect-square overflow-hidden rounded-lg">
                <FallbackImage
                  src={url}
                  alt={`求人写真 ${index + 1}`}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 50vw, 240px"
                  fallback={photoFallback}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-4 rounded-lg border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-semibold text-stone-900">掲載企業</h2>
        <div>
          <p className="text-base font-medium text-stone-900">{companyName}</p>
          <p className="mt-0.5 text-sm text-stone-500">{companyAddress}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {jobPosting.company.identity_verification_status === 'verified' && (
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              本人確認済み
            </span>
          )}
          {shouldRenderAntiSocialBadge(
            jobPosting.company.anti_social_check_status,
            jobPosting.company.anti_social_check_expires_at,
          ) && (
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              反社チェック済み
            </span>
          )}
          {jobPosting.company.referral_badge && (
            <span className="inline-flex items-center rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
              紹介バッジ: {jobPosting.company.referral_badge}
            </span>
          )}
        </div>

        {typeof jobPosting.company.average_rating === 'number' && jobPosting.company.average_rating > 0 && (
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-stone-900">{jobPosting.company.average_rating.toFixed(1)}</span>
            <span className="text-sm text-stone-500">/ 5.0</span>
          </div>
        )}

        {strengths && (
          <div>
            <h3 className="text-sm font-medium text-stone-500">強み・こだわり</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm text-stone-900">{strengths}</p>
          </div>
        )}

        {specialties && (
          <div>
            <h3 className="text-sm font-medium text-stone-500">得意分野</h3>
            <p className="mt-1 whitespace-pre-wrap text-sm text-stone-900">{specialties}</p>
          </div>
        )}

        <div>
          <h3 className="text-sm font-medium text-stone-500">対応業種</h3>
          {businessCategoryGroups.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {businessCategoryGroups.flatMap((group) =>
                group.children.length > 0
                  ? group.children.map((label) => (
                      <span
                        key={`${group.code}-${label}`}
                        className="inline-flex items-center rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700"
                      >
                        {label}
                      </span>
                    ))
                  : [
                      <span
                        key={group.code}
                        className="inline-flex items-center rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700"
                      >
                        {group.label}
                      </span>,
                    ],
              )}
            </div>
          ) : (
            <p className="mt-1 text-sm text-stone-900">未登録</p>
          )}
        </div>

        <Link href={`/companies/${jobPosting.company.id}`} className="inline-block text-sm text-brand-primary hover:underline">
          企業詳細を見る →
        </Link>
      </div>

      {showAuthCta && (
        <div className="space-y-3 rounded-lg bg-brand-primary-light p-6 text-center">
          <p className="text-sm text-stone-700">企業の詳細情報や今後の導線を利用するには会員登録が必要です</p>
          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href={`/auth/register?redirect=/jobs/${jobPosting.id}`}
              className="inline-block rounded-md bg-brand-primary px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-primary-hover"
            >
              無料で会員登録
            </a>
            <a
              href="/auth/login"
              className="inline-block rounded-md border border-brand-primary px-6 py-2.5 text-sm font-semibold text-brand-primary hover:bg-brand-primary-light"
            >
              ログイン
            </a>
          </div>
        </div>
      )}

      <div>
        <Link href="/jobs" className="text-sm text-brand-primary hover:underline">
          ← 求人一覧に戻る
        </Link>
      </div>
    </div>
  )
}

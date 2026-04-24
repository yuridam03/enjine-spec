import Link from 'next/link'
import { FallbackImage } from '@/components/ui/FallbackImage'
import type { ProjectListItem } from '@/lib/public/project-list'
import { filterSafeDisplayValues, getSafeDisplayText } from '@/lib/render-guards'
import { summarizeProjectCardCategories } from '@/lib/projects/list-card-categories'

function formatDate(dateStr: string): string {
  if (!dateStr || dateStr === '1970-01-01') return ''
  return dateStr.replace(/-/g, '/')
}

interface ProjectListCardProps {
  project: ProjectListItem
}

type InfoIconKind = 'location' | 'period' | 'compensation' | 'headcount'

function InfoIcon({ kind }: { kind: InfoIconKind }) {
  const commonClassName = 'h-4 w-4 text-brand-primary'

  switch (kind) {
    case 'location':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={commonClassName} aria-hidden="true">
          <path
            d="M10 18c3.2-3.2 4.8-5.8 4.8-8a4.8 4.8 0 1 0-9.6 0c0 2.2 1.6 4.8 4.8 8Z"
            stroke="currentColor"
            strokeWidth="1.7"
          />
          <circle cx="10" cy="10" r="1.8" fill="currentColor" />
        </svg>
      )
    case 'period':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={commonClassName} aria-hidden="true">
          <rect x="3" y="4" width="14" height="13" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
          <path d="M6.5 2.8v3M13.5 2.8v3M3.8 8h12.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      )
    case 'compensation':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={commonClassName} aria-hidden="true">
          <path
            d="M6 6.3c0-1.2 1.2-2.1 2.7-2.1h2.4c1.5 0 2.7 1 2.7 2.1S12.6 8.4 11 8.4H9c-1.7 0-3 1-3 2.3S7.3 13 9 13h2.3c1.5 0 2.7-.9 2.7-2.1"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path d="M10 2.6v14.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      )
    case 'headcount':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={commonClassName} aria-hidden="true">
          <circle cx="7" cy="7" r="2.3" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="13.3" cy="8.2" r="1.8" stroke="currentColor" strokeWidth="1.7" />
          <path d="M3.8 15.8c.7-2.1 2.2-3.3 4.2-3.3s3.5 1.2 4.2 3.3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          <path d="M11.7 15.1c.4-1.3 1.4-2.1 2.7-2.1 1.2 0 2.1.7 2.5 1.9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      )
  }
}

export function ProjectListCard({ project }: ProjectListCardProps) {
  const startDate = formatDate(project.start_date)
  const endDate = formatDate(project.end_date)
  const period = startDate && endDate ? `${startDate} 〜 ${endDate}` : ''
  const title = getSafeDisplayText(project.title, '案件情報') ?? '案件情報'
  const location =
    getSafeDisplayText(project.location, '所在地は確認中です') ?? '所在地は確認中です'
  const compensation =
    getSafeDisplayText(project.compensation, '報酬は確認中です') ?? '報酬は確認中です'
  const description =
    getSafeDisplayText(project.description, '詳細は案件ページでご確認ください') ??
    '詳細は案件ページでご確認ください'
  const jobCategories = filterSafeDisplayValues(project.required_job_categories ?? [])
  const categorySummary = summarizeProjectCardCategories(jobCategories)
  const companyName = getSafeDisplayText(project.company.name, '企業情報') ?? '企業情報'
  const createdAt = project.created_at ? formatDate(project.created_at.slice(0, 10)) : ''
  const infoItems = [
    { label: '勤務地', value: location, icon: 'location' as const },
    ...(period ? [{ label: '期間', value: period, icon: 'period' as const }] : []),
    { label: '報酬', value: compensation, emphasized: true, icon: 'compensation' as const },
    { label: '募集人数', value: `${project.required_headcount}名`, icon: 'headcount' as const },
  ]
  const logoFallback = (
    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-primary-light text-sm font-bold text-brand-primary">
      {companyName.charAt(0)}
    </div>
  )

  return (
    <Link
      href={`/projects/${project.id}`}
      className="group flex h-full min-w-0 flex-col overflow-hidden rounded-[1.75rem] border border-stone-200 bg-white shadow-sm transition hover:-translate-y-1 hover:border-brand-primary/70 hover:shadow-xl"
    >
      <div className="border-b border-brand-primary/10 bg-gradient-to-br from-brand-primary via-brand-primary to-brand-primary-hover px-5 py-5 text-white">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/70">
              Public Project
            </p>
            <h3 className="mt-2 line-clamp-3 break-words text-xl font-bold leading-snug text-white">
              {title}
            </h3>
          </div>
          {createdAt && (
            <span className="shrink-0 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-medium text-white/85 backdrop-blur">
              掲載日 {createdAt}
            </span>
          )}
        </div>
        <p className="mt-4 line-clamp-2 text-sm leading-6 text-white/80">{description}</p>
      </div>

      <div className="flex flex-1 flex-col gap-5 px-5 py-5">
        <dl className="grid gap-3">
          {infoItems.map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-stone-200 bg-stone-50/80 p-4 transition-colors group-hover:border-brand-primary/20 group-hover:bg-white"
            >
              <dt className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-stone-500">
                <InfoIcon kind={item.icon} />
                <span>{item.label}</span>
              </dt>
              <dd
                className={`mt-2 text-sm leading-6 break-words ${
                  item.emphasized ? 'font-bold text-stone-900' : 'text-stone-700'
                }`}
              >
                {item.value}
              </dd>
            </div>
          ))}
        </dl>

        {categorySummary.primaryLabel && (
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="inline-flex items-center rounded-full bg-brand-primary-light px-3 py-1 text-xs font-semibold text-brand-primary">
              {categorySummary.primaryLabel}
            </span>
            {categorySummary.secondaryLabels.map((label) => (
              <span
                key={label}
                className="inline-flex items-center rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700"
              >
                {label}
              </span>
            ))}
            {categorySummary.overflowCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-500">
                +{categorySummary.overflowCount}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="mt-auto border-t border-stone-200 bg-stone-100/80 px-5 py-5">
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-stone-200/80">
          <div className="flex min-w-0 items-center gap-3">
            {project.company.logo_url ? (
              <FallbackImage
                src={project.company.logo_url}
                alt={`${companyName} ロゴ`}
                width={48}
                height={48}
                className="h-12 w-12 shrink-0 rounded-2xl object-cover"
                unoptimized
                fallback={logoFallback}
              />
            ) : (
              logoFallback
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-stone-500">
                施工会社
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-stone-900">{companyName}</p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-brand-primary-light px-4 py-2 text-sm font-bold text-brand-primary transition-transform group-hover:translate-x-1">
            <span>案件の詳細を見る</span>
            <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden="true">
              <path d="M4 10h10.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
              <path d="m10.5 5.8 4.2 4.2-4.2 4.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </div>
      </div>
    </Link>
  )
}

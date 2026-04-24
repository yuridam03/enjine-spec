import Link from 'next/link'
import { createAdminClient } from '@/lib/supabase/admin'

interface StatCard {
  label: string
  count: number
  href: string
  color: string
}

export function AdminDashboardStatsFallback() {
  return (
    <div>
      <p className="mb-4 text-sm text-stone-500">指標を読み込み中...</p>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="rounded-lg border border-stone-200 bg-white p-6 shadow-sm"
            aria-hidden="true"
          >
            <div className="h-5 w-24 animate-pulse rounded bg-stone-200" />
            <div className="mt-4 h-10 w-16 animate-pulse rounded bg-stone-100" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default async function AdminDashboardStats() {
  const supabase = createAdminClient()
  const [
    provisional,
    underReviewProjects,
    underReviewJobPostings,
    activeCompanies,
    pendingAntiSocialChecks,
    pendingBadgeApplications,
  ] = await Promise.all([
    supabase
      .from('companies')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'provisional'),
    supabase
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'under_review'),
    supabase
      .from('job_postings')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'under_review'),
    supabase
      .from('companies')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active'),
    supabase
      .from('anti_social_checks')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'paid'),
    supabase
      .from('badge_applications')
      .select('id', { count: 'exact', head: true })
      .in('status', ['submitted', 'under_review']),
  ])

  const statsResponses = [
    provisional,
    underReviewProjects,
    underReviewJobPostings,
    activeCompanies,
    pendingAntiSocialChecks,
    pendingBadgeApplications,
  ]

  if (statsResponses.some((response) => response.error)) {
    return (
      <div className="rounded-lg border border-red-200 bg-white px-6 py-10 text-center text-red-600">
        ダッシュボード指標の取得に失敗しました。時間をおいて再度お試しください。
      </div>
    )
  }

  const stats: StatCard[] = [
    {
      label: '仮登録企業',
      count: provisional.count ?? 0,
      href: '/admin/companies',
      color: 'bg-brand-secondary',
    },
    {
      label: '審査中案件',
      count: underReviewProjects.count ?? 0,
      href: '/admin/projects',
      color: 'bg-brand-primary',
    },
    {
      label: '審査中求人',
      count: underReviewJobPostings.count ?? 0,
      href: '/admin/job-postings',
      color: 'bg-brand-primary',
    },
    {
      label: '反社チェック待ち',
      count: pendingAntiSocialChecks.count ?? 0,
      href: '/admin/antisocial-checks',
      color: 'bg-brand-secondary',
    },
    {
      label: 'バッジ申請待ち',
      count: pendingBadgeApplications.count ?? 0,
      href: '/admin/badge-applications',
      color: 'bg-brand-secondary',
    },
    {
      label: '登録企業総数',
      count: activeCompanies.count ?? 0,
      href: '/admin/companies',
      color: 'bg-stone-600',
    },
  ]

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
      {stats.map((stat) => (
        <Link
          key={stat.label}
          href={stat.href}
          className="block rounded-lg border border-stone-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
        >
          <div className="flex items-center gap-4">
            <div className={`flex h-12 w-12 items-center justify-center rounded-lg ${stat.color}`}>
              <span className="text-xl font-bold text-white">{stat.count}</span>
            </div>
            <div>
              <p className="text-sm text-stone-500">{stat.label}</p>
              <p className="text-2xl font-bold text-stone-900">{stat.count}</p>
            </div>
          </div>
        </Link>
      ))}
    </div>
  )
}

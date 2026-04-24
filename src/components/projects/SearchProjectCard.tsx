'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { FallbackImage } from '@/components/ui/FallbackImage'
import type { ProjectSearchResultResponse } from '@/lib/projects/search'
import { JOB_CATEGORIES } from '@/lib/constants/job-categories'

interface SearchProjectCardProps {
  project: ProjectSearchResultResponse
}

function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!dateStr || dateStr === '1970-01-01') return '未設定'
  const day = dateStr.slice(0, 10)
  return day.replace(/-/g, '/')
}

function formatPostedAt(dateStr: string): string {
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) return ''
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))
  if (diffDays === 0) return '今日'
  if (diffDays === 1) return '1日前'
  if (diffDays < 30) return `${diffDays}日前`
  return date.toLocaleDateString('ja-JP')
}

function formatJobCategories(codes: string[]): string {
  if (!codes.length) return '未設定'
  const labels = codes.map((code) => {
    const found = JOB_CATEGORIES.find((c) => c.value === code)
    return found?.label ?? code
  })
  return labels.join('、')
}

function formatWorkPeriod(startDate: string, endDate: string): string {
  if (!startDate || startDate === '1970-01-01') return '未設定'
  return `${formatDisplayDate(startDate)} 〜 ${formatDisplayDate(endDate)}`
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1 sm:grid-cols-[9rem_1fr]">
      <dt className="text-xs font-medium text-stone-500">{label}</dt>
      <dd className="min-w-0 text-sm text-stone-900">{children}</dd>
    </div>
  )
}

export function SearchProjectCard({ project }: SearchProjectCardProps) {
  const name = project.companyName?.trim() || '企業名未設定'
  const logoFallback = (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-sm font-bold text-stone-400">
      {name.charAt(0)}
    </div>
  )

  return (
    <Link
      href={`/projects/${project.id}`}
      className="block min-w-0 rounded-lg border border-stone-200 bg-white p-4 transition-shadow hover:border-brand-primary hover:shadow-sm"
    >
      <dl className="space-y-2.5">
        <Row label="募集期日">{formatDisplayDate(project.recruitmentDeadline)}</Row>
        <Row label="投稿日">{formatPostedAt(project.createdAt)}</Row>
        <Row label="タイトル（案件名）">
          <span className="font-semibold line-clamp-2">{project.title}</span>
        </Row>
        <Row label="作業内容">
          <p className="line-clamp-2 whitespace-pre-wrap">{project.description?.trim() ? project.description : '未設定'}</p>
        </Row>
        <Row label="現場住所">{project.location?.trim() ? project.location : '未設定'}</Row>
        <Row label="業種・工事種別">{formatJobCategories(project.requiredJobCategories)}</Row>
        <Row label="報酬条件">
          {project.compensation?.trim() ? project.compensation : '未設定'}
        </Row>
        <Row label="建物種別">
          {project.buildingType?.trim() ? project.buildingType : '未設定'}
        </Row>
        <Row label="作業開始日〜作業終了日">
          {formatWorkPeriod(project.startDate, project.endDate)}
        </Row>
      </dl>

      <div className="mt-4 flex items-start gap-3 border-t border-stone-100 pt-3">
        {project.companyLogoUrl ? (
          <FallbackImage
            src={project.companyLogoUrl}
            alt={`${name} ロゴ`}
            width={48}
            height={48}
            className="h-12 w-12 shrink-0 rounded-lg object-cover"
            unoptimized
            fallback={logoFallback}
          />
        ) : (
          logoFallback
        )}
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold text-stone-900">{name}</p>
        </div>
      </div>
    </Link>
  )
}

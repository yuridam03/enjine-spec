'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ProjectCard } from './ProjectCard'
import type { ProjectResponse } from '@/lib/projects/helpers'

interface ProjectListProps {
  projects: ProjectResponse[]
  companyStatus: string
}

const STATUS_TABS = [
  { key: 'all', label: 'すべて' },
  { key: 'draft', label: '下書き' },
  { key: 'under_review', label: '審査中' },
  { key: 'published', label: '公開' },
  { key: 'rejected', label: '差し戻し' },
  { key: 'closed', label: '締切' },
] as const

export function ProjectList({ projects, companyStatus }: ProjectListProps) {
  const [activeTab, setActiveTab] = useState<string>('all')

  const filteredProjects =
    activeTab === 'all'
      ? projects
      : projects.filter((p) => p.status === activeTab)

  const countByStatus = (status: string) =>
    projects.filter((p) => p.status === status).length

  const isProvisional = companyStatus === 'provisional'

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-serif text-xl font-bold text-stone-900">案件管理</h1>
        {isProvisional ? (
          <span className="text-sm text-stone-500">
            本登録後に案件を投稿できます
          </span>
        ) : (
          <Link
            href="/projects/new"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand-primary px-4 py-2 text-sm font-medium text-white hover:bg-brand-primary-hover"
          >
            新規投稿
          </Link>
        )}
      </div>

      {/* Status filter tabs */}
      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-2">
        {STATUS_TABS.map((tab) => {
          const count = tab.key === 'all' ? projects.length : countByStatus(tab.key)
          const isActive = activeTab === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full border px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'border-brand-primary bg-brand-primary-light text-brand-primary'
                  : 'border-stone-200 text-stone-500 hover:border-stone-300 hover:text-stone-700'
              }`}
            >
              {tab.label}
              <span
                className={`ml-1 inline-flex items-center justify-center rounded-full px-1.5 py-0.5 text-xs ${
                  isActive ? 'bg-brand-primary-light text-brand-primary' : 'bg-stone-100 text-stone-500'
                }`}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Project cards */}
      {filteredProjects.length === 0 ? (
        <div className="py-12 text-center text-sm text-stone-500">
          {activeTab === 'all'
            ? '案件はまだありません'
            : '該当する案件はありません'}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredProjects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  )
}

'use client'

import Link from 'next/link'
import { useState } from 'react'

import { AdminCompanyTargetSelector, type AdminTargetCompany } from './AdminCompanyTargetSelector'
import { ProjectForm } from '@/components/projects/ProjectForm'

export default function AdminProjectProxyCreatePageClient() {
  const [selectedCompany, setSelectedCompany] = useState<AdminTargetCompany | null>(null)

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-bold text-stone-900">案件を代理作成</h1>
          <p className="mt-1 text-sm text-stone-600">
            管理画面から企業の behalf で案件を作成し、審査提出または公開まで進められます。
          </p>
        </div>
        <Link
          href="/admin/projects"
          className="inline-flex min-h-11 items-center justify-center rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
        >
          案件管理へ戻る
        </Link>
      </div>

      <AdminCompanyTargetSelector
        label="代理作成する企業を選択"
        selectedCompany={selectedCompany}
        onSelect={setSelectedCompany}
        searchParams={{ requireCompanyUser: 'true' }}
        hint="案件の代理作成では、所属ユーザーがいる本登録企業のみ検索対象です。"
      />

      {selectedCompany ? (
        <div className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
          <ProjectForm
            key={selectedCompany.id}
            mode="create"
            onCancel={() => setSelectedCompany(null)}
            adminProxyConfig={{
              companyId: selectedCompany.id,
              companyName: selectedCompany.name,
              apiBasePath: '/api/admin/projects',
              detailBasePath: '/admin/projects',
              authRedirectPath: '/admin/login',
            }}
          />
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-stone-300 bg-stone-50 p-6 text-sm text-stone-500">
          先に対象企業を選択してください。
        </div>
      )}
    </div>
  )
}

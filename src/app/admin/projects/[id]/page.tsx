'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useParams, useRouter } from 'next/navigation'
import type { ProjectStatus, CompanyStatus } from '@/types/domain'
import type { ProjectAttachment } from '@/lib/projects/attachments'
import type { ProjectResponse } from '@/lib/projects/helpers'
import { ProjectForm } from '@/components/projects/ProjectForm'

type AdminProjectPageProject = ProjectResponse & {
  company: {
    id: string
    name: string
    address: string
    status: CompanyStatus
    strengths: string | null
    specialties: string | null
  }
}

const STATUS_LABELS: Record<ProjectStatus, { text: string; className: string }> = {
  under_review: { text: '審査中', className: 'bg-amber-100 text-amber-800' },
  published: { text: '公開中', className: 'bg-green-100 text-green-800' },
  rejected: { text: '差し戻し', className: 'bg-red-100 text-red-800' },
  closed: { text: '終了', className: 'bg-stone-100 text-stone-800' },
  draft: { text: '下書き', className: 'bg-brand-primary-light text-brand-primary' },
}

const COMPANY_STATUS_LABELS: Record<CompanyStatus, string> = {
  provisional: '仮登録',
  active: '本登録',
  suspended: '停止',
}

export default function AdminProjectDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [project, setProject] = useState<AdminProjectPageProject | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [showRejectModal, setShowRejectModal] = useState(false)
  const [rejectReason, setRejectReason] = useState('')
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [isEditing, setIsEditing] = useState(false)

  const fetchProject = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/projects/${id}`)
      if (!res.ok) throw new Error('Project not found')
      const data = await res.json()
      setProject(data.project)
    } catch {
      setError('案件情報の取得に失敗しました')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    fetchProject()
  }, [fetchProject])

  function showToast(message: string, type: 'success' | 'error') {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3000)
  }

  const formInitialData = useMemo((): ProjectResponse | null => {
    if (!project) return null
    const { company, ...rest } = project
    void company
    return rest
  }, [project])

  async function handleApprove() {
    if (!confirm('この案件を承認しますか？承認すると公開されます。')) return
    setActionLoading(true)
    try {
      const res = await fetch(`/api/admin/projects/${id}/approve`, { method: 'POST' })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to approve')
      }
      showToast('案件を承認しました', 'success')
      fetchProject()
    } catch (e) {
      showToast(e instanceof Error ? e.message : '承認に失敗しました', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  async function handleReject() {
    if (!rejectReason.trim()) return
    setActionLoading(true)
    try {
      const res = await fetch(`/api/admin/projects/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: rejectReason.trim() }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to reject')
      }
      setShowRejectModal(false)
      setRejectReason('')
      showToast('案件を差し戻しました', 'success')
      fetchProject()
    } catch (e) {
      showToast(e instanceof Error ? e.message : '差し戻しに失敗しました', 'error')
    } finally {
      setActionLoading(false)
    }
  }

  const reasonCharCount = [...rejectReason].length

  if (loading) {
    return <div className="text-center py-12 text-stone-500">読み込み中...</div>
  }

  if (error || !project || !formInitialData) {
    return <div className="text-center py-12 text-red-500">{error || '案件が見つかりません'}</div>
  }

  const statusInfo = STATUS_LABELS[project.status as ProjectStatus]

  if (isEditing) {
    return (
      <div>
        {toast && (
          <div
            className={`fixed top-4 right-4 z-50 px-6 py-3 rounded-lg shadow-lg text-white ${
              toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
            }`}
          >
            {toast.message}
          </div>
        )}

        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => router.push('/admin/projects')}
            className="inline-flex min-h-11 w-fit items-center text-stone-600 hover:text-brand-primary"
          >
            &larr; 案件管理
          </button>
        </div>

        <h1 className="mb-4 break-words font-serif text-2xl font-bold text-stone-900">案件の編集</h1>
        <p className="mb-6 text-sm text-stone-600">
          全ステータスで内容を直接更新できます。保存後、ステータスはそのまま（承認・差し戻しのワークフローは別操作）です。
        </p>

        <ProjectForm
          mode="edit"
          initialData={formInitialData}
          onCancel={() => {
            setIsEditing(false)
            void fetchProject()
          }}
          adminProxyConfig={{
            companyId: project.companyId,
            companyName: project.company.name,
            contentEdit: true,
            apiBasePath: '/api/admin/projects',
            detailBasePath: '/admin/projects',
            authRedirectPath: '/admin/login',
            attachmentApiBasePath: '/api/projects',
            onContentSaved: () => {
              showToast('案件を更新しました', 'success')
            },
          }}
        />
      </div>
    )
  }

  return (
    <div>
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 px-6 py-3 rounded-lg shadow-lg text-white ${
            toast.type === 'success' ? 'bg-green-600' : 'bg-red-600'
          }`}
        >
          {toast.message}
        </div>
      )}

      <div className="mb-6 flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4 sm:flex-wrap">
          <button
            type="button"
            onClick={() => router.push('/admin/projects')}
            className="inline-flex min-h-11 w-fit items-center text-stone-600 hover:text-brand-primary"
          >
            &larr; 案件管理
          </button>
          <h1 className="break-words font-serif text-2xl font-bold text-stone-900">{project.title}</h1>
          <span
            className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-sm font-medium ${statusInfo.className}`}
          >
            {statusInfo.text}
          </span>
          {project.status === 'published' && project.listingPaused && (
            <span className="inline-flex w-fit items-center rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-900 ring-1 ring-amber-200">
              募集一時停止中
            </span>
          )}
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="inline-flex min-h-11 w-fit items-center justify-center rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50"
          >
            内容を編集
          </button>
        </div>
      </div>

      {project.rejectionReason && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-sm font-medium text-red-800">差し戻し理由:</p>
          <p className="text-sm text-red-700 mt-1">{project.rejectionReason}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">基本情報</h2>
          <dl className="space-y-3">
            <InfoRow label="案件名" value={project.title} />
            <InfoRow label="所在地" value={project.location} />
            <InfoRow label="作業期間" value={`${project.startDate} 〜 ${project.endDate}`} />
            <InfoRow label="報酬条件" value={project.compensation} />
            <InfoRow
              label="投稿日"
              value={new Date(project.createdAt).toLocaleDateString('ja-JP')}
            />
            <InfoRow
              label="更新日"
              value={new Date(project.updatedAt).toLocaleDateString('ja-JP')}
            />
          </dl>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">要件</h2>
          <dl className="space-y-3">
            <InfoRow
              label="必要職種"
              value={project.requiredJobCategories.length > 0
                ? project.requiredJobCategories.join('、')
                : '-'}
            />
            <InfoRow label="必要人数" value={`${project.requiredHeadcount}人`} />
            <InfoRow
              label="必要資格"
              value={project.requiredQualifications.length > 0
                ? project.requiredQualifications.join('、')
                : '-'}
            />
            <InfoRow
              label="必要経験年数"
              value={project.requiredExperienceYears != null
                ? `${project.requiredExperienceYears}年以上`
                : '-'}
            />
          </dl>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6 mb-8">
        <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">作業内容</h2>
        <p className="text-sm text-stone-700 whitespace-pre-wrap">{project.description}</p>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6 mb-8">
        <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">投稿企業情報</h2>
        <dl className="space-y-3">
          <InfoRow label="企業名" value={project.company.name} />
          <InfoRow label="所在地" value={project.company.address} />
          <InfoRow label="企業ステータス" value={COMPANY_STATUS_LABELS[project.company.status]} />
          <InfoRow label="得意分野" value={project.company.specialties || '-'} />
          <InfoRow label="強み" value={project.company.strengths || '-'} />
        </dl>
      </div>

      {project.attachments.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6 mb-8">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">添付ファイル</h2>
          <AttachmentSection attachments={project.attachments} />
        </div>
      )}

      {project.status === 'under_review' && (
        <div className="bg-white rounded-lg shadow-sm border border-stone-200 p-6">
          <h2 className="font-serif text-lg font-semibold text-stone-900 mb-4">審査アクション</h2>
          <div className="flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleApprove}
              disabled={actionLoading}
              className="min-h-11 rounded-lg bg-green-600 px-6 py-2 font-medium text-white hover:bg-green-700 disabled:opacity-50"
            >
              承認する
            </button>
            <button
              type="button"
              onClick={() => setShowRejectModal(true)}
              disabled={actionLoading}
              className="min-h-11 rounded-lg bg-amber-600 px-6 py-2 font-medium text-white hover:bg-amber-700 disabled:opacity-50"
            >
              差し戻す
            </button>
          </div>
        </div>
      )}

      {showRejectModal && (
        <div className="fixed inset-0 bg-brand-primary/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-lg mx-4">
            <h3 className="text-lg font-semibold text-stone-900 mb-4">差し戻し理由</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="差し戻し理由を入力してください..."
              rows={4}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary"
            />
            <p className={`text-xs mt-1 ${reasonCharCount > 1000 ? 'text-red-500' : 'text-stone-400'}`}>
              {reasonCharCount}/1000
            </p>
            <div className="flex justify-end gap-3 mt-4">
              <button
                type="button"
                onClick={() => {
                  setShowRejectModal(false)
                  setRejectReason('')
                }}
                className="px-4 py-2 text-stone-700 bg-stone-100 rounded-lg hover:bg-stone-200"
              >
                キャンセル
              </button>
              <button
                type="button"
                onClick={handleReject}
                disabled={actionLoading || !rejectReason.trim() || reasonCharCount > 1000}
                className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50"
              >
                差し戻す
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function AttachmentSection({ attachments }: { attachments: ProjectAttachment[] }) {
  const images = attachments.filter((attachment) => attachment.kind === 'image')
  const documents = attachments.filter((attachment) => attachment.kind === 'document')

  return (
    <div className="space-y-6">
      {images.length > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-medium text-stone-700">画像</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {images.map((attachment) => (
              <a
                key={attachment.path}
                href={attachment.publicUrl}
                target="_blank"
                rel="noreferrer"
                className="group overflow-hidden rounded-lg border border-stone-200 bg-stone-50"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={attachment.publicUrl}
                  alt={attachment.fileName}
                  className="h-40 w-full object-cover transition group-hover:scale-[1.01]"
                />
                <div className="border-t border-stone-200 px-3 py-2">
                  <p className="truncate text-sm text-stone-700">{attachment.fileName}</p>
                </div>
              </a>
            ))}
          </div>
        </div>
      )}

      {documents.length > 0 && (
        <div>
          <h3 className="mb-3 text-sm font-medium text-stone-700">文書</h3>
          <ul className="space-y-2">
            {documents.map((attachment) => (
              <li key={attachment.path}>
                <a
                  href={attachment.publicUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-brand-primary underline-offset-2 hover:underline"
                >
                  {attachment.fileName}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
      <dt className="shrink-0 text-sm text-stone-500 sm:w-32">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-stone-900">{value}</dd>
    </div>
  )
}
